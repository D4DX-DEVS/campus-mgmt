import express from 'express';
import Joi from 'joi';
import { Types } from 'mongoose';
import { User } from '../models/User';
import { OrgMembership } from '../models/OrgMembership';
import { Organization } from '../models/Organization';
import { Role } from '../models/Role';
import { Branch } from '../models/Branch';
import { Student } from '../models/Student';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

const createUserSchema = Joi.object({
  email: Joi.string().email().required(),
  mobile: Joi.string().pattern(/^[0-9]{10}$/).required(),
  pin: Joi.string().min(4).max(6).required(),
  name: Joi.string().min(2).max(50).required(),
  role: Joi.string().valid('platform_admin', 'org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'parent').optional(),
  roleId: Joi.string().allow(null, '').optional(),
  organizationId: Joi.string().optional().allow(''),
  branchId: Joi.string().optional().allow(''),
  linkedStudentIds: Joi.array().items(Joi.string()).optional(),
  admissionNos: Joi.array().items(Joi.string().trim()).optional(),
  permissions: Joi.array()
    .items(
      Joi.object({
        module: Joi.string().required(),
        actions: Joi.array().items(Joi.string().valid('create', 'read', 'update', 'delete')).required(),
      })
    )
    .default([]),
  status: Joi.string().valid('active', 'inactive').default('active'),
}).or('role', 'roleId');

const updateUserSchema = Joi.object({
  email: Joi.string().email().optional(),
  mobile: Joi.string().pattern(/^[0-9]{10}$/).optional(),
  pin: Joi.string().min(4).max(6).optional(),
  name: Joi.string().min(2).max(50).optional(),
  role: Joi.string().valid('platform_admin', 'org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'parent').optional(),
  roleId: Joi.string().allow(null, '').optional(),
  organizationId: Joi.string().optional().allow(''),
  branchId: Joi.string().optional().allow(''),
  linkedStudentIds: Joi.array().items(Joi.string()).optional(),
  admissionNos: Joi.array().items(Joi.string().trim()).optional(),
  permissions: Joi.array()
    .items(
      Joi.object({
        module: Joi.string().required(),
        actions: Joi.array().items(Joi.string().valid('create', 'read', 'update', 'delete')).required(),
      })
    )
    .optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
});

/**
 * Checks that apply to creating and editing any account. Returns an error message or null.
 * Only platform admins may hand out the platform_admin role, and everyone else may only
 * link branches and students that belong to their own organization.
 */
const findAccountScopeError = async (
  req: AuthenticatedRequest,
  data: { role?: string; branchId?: string; linkedStudentIds?: string[] }
): Promise<string | null> => {
  if (req.user!.role === 'platform_admin') return null;
  if (data.role === 'platform_admin') return 'Only platform admins can create platform admin accounts';

  const organizationId = req.user!.organizationId;
  if (data.branchId) {
    const branch = Types.ObjectId.isValid(data.branchId)
      && await Branch.exists({ _id: data.branchId, organizationId });
    if (!branch) return 'The selected branch does not belong to your organization';
  }
  if (data.linkedStudentIds?.length) {
    const ids = [...new Set(data.linkedStudentIds)];
    if (!ids.every((id) => Types.ObjectId.isValid(id))) return 'One or more linked students were not found';
    const scope: any = { _id: { $in: ids }, organizationId };
    if (req.user!.role === 'branch_admin') scope.branchId = req.user!.branchId;
    if (await Student.countDocuments(scope) !== ids.length) return 'One or more linked students were not found';
  }
  return null;
};

/** Finds students of one branch by admission number, for student and parent logins. Null when any is unknown. */
const findStudentIds = async (admissionNos: string[], branchId: any): Promise<any[] | null> => {
  const wanted = [...new Set(admissionNos)];
  const students = await Student.find({ admissionNo: { $in: wanted }, branchId }).select('_id').lean();
  return students.length === wanted.length ? students.map((s: any) => s._id) : null;
};
const STUDENT_NOT_FOUND = 'No student with that admission number was found in the selected branch.';

/**
 * Resolve and authorize a Role assignment (roleId) for the caller.
 * Returns the role doc, or sends an error response and returns null.
 */
const resolveAssignableRole = async (
  req: AuthenticatedRequest,
  res: express.Response,
  roleId: string,
  targetOrgId?: string
) => {
  if (!Types.ObjectId.isValid(roleId)) {
    res.status(400).json({ success: false, message: 'Invalid role ID format' });
    return null;
  }
  const roleDoc = await Role.findById(roleId).lean();
  if (!roleDoc || roleDoc.status !== 'active') {
    res.status(400).json({ success: false, message: 'The selected role was not found or is inactive.' });
    return null;
  }
  // Role must be a system role or belong to the target organization
  if (roleDoc.organizationId) {
    const roleOrg = String(roleDoc.organizationId);
    const orgId = targetOrgId || (req.user!.organizationId ? String(req.user!.organizationId) : undefined);
    if (!orgId || roleOrg !== orgId) {
      res.status(403).json({ success: false, message: 'The selected role belongs to a different organization.' });
      return null;
    }
  }
  // Branch admins cannot hand out admin-level roles
  if (req.user!.role === 'branch_admin' && ['org_admin', 'branch_admin'].includes(roleDoc.baseRole)) {
    res.status(403).json({ success: false, message: 'Branch admins cannot assign admin roles' });
    return null;
  }
  return roleDoc;
};

// @desc    Get all users
// @route   GET /api/users
// @access  Private (Super Admin and Branch Admin)
router.get('/', authorize('platform_admin', 'org_admin', 'branch_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const rawLimit = req.query.limit != null ? parseInt(req.query.limit as string) : 20;
    const limit = isNaN(rawLimit) ? 20 : rawLimit;
    const search = req.query.search as string || '';
    const branchId = req.query.branchId as string || '';
    const role = req.query.role as string;
    const status = req.query.status as string;
    const approvalStatus = req.query.approvalStatus as string;

    // Build filter
    const filter: any = {};
    
    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { email: { $regex: escapeRegex(search), $options: 'i' } },
        { mobile: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }

    // Organization isolation
    if (req.user!.role === 'platform_admin') {
      // Platform admin can see all users, optionally filter by org
      const orgFilter = req.query.organizationId as string;
      if (orgFilter) filter.organizationId = orgFilter;
    } else if (req.user!.role === 'org_admin') {
      filter.organizationId = req.user!.organizationId;
    } else {
      filter.organizationId = req.user!.organizationId;
      filter.branchId = req.user!.branchId;
    }

    if (req.user!.role !== 'branch_admin' && branchId) {
      if (!Types.ObjectId.isValid(branchId)) {
        const response: ApiResponse = {
          success: false,
          message: 'Invalid branch ID format'
        };
        return res.status(400).json(response);
      }
      filter.branchId = branchId;
    }

    if (role) {
      filter.role = role;
    }

    if (status) {
      filter.status = status;
    }

    if (approvalStatus) {
      filter.approvalStatus = approvalStatus;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Execute query
    const [users, total] = await Promise.all([
      User.find(filter)
        .select('-pin +pinPlain')
        .populate('branchId', 'name code')
        .populate('organizationId', 'name code')
        .populate('roleId', 'name baseRole isSystem')
        .populate('staffId', 'name phone employeeId')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Users retrieved successfully',
      data: users,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get users error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading users. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create user
// @route   POST /api/users
// @access  Private (Super Admin and Branch Admin)
router.post('/', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(createUserSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { email, mobile, pin, name, branchId, organizationId, permissions, status, roleId } = req.body;
    let role = req.body.role;

    // Dynamic role assignment: derive base role + permissions from the Role doc
    let assignedRoleDoc: any = null;
    if (roleId) {
      // Determine target org first for scope validation
      const targetOrg = req.user!.role === 'platform_admin'
        ? organizationId
        : (req.user!.organizationId ? String(req.user!.organizationId) : undefined);
      assignedRoleDoc = await resolveAssignableRole(req, res, roleId, targetOrg);
      if (!assignedRoleDoc) return;
      role = assignedRoleDoc.baseRole;
    }

    if (!role) {
      return res.status(400).json({ success: false, message: 'A role is required.' });
    }

    if (req.user!.role === 'branch_admin' && ['platform_admin', 'org_admin', 'branch_admin'].includes(role)) {
      const response: ApiResponse = {
        success: false,
        message: 'Branch admins cannot create admin accounts'
      };
      return res.status(403).json(response);
    }

    const scopeError = await findAccountScopeError(req, { role, branchId, linkedStudentIds: req.body.linkedStudentIds });
    if (scopeError) {
      return res.status(403).json({ success: false, message: scopeError });
    }

    const existingUser = await User.findOne({
      $or: [{ email }, { mobile }]
    });

    if (existingUser) {
      const response: ApiResponse = {
        success: false,
        message: 'A user with this email or mobile number already exists.'
      };
      return res.status(400).json(response);
    }

    // Determine organizationId
    let assignedOrgId;
    if (role === 'platform_admin') {
      assignedOrgId = undefined;
    } else if (req.user!.role === 'platform_admin') {
      assignedOrgId = organizationId;
    } else {
      assignedOrgId = req.user!.organizationId;
    }

    let assignedBranchId;
    if (['platform_admin', 'org_admin'].includes(role)) {
      assignedBranchId = undefined;
    } else if (['platform_admin', 'org_admin'].includes(req.user!.role)) {
      assignedBranchId = branchId;
    } else {
      assignedBranchId = req.user!.branchId;
    }

    if (!['platform_admin', 'org_admin'].includes(role) && !assignedBranchId) {
      const response: ApiResponse = {
        success: false,
        message: 'Branch ID is required for branch-level users'
      };
      return res.status(400).json(response);
    }

    let accountStudentIds: any[] = [];
    if (['student', 'parent'].includes(role) && req.body.admissionNos?.length) {
      const found = await findStudentIds(req.body.admissionNos, assignedBranchId);
      if (!found) return res.status(400).json({ success: false, message: STUDENT_NOT_FOUND });
      accountStudentIds = found;
    }
    if (role === 'student' && accountStudentIds.length !== 1) {
      return res.status(400).json({ success: false, message: "Please enter the student's admission number." });
    }

    // Auto-grant default permissions based on role
    let defaultPermissions = permissions || [];

    // Role template assigned → its permission matrix becomes the snapshot
    if (assignedRoleDoc) {
      defaultPermissions = assignedRoleDoc.permissions || [];
    }

    if (!assignedRoleDoc && role === 'accountant') {
      const moduleDefaults = [
        { module: 'accounting', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'fees', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'expenses', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'income', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'payroll', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'reports', actions: ['read'] },
      ];
      for (const def of moduleDefaults) {
        if (!defaultPermissions.some((p: any) => p.module === def.module)) {
          defaultPermissions.push(def);
        }
      }
    }

    if (!assignedRoleDoc && role === 'teacher') {
      const moduleDefaults = [
        { module: 'classes', actions: ['read'] },
        { module: 'students', actions: ['read'] },
        { module: 'attendance', actions: ['create', 'read', 'update'] },
        { module: 'leave_requests', actions: ['create', 'read', 'update'] },
        { module: 'exams', actions: ['read'] },
        { module: 'marks', actions: ['create', 'read', 'update'] },
        { module: 'lms', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'homework', actions: ['create', 'read', 'update', 'delete'] },
        { module: 'timetable', actions: ['read'] },
      ];
      for (const def of moduleDefaults) {
        if (!defaultPermissions.some((p: any) => p.module === def.module)) {
          defaultPermissions.push(def);
        }
      }
    }

    const user = new User({
      email,
      mobile,
      pin,
      name,
      role,
      roleId: assignedRoleDoc ? assignedRoleDoc._id : undefined,
      organizationId: assignedOrgId,
      branchId: assignedBranchId,
      permissions: defaultPermissions,
      linkedStudentIds: role === 'parent' ? [...(req.body.linkedStudentIds || []), ...accountStudentIds] : undefined,
      studentId: role === 'student' ? accountStudentIds[0] : undefined,
      status: status || 'active'
    });

    await user.save();

    const response: ApiResponse = {
      success: true,
      message: 'User created successfully',
      data: user.toJSON()
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create user error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while creating the user. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private (Super Admin and Branch Admin)
router.put('/:id', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(updateUserSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const userToUpdate = await User.findById(req.params.id).select('+pin');
    if (!userToUpdate) {
      const response: ApiResponse = {
        success: false,
        message: 'User was not found.'
      };
      return res.status(404).json(response);
    }

    // Org isolation check
    if (req.user!.role === 'org_admin' && userToUpdate.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      const response: ApiResponse = { success: false, message: 'Access denied for this user' };
      return res.status(403).json(response);
    }

    if (req.user!.role === 'branch_admin') {
      if (!req.user!.branchId || userToUpdate.branchId?.toString() !== req.user!.branchId.toString()) {
        const response: ApiResponse = {
          success: false,
          message: 'Access denied for this user'
        };
        return res.status(403).json(response);
      }

      const isSelf = userToUpdate._id.toString() === req.user!._id.toString();
      if (!isSelf && ['platform_admin', 'org_admin', 'branch_admin'].includes(userToUpdate.role)) {
        return res.status(403).json({ success: false, message: 'Branch admins cannot edit other admin accounts' });
      }

      if (req.body.role && req.body.role !== userToUpdate.role && ['platform_admin', 'org_admin', 'branch_admin'].includes(req.body.role)) {
        const response: ApiResponse = {
          success: false,
          message: 'Branch admins cannot assign admin roles'
        };
        return res.status(403).json(response);
      }

      if (req.body.branchId && req.body.branchId !== req.user!.branchId.toString()) {
        const response: ApiResponse = {
          success: false,
          message: 'Branch admins cannot change branch assignment'
        };
        return res.status(403).json(response);
      }
    }

    const scopeError = await findAccountScopeError(req, req.body);
    if (scopeError) {
      return res.status(403).json({ success: false, message: scopeError });
    }

    if (req.body.email && req.body.email !== userToUpdate.email) {
      const emailExists = await User.findOne({ email: req.body.email, _id: { $ne: userToUpdate._id } });
      if (emailExists) {
        const response: ApiResponse = {
          success: false,
          message: 'Email already in use'
        };
        return res.status(400).json(response);
      }
      userToUpdate.email = req.body.email;
    }

    if (req.body.mobile && req.body.mobile !== userToUpdate.mobile) {
      const mobileExists = await User.findOne({ mobile: req.body.mobile, _id: { $ne: userToUpdate._id } });
      if (mobileExists) {
        const response: ApiResponse = {
          success: false,
          message: 'Mobile number already in use'
        };
        return res.status(400).json(response);
      }
      userToUpdate.mobile = req.body.mobile;
    }

    if (req.body.name !== undefined) userToUpdate.name = req.body.name;
    if (req.body.pin) userToUpdate.pin = req.body.pin;
    if (req.body.permissions !== undefined) userToUpdate.permissions = req.body.permissions;
    if (req.body.linkedStudentIds !== undefined) (userToUpdate as any).linkedStudentIds = req.body.linkedStudentIds;
    if (req.body.status !== undefined) userToUpdate.status = req.body.status;

    // Dynamic role assignment / clearing
    if (req.body.roleId !== undefined) {
      if (!req.body.roleId) {
        (userToUpdate as any).roleId = null;
      } else {
        const targetOrg = userToUpdate.organizationId ? String(userToUpdate.organizationId) : undefined;
        const assignedRoleDoc = await resolveAssignableRole(req, res, req.body.roleId, targetOrg);
        if (!assignedRoleDoc) return;
        (userToUpdate as any).roleId = assignedRoleDoc._id;
        userToUpdate.role = assignedRoleDoc.baseRole;
        userToUpdate.permissions = assignedRoleDoc.permissions || [];
        if (['org_admin'].includes(assignedRoleDoc.baseRole)) {
          userToUpdate.branchId = undefined;
        }
      }
    }

    if (req.body.role !== undefined && req.body.roleId === undefined) {
      userToUpdate.role = req.body.role;
      // Manual base-role change invalidates a previous template assignment
      (userToUpdate as any).roleId = null;
      if (['platform_admin', 'org_admin'].includes(req.body.role)) {
        userToUpdate.branchId = undefined;
      }
      if (req.body.role === 'platform_admin') {
        userToUpdate.organizationId = undefined;
      }
    }

    if (req.body.branchId && ['platform_admin', 'org_admin'].includes(req.user!.role)) {
      userToUpdate.branchId = req.body.branchId || undefined;
    }

    if (['student', 'parent'].includes(userToUpdate.role) && req.body.admissionNos?.length) {
      const found = await findStudentIds(req.body.admissionNos, userToUpdate.branchId);
      if (!found || (userToUpdate.role === 'student' && found.length !== 1)) {
        return res.status(400).json({ success: false, message: STUDENT_NOT_FOUND });
      }
      if (userToUpdate.role === 'student') (userToUpdate as any).studentId = found[0];
      else (userToUpdate as any).linkedStudentIds = found;
    }
    if (userToUpdate.role === 'student' && !(userToUpdate as any).studentId) {
      return res.status(400).json({ success: false, message: "Please enter the student's admission number." });
    }

    await userToUpdate.save();

    const response: ApiResponse = {
      success: true,
      message: 'User updated successfully',
      data: userToUpdate.toJSON()
    };

    res.json(response);
  } catch (error) {
    console.error('Update user error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the user. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private (Super Admin and Branch Admin)
router.delete('/:id', authorize('platform_admin', 'org_admin', 'branch_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const userToDelete = await User.findById(req.params.id);
    if (!userToDelete) {
      const response: ApiResponse = {
        success: false,
        message: 'User was not found.'
      };
      return res.status(404).json(response);
    }

    // Org isolation
    if (req.user!.role === 'org_admin' && userToDelete.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      const response: ApiResponse = { success: false, message: 'Access denied for this user' };
      return res.status(403).json(response);
    }

    if (req.user!.role === 'branch_admin') {
      if (!req.user!.branchId || userToDelete.branchId?.toString() !== req.user!.branchId.toString()) {
        const response: ApiResponse = {
          success: false,
          message: 'Access denied for this user'
        };
        return res.status(403).json(response);
      }

      if (['platform_admin', 'org_admin', 'branch_admin'].includes(userToDelete.role)) {
        const response: ApiResponse = {
          success: false,
          message: 'Branch admins cannot delete admin accounts'
        };
        return res.status(403).json(response);
      }
    }

    await User.findByIdAndDelete(req.params.id);

    const response: ApiResponse = {
      success: true,
      message: 'User deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete user error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while deleting the user. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Reset user PIN
// @route   POST /api/users/:id/reset-pin
// @access  Private (Platform Admin, Org Admin, Branch Admin)
router.post('/:id/reset-pin', authorize('platform_admin', 'org_admin', 'branch_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const userToReset = await User.findById(req.params.id);
    if (!userToReset) {
      return res.status(404).json({ success: false, message: 'User was not found.' });
    }

    // Org isolation
    if (req.user!.role === 'org_admin' && userToReset.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied for this user' });
    }
    if (req.user!.role === 'branch_admin') {
      if (!req.user!.branchId || userToReset.branchId?.toString() !== req.user!.branchId.toString()) {
        return res.status(403).json({ success: false, message: 'Access denied for this user' });
      }
      if (['platform_admin', 'org_admin', 'branch_admin'].includes(userToReset.role)) {
        return res.status(403).json({ success: false, message: 'Branch admins cannot reset admin PINs' });
      }
    }

    // Generate random 4-digit PIN
    const newPin = Math.floor(1000 + Math.random() * 9000).toString();
    userToReset.pin = newPin;
    await userToReset.save();

    res.json({ success: true, message: 'PIN reset successfully', data: { pin: newPin } });
  } catch (error) {
    console.error('Reset PIN error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while resetting PIN. Please try again.' });
  }
});

// @desc    Approve user access
// @route   POST /api/users/:id/approve
// @access  Private (Platform Admin, Org Admin)
router.post('/:id/approve', authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const userToApprove = await User.findById(req.params.id);
    if (!userToApprove) {
      return res.status(404).json({ success: false, message: 'User was not found.' } as ApiResponse);
    }

    // Org isolation
    if (req.user!.role === 'org_admin' && userToApprove.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied for this user' } as ApiResponse);
    }

    if (userToApprove.approvalStatus === 'approved') {
      return res.status(400).json({ success: false, message: 'User is already approved.' } as ApiResponse);
    }

    // Generate a new login PIN
    const loginPin = Math.floor(1000 + Math.random() * 9000).toString();
    userToApprove.pin = loginPin;
    userToApprove.approvalStatus = 'approved';
    userToApprove.status = 'active';
    await userToApprove.save();

    const response: ApiResponse = {
      success: true,
      message: 'User approved successfully',
      data: {
        user: userToApprove.toJSON(),
        pin: loginPin
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Approve user error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while approving the user. Please try again.' } as ApiResponse);
  }
});

// @desc    Reject user access
// @route   POST /api/users/:id/reject
// @access  Private (Platform Admin, Org Admin)
router.post('/:id/reject', authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const userToReject = await User.findById(req.params.id);
    if (!userToReject) {
      return res.status(404).json({ success: false, message: 'User was not found.' } as ApiResponse);
    }

    // Org isolation
    if (req.user!.role === 'org_admin' && userToReject.organizationId?.toString() !== req.user!.organizationId?.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied for this user' } as ApiResponse);
    }

    if (userToReject.approvalStatus === 'rejected') {
      return res.status(400).json({ success: false, message: 'User is already rejected.' } as ApiResponse);
    }

    userToReject.approvalStatus = 'rejected';
    userToReject.status = 'inactive';
    await userToReject.save();

    const response: ApiResponse = {
      success: true,
      message: 'User access rejected'
    };

    res.json(response);
  } catch (error) {
    console.error('Reject user error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while rejecting the user. Please try again.' } as ApiResponse);
  }
});

// ─── Multi-organization memberships ───────────────────────────────────────────
// Lets a single user account belong to (and switch between) multiple organizations.

const membershipSchema = Joi.object({
  organizationId: Joi.string().required(),
  role: Joi.string()
    .valid('org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'parent')
    .required(),
  branchId: Joi.string().optional().allow('', null),
  permissions: Joi.array()
    .items(
      Joi.object({
        module: Joi.string().required(),
        actions: Joi.array().items(Joi.string().valid('create', 'read', 'update', 'delete')).required(),
      })
    )
    .default([]),
  status: Joi.string().valid('active', 'inactive').default('active'),
});

const membershipUpdateSchema = Joi.object({
  role: Joi.string()
    .valid('org_admin', 'branch_admin', 'accountant', 'teacher', 'staff', 'parent')
    .optional(),
  branchId: Joi.string().optional().allow('', null),
  permissions: Joi.array()
    .items(
      Joi.object({
        module: Joi.string().required(),
        actions: Joi.array().items(Joi.string().valid('create', 'read', 'update', 'delete')).required(),
      })
    )
    .optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
});

/** org_admins may only manage memberships within their own organization. */
function assertCanManageOrg(req: AuthenticatedRequest, organizationId: string): string | null {
  if (req.user!.role === 'platform_admin') return null;
  if (req.user!.role === 'org_admin') {
    if (String(req.user!.organizationId) !== String(organizationId)) {
      return 'You can only manage memberships within your own organization.';
    }
    return null;
  }
  return 'You are not allowed to manage organization memberships.';
}

// @desc    List the organizations a user can access (home org + memberships)
// @route   GET /api/users/:id/memberships
// @access  platform_admin, org_admin
router.get('/:id/memberships', authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const targetUser = await User.findById(req.params.id).select('name email role organizationId branchId');
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' } as ApiResponse);
    }

    const memberships = await OrgMembership.find({ userId: targetUser._id }).lean();

    // Resolve org names for display
    const orgIds = new Set<string>();
    if (targetUser.organizationId) orgIds.add(String(targetUser.organizationId));
    memberships.forEach((m) => orgIds.add(String(m.organizationId)));
    const orgs = await Organization.find({ _id: { $in: Array.from(orgIds) } }).select('name code').lean();
    const orgMap = new Map(orgs.map((o: any) => [String(o._id), o]));

    // org_admin only sees rows for their own org
    let rows = memberships;
    if (req.user!.role === 'org_admin') {
      rows = memberships.filter((m) => String(m.organizationId) === String(req.user!.organizationId));
    }

    const data = {
      user: {
        _id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        homeOrganizationId: targetUser.organizationId ? String(targetUser.organizationId) : null,
        homeRole: targetUser.role,
      },
      memberships: rows.map((m: any) => ({
        _id: String(m._id),
        organizationId: String(m.organizationId),
        organizationName: orgMap.get(String(m.organizationId))?.name || 'Unknown',
        organizationCode: orgMap.get(String(m.organizationId))?.code || '',
        role: m.role,
        branchId: m.branchId ? String(m.branchId) : null,
        permissions: m.permissions || [],
        status: m.status,
        isHome: targetUser.organizationId
          ? String(m.organizationId) === String(targetUser.organizationId)
          : false,
      })),
      homeOrganizationName: targetUser.organizationId
        ? orgMap.get(String(targetUser.organizationId))?.name || ''
        : '',
    };

    res.json({ success: true, message: 'Memberships retrieved successfully', data } as ApiResponse);
  } catch (error) {
    console.error('List memberships error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading memberships.' } as ApiResponse);
  }
});

// @desc    Grant a user access to another organization
// @route   POST /api/users/:id/memberships
// @access  platform_admin, org_admin (own org only)
router.post('/:id/memberships', authorize('platform_admin', 'org_admin'), validate(membershipSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.' } as ApiResponse);
    }
    if (targetUser.role === 'platform_admin') {
      return res.status(400).json({ success: false, message: 'Platform administrators already have global access.' } as ApiResponse);
    }

    const { organizationId, role, branchId, permissions, status } = req.body;

    const denied = assertCanManageOrg(req, organizationId);
    if (denied) return res.status(403).json({ success: false, message: denied } as ApiResponse);

    const org = await Organization.findById(organizationId).select('_id');
    if (!org) return res.status(404).json({ success: false, message: 'Organization not found.' } as ApiResponse);

    // Prevent duplicating the user's home org as a membership
    if (targetUser.organizationId && String(targetUser.organizationId) === String(organizationId)) {
      return res.status(400).json({ success: false, message: 'This is the user\u2019s home organization already.' } as ApiResponse);
    }

    const existing = await OrgMembership.findOne({ userId: targetUser._id, organizationId });
    if (existing) {
      return res.status(409).json({ success: false, message: 'User already has access to this organization.' } as ApiResponse);
    }

    const membership = await OrgMembership.create({
      userId: targetUser._id,
      organizationId,
      role,
      branchId: branchId || undefined,
      permissions: permissions || [],
      status: status || 'active',
    });

    res.status(201).json({ success: true, message: 'Organization access granted', data: membership } as ApiResponse);
  } catch (error) {
    console.error('Create membership error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while granting access.' } as ApiResponse);
  }
});

// @desc    Update a membership
// @route   PUT /api/users/memberships/:membershipId
// @access  platform_admin, org_admin (own org only)
router.put('/memberships/:membershipId', authorize('platform_admin', 'org_admin'), validate(membershipUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const membership = await OrgMembership.findById(req.params.membershipId);
    if (!membership) {
      return res.status(404).json({ success: false, message: 'Membership not found.' } as ApiResponse);
    }

    const denied = assertCanManageOrg(req, String(membership.organizationId));
    if (denied) return res.status(403).json({ success: false, message: denied } as ApiResponse);

    if (req.body.role !== undefined) membership.role = req.body.role;
    if (req.body.branchId !== undefined) membership.branchId = req.body.branchId || undefined;
    if (req.body.permissions !== undefined) membership.permissions = req.body.permissions;
    if (req.body.status !== undefined) membership.status = req.body.status;
    await membership.save();

    res.json({ success: true, message: 'Membership updated', data: membership } as ApiResponse);
  } catch (error) {
    console.error('Update membership error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the membership.' } as ApiResponse);
  }
});

// @desc    Revoke a membership
// @route   DELETE /api/users/memberships/:membershipId
// @access  platform_admin, org_admin (own org only)
router.delete('/memberships/:membershipId', authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const membership = await OrgMembership.findById(req.params.membershipId);
    if (!membership) {
      return res.status(404).json({ success: false, message: 'Membership not found.' } as ApiResponse);
    }

    const denied = assertCanManageOrg(req, String(membership.organizationId));
    if (denied) return res.status(403).json({ success: false, message: denied } as ApiResponse);

    await membership.deleteOne();
    res.json({ success: true, message: 'Organization access revoked' } as ApiResponse);
  } catch (error) {
    console.error('Delete membership error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while revoking access.' } as ApiResponse);
  }
});

export default router;