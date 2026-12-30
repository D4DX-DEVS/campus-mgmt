import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { AuthenticatedRequest, UserRole } from '../types';
import { resolveActiveContext } from '../utils/orgAccess';

const toComparableId = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'object' && value !== null) {
    const maybeId = (value as any)._id || (value as any).id;
    if (typeof maybeId === 'string') {
      const trimmed = maybeId.trim();
      return trimmed || null;
    }
    if (maybeId && typeof maybeId.toString === 'function') {
      const stringified = maybeId.toString().trim();
      return stringified || null;
    }
  }
  if (typeof (value as any).toString === 'function') {
    const stringified = (value as any).toString().trim();
    return stringified || null;
  }
  return null;
};

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Please log in to continue. Your session may have expired.'
      });
      return;
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string; activeOrgId?: string };
    const user = await User.findById(decoded.userId).select('-pin');

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Your account was not found. Please log in again.'
      });
      return;
    }

    if (user.status !== 'active') {
      res.status(401).json({
        success: false,
        message: 'Your account is inactive. Please contact the administrator to reactivate it.'
      });
      return;
    }

    req.user = user;

    // Multi-org: if the token names an active organization, resolve the user's
    // effective context for that org (role/branch/permissions). The user's home
    // org needs no lookup; any other org requires an active OrgMembership.
    if (req.user.role !== 'platform_admin') {
      const context = await resolveActiveContext(req.user, decoded.activeOrgId);
      if (!context) {
        res.status(403).json({
          success: false,
          message: 'You no longer have access to this organization. Please log in again.'
        });
        return;
      }
      // Preserve the user's true home organization before overwriting the active
      // org context, so org-access helpers can still resolve every accessible org
      // (the home org + memberships) even while a different org is active.
      (req.user as any).__homeOrgId = req.user.organizationId
        ? String(req.user.organizationId)
        : undefined;
      req.user.organizationId = context.organizationId as any;
      req.user.role = context.role;
      req.user.branchId = context.branchId as any;
      req.user.permissions = context.permissions as any;
      (req.user as any).roleId = context.roleId;
      (req.user as any).roleName = context.roleName;
    }

    // Enforce organization-level isolation 
    if (!['platform_admin'].includes(req.user.role)) {
      const userOrgId = toComparableId(req.user.organizationId);
      const requestedOrgId =
        toComparableId(req.params?.organizationId) ||
        toComparableId(req.query?.organizationId) ||
        toComparableId(req.body?.organizationId);

      // Skip org isolation for the switch-org endpoint — its body.organizationId
      // is the *target* org to switch TO, not a data-access request for another org.
      const isSwitchOrgRequest = req.path === '/switch-org' || req.originalUrl?.includes('/auth/switch-org');

      if (!isSwitchOrgRequest && requestedOrgId && userOrgId && requestedOrgId !== userOrgId) {
        res.status(403).json({
          success: false,
          message: 'You do not have permission to access another organization\'s data.'
        });
        return;
      }
    }

    // Enforce branch-level isolation for non-org-admin users whenever a branchId is provided.
    if (!['platform_admin', 'org_admin'].includes(req.user.role)) {
      const userBranchId = toComparableId(req.user.branchId);
      const requestedBranchId =
        toComparableId(req.params?.branchId) ||
        toComparableId(req.query?.branchId) ||
        toComparableId(req.body?.branchId);

      if (requestedBranchId && userBranchId && requestedBranchId !== userBranchId) {
        res.status(403).json({
          success: false,
          message: 'You do not have permission to access another branch\'s data.'
        });
        return;
      }
    }

    next();
  } catch (error) {
    // Only a bad token means the session is over. The app signs the user out on a 401,
    // so a short database problem must not be reported as one.
    if (!(error instanceof jwt.JsonWebTokenError)) {
      console.error('Authentication check failed:', error);
      res.status(503).json({
        success: false,
        message: 'The server could not check your session. Please try again in a moment.'
      });
      return;
    }
    res.status(401).json({
      success: false,
      message: 'Your session has expired. Please log in again.'
    });
  }
};

export const authorize = (...roles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Please log in to continue.'
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'You do not have the required role to perform this action.'
      });
      return;
    }

    next();
  };
};

// Lists a module's screens cannot work without, e.g. fees are collected by picking a class and a
// student. Whoever may use the module may read these lists; writing still needs its own permission.
const CLASS_LISTS = ['classes', 'divisions'];
const NEEDED_LISTS: Record<string, string[]> = {
  students: [...CLASS_LISTS, 'transport_routes'],
  classes: ['divisions'],
  divisions: ['classes'],
  staff: ['departments', 'designations'],
  promotions: ['students', ...CLASS_LISTS],
  textbooks: ['students', ...CLASS_LISTS],
  timetable: CLASS_LISTS,
  exams: CLASS_LISTS,
  marks: ['students', 'exams', ...CLASS_LISTS],
  lms: CLASS_LISTS,
  homework: CLASS_LISTS,
  attendance: ['students', ...CLASS_LISTS],
  leave_requests: ['students', ...CLASS_LISTS],
  fees: ['students', ...CLASS_LISTS],
  accounting: CLASS_LISTS,
  payroll: ['staff'],
  reports: CLASS_LISTS,
  admissions: CLASS_LISTS,
  library: ['students', 'staff'],
  hostel: ['students'],
  health: ['students'],
  discipline: ['students']
};

export const checkPermission = (module: string, action: 'create' | 'read' | 'update' | 'delete') => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Please log in to continue.'
      });
      return;
    }

    // Platform admin, org admin, and branch admin have all permissions
    if (['platform_admin', 'org_admin', 'branch_admin'].includes(req.user.role)) {
      next();
      return;
    }

    // Check if user has permission for this module and action
    const hasPermission = req.user.permissions.some(
      permission => (permission.module === module && permission.actions.includes(action))
        || (action === 'read' && permission.actions.length > 0 && NEEDED_LISTS[permission.module]?.includes(module))
    );

    if (!hasPermission) {
      const actionLabel = { create: 'create', read: 'view', update: 'edit', delete: 'delete' }[action] || action;
      const moduleLabel = module.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
      res.status(403).json({
        success: false,
        message: `You don't have permission to ${actionLabel} ${moduleLabel}. Please contact your administrator.`
      });
      return;
    }

    next();
  };
};