import express from 'express';
import Joi from 'joi';
import { Types } from 'mongoose';
import { Role, slugifyRoleKey } from '../models/Role';
import { User } from '../models/User';
import { OrgMembership } from '../models/OrgMembership';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import {
  PERMISSION_MODULES,
  PERMISSION_CATEGORIES,
  PERMISSION_MODULE_KEYS,
} from '../config/permissionRegistry';

const router = express.Router();

router.use(authenticate);

// ────────────────────────────────────────────────────────────────────────
// Validation
// ────────────────────────────────────────────────────────────────────────

const permissionItemSchema = Joi.object({
  module: Joi.string()
    .custom((value, helpers) => {
      if (!PERMISSION_MODULE_KEYS.has(value)) return helpers.error('any.invalid');
      return value;
    }, 'known permission module')
    .required(),
  actions: Joi.array()
    .items(Joi.string().valid('create', 'read', 'update', 'delete'))
    .min(1)
    .required(),
});

const createRoleSchema = Joi.object({
  name: Joi.string().min(2).max(60).required(),
  description: Joi.string().max(300).allow('').optional(),
  baseRole: Joi.string()
    .valid('org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'student', 'parent')
    .required(),
  permissions: Joi.array().items(permissionItemSchema).default([]),
  organizationId: Joi.string().optional(), // platform_admin only
  status: Joi.string().valid('active', 'inactive').default('active'),
});

const updateRoleSchema = Joi.object({
  name: Joi.string().min(2).max(60).optional(),
  description: Joi.string().max(300).allow('').optional(),
  baseRole: Joi.string()
    .valid('org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'student', 'parent')
    .optional(),
  permissions: Joi.array().items(permissionItemSchema).optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
});

const duplicateRoleSchema = Joi.object({
  name: Joi.string().min(2).max(60).optional(),
  organizationId: Joi.string().optional(), // platform_admin only — target org for the copy
});

// ────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────

/** Resolve which org the caller is managing roles for. */
const resolveOrgScope = (req: AuthenticatedRequest): string | undefined => {
  if (req.user!.role === 'platform_admin') {
    const q = (req.query.organizationId as string) || (req.body?.organizationId as string);
    return q || undefined;
  }
  return req.user!.organizationId ? String(req.user!.organizationId) : undefined;
};

/** Load a role and verify the caller may manage it. Sends the error response itself. */
const loadManagedRole = async (req: AuthenticatedRequest, res: express.Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid role ID format' });
    return null;
  }
  const role = await Role.findById(req.params.id);
  if (!role) {
    res.status(404).json({ success: false, message: 'Role was not found.' });
    return null;
  }
  if (req.user!.role !== 'platform_admin') {
    const orgId = req.user!.organizationId ? String(req.user!.organizationId) : undefined;
    const roleOrg = role.organizationId ? String(role.organizationId) : null;
    if (roleOrg !== null && roleOrg !== orgId) {
      res.status(403).json({ success: false, message: 'You do not have access to this role.' });
      return null;
    }
  }
  return role;
};

/**
 * Sync the role snapshot (role enum + permissions) onto all users/memberships
 * assigned to this role, so code paths reading the stored snapshot stay
 * consistent with the live Role document.
 */
const syncAssignedUsers = async (roleId: Types.ObjectId | string) => {
  const role = await Role.findById(roleId).lean();
  if (!role) return;
  await Promise.all([
    User.updateMany(
      { roleId: role._id },
      { $set: { role: role.baseRole, permissions: role.permissions } }
    ),
    OrgMembership.updateMany(
      { roleId: role._id },
      { $set: { role: role.baseRole, permissions: role.permissions } }
    ),
  ]);
};

const logRoleActivity = async (
  req: AuthenticatedRequest,
  action: string,
  details: string,
  organizationId?: string | null
) => {
  try {
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action,
      module: 'Roles',
      details,
      ipAddress: req.ip,
      organizationId: organizationId || req.user!.organizationId,
      branchId: req.user!.branchId,
    });
  } catch {
    // activity logging must never block the main operation
  }
};

// ────────────────────────────────────────────────────────────────────────
// GET /api/roles/registry — permission matrix metadata for the role editor
// ────────────────────────────────────────────────────────────────────────
router.get(
  '/registry',
  authorize('platform_admin', 'org_admin', 'branch_admin'),
  async (_req: AuthenticatedRequest, res) => {
    res.json({
      success: true,
      data: {
        categories: PERMISSION_CATEGORIES,
        modules: PERMISSION_MODULES,
        baseRoles: [
          { value: 'org_admin', label: 'Organization Admin', description: 'Full access to the whole organization (all branches). Module permissions are implied.' },
          { value: 'branch_admin', label: 'Branch Admin', description: 'Full access within one branch. Module permissions are implied.' },
          { value: 'accountant', label: 'Accountant', description: 'Branch user focused on finance; access governed by module permissions.' },
          { value: 'teacher', label: 'Teacher', description: 'Branch user with teaching workflows; access governed by module permissions.' },
          { value: 'staff', label: 'Staff', description: 'General branch user; access governed by module permissions.' },
          { value: 'student', label: 'Student', description: 'Student portal user.' },
          { value: 'parent', label: 'Parent', description: 'Parent portal user.' },
        ],
      },
    });
  }
);

// ────────────────────────────────────────────────────────────────────────
// GET /api/roles — system roles + the org's custom roles (with user counts)
// ────────────────────────────────────────────────────────────────────────
router.get(
  '/',
  authorize('platform_admin', 'org_admin', 'branch_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = resolveOrgScope(req);

      const filter: any = orgId
        ? { $or: [{ isSystem: true, organizationId: null }, { organizationId: orgId }] }
        : { isSystem: true, organizationId: null };

      // Optionally hide inactive roles (default: include for admins managing them)
      if (req.query.status === 'active') filter.status = 'active';

      const roles = await Role.find(filter).sort({ isSystem: -1, name: 1 }).lean();

      // Count of users assigned to each role (scoped to the org where applicable)
      const roleIds = roles.map((r) => new Types.ObjectId(String(r._id)));
      const countFilter: any = { roleId: { $in: roleIds } };
      if (orgId) countFilter.organizationId = new Types.ObjectId(String(orgId));
      const counts = await User.aggregate([
        { $match: countFilter },
        { $group: { _id: '$roleId', count: { $sum: 1 } } },
      ]);
      const countMap = new Map<string, number>(counts.map((c: any) => [String(c._id), c.count]));

      const data = roles.map((r) => ({
        ...r,
        assignedUserCount: countMap.get(String(r._id)) || 0,
      }));

      const response: ApiResponse = {
        success: true,
        message: 'Roles retrieved successfully',
        data,
      };
      res.json(response);
    } catch (error) {
      console.error('Get roles error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while loading roles. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// GET /api/roles/:id — single role
// ────────────────────────────────────────────────────────────────────────
router.get(
  '/:id',
  authorize('platform_admin', 'org_admin', 'branch_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const role = await loadManagedRole(req, res);
      if (!role) return;
      res.json({ success: true, message: 'Role retrieved successfully', data: role });
    } catch (error) {
      console.error('Get role error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while loading the role. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// GET /api/roles/:id/users — users assigned to a role
// ────────────────────────────────────────────────────────────────────────
router.get(
  '/:id/users',
  authorize('platform_admin', 'org_admin', 'branch_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const role = await loadManagedRole(req, res);
      if (!role) return;

      const filter: any = { roleId: role._id };
      if (req.user!.role !== 'platform_admin') {
        filter.organizationId = req.user!.organizationId;
      }
      if (req.user!.role === 'branch_admin') {
        filter.branchId = req.user!.branchId;
      }

      const users = await User.find(filter)
        .select('name email mobile role status branchId')
        .populate('branchId', 'name code')
        .sort({ name: 1 })
        .lean();

      res.json({ success: true, message: 'Assigned users retrieved successfully', data: users });
    } catch (error) {
      console.error('Get role users error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while loading assigned users. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// POST /api/roles — create a custom role for the organization
// ────────────────────────────────────────────────────────────────────────
router.post(
  '/',
  authorize('platform_admin', 'org_admin'),
  validate(createRoleSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { name, description, baseRole, permissions, status } = req.body;

      const orgId = resolveOrgScope(req);
      if (!orgId) {
        return res.status(400).json({
          success: false,
          message: 'organizationId is required to create a custom role.',
        });
      }

      // Unique name within the org scope (case-insensitive)
      const clash = await Role.findOne({
        name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
        $or: [{ organizationId: orgId }, { isSystem: true, organizationId: null }],
      });
      if (clash) {
        return res.status(400).json({
          success: false,
          message: 'A role with this name already exists. Choose a different name.',
        });
      }

      // Unique key within org
      let key = slugifyRoleKey(name);
      if (await Role.findOne({ organizationId: orgId, key })) {
        key = `${key}_${Date.now().toString(36)}`;
      }

      const role = await Role.create({
        name: name.trim(),
        key,
        description,
        baseRole,
        permissions: permissions || [],
        organizationId: orgId,
        isSystem: false,
        status: status || 'active',
        createdBy: req.user!._id,
      });

      await logRoleActivity(req, 'CREATE', `Created role "${role.name}"`, orgId);

      res.status(201).json({ success: true, message: 'Role created successfully', data: role });
    } catch (error) {
      console.error('Create role error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while creating the role. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// POST /api/roles/:id/duplicate — clone a role (system → org custom copy)
// ────────────────────────────────────────────────────────────────────────
router.post(
  '/:id/duplicate',
  authorize('platform_admin', 'org_admin'),
  validate(duplicateRoleSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const source = await loadManagedRole(req, res);
      if (!source) return;

      const orgId = resolveOrgScope(req);
      if (!orgId) {
        return res.status(400).json({
          success: false,
          message: 'organizationId is required to duplicate a role.',
        });
      }

      const name = (req.body.name as string)?.trim() || `${source.name} (Copy)`;
      let key = slugifyRoleKey(name);
      if (await Role.findOne({ organizationId: orgId, key })) {
        key = `${key}_${Date.now().toString(36)}`;
      }

      const role = await Role.create({
        name,
        key,
        description: source.description,
        baseRole: source.baseRole,
        permissions: source.permissions,
        organizationId: orgId,
        isSystem: false,
        status: 'active',
        createdBy: req.user!._id,
      });

      await logRoleActivity(req, 'CREATE', `Duplicated role "${source.name}" as "${role.name}"`, orgId);

      res.status(201).json({ success: true, message: 'Role duplicated successfully', data: role });
    } catch (error) {
      console.error('Duplicate role error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while duplicating the role. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// PUT /api/roles/:id — update a custom role (system roles are read-only)
// ────────────────────────────────────────────────────────────────────────
router.put(
  '/:id',
  authorize('platform_admin', 'org_admin'),
  validate(updateRoleSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const role = await loadManagedRole(req, res);
      if (!role) return;

      if (role.isSystem) {
        return res.status(403).json({
          success: false,
          message: 'System roles cannot be edited. Duplicate the role to customize it.',
        });
      }

      const { name, description, baseRole, permissions, status } = req.body;

      if (name && name.trim() !== role.name) {
        const clash = await Role.findOne({
          _id: { $ne: role._id },
          name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
          $or: [{ organizationId: role.organizationId }, { isSystem: true, organizationId: null }],
        });
        if (clash) {
          return res.status(400).json({
            success: false,
            message: 'A role with this name already exists. Choose a different name.',
          });
        }
        role.name = name.trim();
      }
      if (description !== undefined) role.description = description;
      if (baseRole) role.baseRole = baseRole;
      if (permissions) role.permissions = permissions;
      if (status) role.status = status;

      await role.save();

      // Keep assigned users' snapshots in sync (effective perms already resolve
      // dynamically at auth time; this keeps stored data consistent too).
      await syncAssignedUsers(role._id as Types.ObjectId);

      await logRoleActivity(req, 'UPDATE', `Updated role "${role.name}"`, role.organizationId ? String(role.organizationId) : undefined);

      res.json({ success: true, message: 'Role updated successfully', data: role });
    } catch (error) {
      console.error('Update role error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while updating the role. Please try again.' });
    }
  }
);

// ────────────────────────────────────────────────────────────────────────
// DELETE /api/roles/:id — delete a custom role (blocked while users assigned)
// ────────────────────────────────────────────────────────────────────────
router.delete(
  '/:id',
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const role = await loadManagedRole(req, res);
      if (!role) return;

      if (role.isSystem) {
        return res.status(403).json({
          success: false,
          message: 'System roles cannot be deleted.',
        });
      }

      const assignedCount = await User.countDocuments({ roleId: role._id });
      if (assignedCount > 0) {
        return res.status(400).json({
          success: false,
          message: `This role is assigned to ${assignedCount} user(s). Reassign them to a different role first.`,
        });
      }

      await role.deleteOne();
      await OrgMembership.updateMany({ roleId: role._id }, { $set: { roleId: null } });

      await logRoleActivity(req, 'DELETE', `Deleted role "${role.name}"`, role.organizationId ? String(role.organizationId) : undefined);

      res.json({ success: true, message: 'Role deleted successfully' });
    } catch (error) {
      console.error('Delete role error:', error);
      res.status(500).json({ success: false, message: 'Something went wrong while deleting the role. Please try again.' });
    }
  }
);

export default router;
