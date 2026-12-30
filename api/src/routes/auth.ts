import { randomBytes } from 'crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { Student } from '../models/Student';
import { ActivityLog } from '../models/ActivityLog';
import { validate } from '../middleware/validation';
import { authenticate, authorize } from '../middleware/auth';
import { loginSchema, adminLoginSchema, registerSchema, changePasswordSchema } from '../validations/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getAccessibleOrgs, resolveActiveContext } from '../utils/orgAccess';

const router = express.Router();

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
router.post('/login', validate(loginSchema), async (req, res) => {
  try {
    const { mobile, pin } = req.body;

    // Find user by mobile (try exact match first, then with country code prefix for legacy data)
    let user = await User.findOne({ mobile }).select('+pin');
    if (!user) {
      // Fallback: search for mobile stored with country code (e.g., +919876543210)
      user = await User.findOne({ mobile: { $regex: new RegExp(mobile + '$') } }).select('+pin');
    }
    if (!user) {
      const response: ApiResponse = {
        success: false,
        message: 'Incorrect mobile number or PIN. Please try again.'
      };
      return res.status(401).json(response);
    }

    // Check if user is active
    if (user.status !== 'active') {
      const response: ApiResponse = {
        success: false,
        message: 'Account is inactive. Please contact administrator.'
      };
      return res.status(401).json(response);
    }

    // Check if user is approved
    if (user.approvalStatus && user.approvalStatus !== 'approved') {
      const response: ApiResponse = {
        success: false,
        message: user.approvalStatus === 'pending'
          ? 'Your account is pending approval. Please contact the organization admin.'
          : 'Your account access has been rejected. Please contact the organization admin.'
      };
      return res.status(401).json(response);
    }

    // Check PIN
    const isMatch = await user.comparePin(pin);
    if (!isMatch) {
      const response: ApiResponse = {
        success: false,
        message: 'Incorrect mobile number or PIN. Please try again.'
      };
      return res.status(401).json(response);
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Generate JWT token
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not defined');
    }
    
    const token = jwt.sign(
      { userId: user._id, activeOrgId: user.organizationId },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as any
    );

    // Organizations this account can access (home org + memberships)
    const organizations = await getAccessibleOrgs(user);

    // Resolve dynamic role (roleId → Role doc) so login reflects the latest
    // role permissions, same as the per-request auth middleware.
    let effectiveRole = user.role;
    let effectivePermissions = user.permissions;
    let effectiveRoleId: string | undefined;
    let effectiveRoleName: string | undefined;
    if (user.role !== 'platform_admin') {
      const context = await resolveActiveContext(user);
      if (context) {
        effectiveRole = context.role;
        effectivePermissions = context.permissions as any;
        effectiveRoleId = context.roleId;
        effectiveRoleName = context.roleName;
      }
    }

    // Log activity
    await ActivityLog.create({
      userId: user._id,
      userName: user.name,
      userRole: effectiveRole,
      action: 'LOGIN',
      module: 'Authentication',
      details: 'User logged in successfully',
      ipAddress: req.ip,
      organizationId: user.organizationId,
      branchId: user.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          role: effectiveRole,
          roleId: effectiveRoleId,
          roleName: effectiveRoleName,
          organizationId: user.organizationId,
          branchId: user.branchId,
          studentId: (user as any).studentId || undefined,
          linkedStudentIds: (user as any).linkedStudentIds || [],
         
          permissions: effectivePermissions,
          status: user.status,
          lastLogin: user.lastLogin
        },
        organizations
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Login error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong during login. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Parent login — student admission number OR parent phone, plus the parent's PIN
// @route   POST /api/auth/parent-login
// @access  Public
router.post('/parent-login', async (req, res) => {
  try {
    const { identifier, pin } = req.body;

    if (typeof identifier !== 'string' || !identifier.trim() || typeof pin !== 'string' || !pin) {
      const response: ApiResponse = { success: false, message: 'Admission number or phone number, and PIN, are required.' };
      return res.status(400).json(response);
    }

    // Same reply for every failure, so callers can't probe which students or parents exist.
    const rejectLogin = () => {
      const response: ApiResponse = {
        success: false,
        message: 'Incorrect details or PIN. If you do not have a PIN, please contact the school.'
      };
      return res.status(401).json(response);
    };

    const id = identifier.trim();
    // Last 10 digits, so stored numbers match with or without a country code.
    // Shorter input is never treated as a phone: it would match unrelated families.
    const phoneSuffix = (value?: string): RegExp | null => {
      const digits = (value || '').replace(/\D/g, '');
      return digits.length >= 10 ? new RegExp(digits.slice(-10) + '$') : null;
    };
    const phoneMatch = (suffix: RegExp) => ({
      $or: [{ fatherPhone: suffix }, { motherPhone: suffix }, { guardianPhone: suffix }]
    });

    // --- Find the students matching the identifier ---
    // Admission numbers are unique within a school, so the same one can match in several
    const idSuffix = phoneSuffix(id);
    let students: any[] = await Student.find({ admissionNo: id, status: 'active' }).limit(20);
    if (students.length === 0 && idSuffix) {
      const student = await Student.findOne({ ...phoneMatch(idSuffix), status: 'active' });
      if (student) students = [student];
    }

    // --- Find the parent account whose PIN matches ---
    let parentUser: any = null;
    let parentSuffix: RegExp | null = null;
    const pinMatches = async (user: any): Promise<boolean> =>
      user.status === 'active' &&
      (!user.approvalStatus || user.approvalStatus === 'approved') &&
      (await user.comparePin(pin));

    // Accounts the school created in User Access may use a phone that is not on the student's record
    const linkedParents = await User.find({
      role: 'parent',
      $or: [{ linkedStudentIds: { $in: students.map((s) => s._id) } }, ...(idSuffix ? [{ mobile: idSuffix }] : [])]
    }).select('+pin').limit(20);
    for (const candidate of linkedParents) {
      if (await pinMatches(candidate)) {
        parentUser = candidate;
        parentSuffix = phoneSuffix(candidate.mobile);
        break;
      }
    }

    for (const student of parentUser ? [] : students) {
      const parentPhone: string = [student.fatherPhone, student.motherPhone, student.guardianPhone]
        .map((p?: string) => (p || '').trim())
        .find((p) => phoneSuffix(p)) || '';
      const suffix = phoneSuffix(parentPhone);
      if (!suffix) continue;

      const candidate = await User.findOne({ mobile: suffix, role: 'parent' }).select('+pin');
      if (!candidate) {
        // First attempt: create the account with a random PIN nobody knows, so the
        // school can find it in User Access and issue a real one with Reset PIN.
        if (!(await User.exists({ mobile: suffix }))) {
          await User.create({
            email: `parent.${parentPhone.replace(/\D/g, '')}@campus.local`,
            mobile: parentPhone,
            pin: randomBytes(16).toString('hex'),
            name: student.fatherName?.trim() || student.motherName?.trim() || 'Parent',
            role: 'parent',
            organizationId: student.organizationId,
            branchId: student.branchId,
            linkedStudentIds: [student._id],
            status: 'active',
            approvalStatus: 'approved'
          });
        }
        continue;
      }

      if (await pinMatches(candidate)) {
        parentUser = candidate;
        parentSuffix = suffix;
        break;
      }
    }
    if (!parentUser || !parentSuffix) return rejectLogin();

    // Link every active student in the parent's own school that lists this phone (siblings)
    const children = await Student.find({
      ...phoneMatch(parentSuffix),
      organizationId: parentUser.organizationId,
      status: 'active'
    }).select('_id');
    const linkedIds = new Set(((parentUser as any).linkedStudentIds || []).map(String));
    children.forEach((c: any) => linkedIds.add(String(c._id)));
    (parentUser as any).linkedStudentIds = [...linkedIds];
    const organizationId = parentUser.organizationId;

    // Update last login
    (parentUser as any).lastLogin = new Date();
    await parentUser.save();

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) throw new Error('JWT_SECRET is not defined');

    const token = jwt.sign({ userId: (parentUser as any)._id }, jwtSecret, {
      expiresIn: (process.env.JWT_EXPIRES_IN || '7d') as any
    });

    await ActivityLog.create({
      userId: (parentUser as any)._id,
      userName: parentUser.name,
      userRole: 'parent',
      action: 'LOGIN',
      module: 'Authentication',
      details: `Parent logged in via identifier: ${id}`,
      ipAddress: req.ip,
      organizationId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: (parentUser as any)._id,
          name: parentUser.name,
          email: parentUser.email,
          mobile: parentUser.mobile,
          role: 'parent',
          organizationId,
          linkedStudentIds: ((parentUser as any).linkedStudentIds || []),
          status: parentUser.status,
          lastLogin: (parentUser as any).lastLogin
        }
      }
    };

    return res.json(response);
  } catch (error) {
    console.error('Parent login error:', error);
    const response: ApiResponse = { success: false, message: 'Something went wrong during login. Please try again.' };
    return res.status(500).json(response);
  }
});

// @desc    Platform admin login
// @route   POST /api/auth/admin-login
// @access  Public (but rejects non-platform_admin users)
router.post('/admin-login', validate(adminLoginSchema), async (req, res) => {
  try {
    const { mobile, pin } = req.body;

    let user = await User.findOne({ mobile }).select('+pin');
    if (!user) {
      user = await User.findOne({ mobile: { $regex: new RegExp(mobile + '$') } }).select('+pin');
    }
    if (!user) {
      const response: ApiResponse = {
        success: false,
        message: 'Incorrect credentials or insufficient access.'
      };
      return res.status(401).json(response);
    }

    // Only allow platform_admin role
    if (user.role !== 'platform_admin') {
      const response: ApiResponse = {
        success: false,
        message: 'Access denied. This login is reserved for platform administrators only.'
      };
      return res.status(403).json(response);
    }

    if (user.status !== 'active') {
      const response: ApiResponse = {
        success: false,
        message: 'Account is inactive. Please contact support.'
      };
      return res.status(401).json(response);
    }

    const isMatch = await user.comparePin(pin);
    if (!isMatch) {
      const response: ApiResponse = {
        success: false,
        message: 'Incorrect credentials or insufficient access.'
      };
      return res.status(401).json(response);
    }

    user.lastLogin = new Date();
    await user.save();

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not defined');
    }

    const token = jwt.sign(
      { userId: user._id },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as any
    );

    await ActivityLog.create({
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      action: 'LOGIN',
      module: 'Authentication',
      details: 'Platform admin logged in',
      ipAddress: req.ip
    });

    const response: ApiResponse = {
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          role: user.role,
          organizationId: user.organizationId,
          branchId: user.branchId,
          permissions: user.permissions,
          status: user.status,
          lastLogin: user.lastLogin
        }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Admin login error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong during login. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Private (Super Admin only)
router.post('/register', authenticate, authorize('platform_admin', 'org_admin'), validate(registerSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { email, mobile, pin, name, role, branchId, organizationId, permissions, status } = req.body;

    if (role === 'platform_admin' && req.user!.role !== 'platform_admin') {
      return res.status(403).json({ success: false, message: 'Only platform admins can create platform admin accounts' });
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

    // Validate: non-platform roles need an org
    if (role !== 'platform_admin' && !assignedOrgId) {
      const response: ApiResponse = {
        success: false,
        message: 'Organization ID is required for non-platform admin users'
      };
      return res.status(400).json(response);
    }

    // Additional validation based on current user role
    if (!['platform_admin', 'org_admin'].includes(role) && req.user!.role === 'org_admin' && !branchId) {
      const response: ApiResponse = {
        success: false,
        message: 'Branch ID is required when org admin creates branch-level users'
      };
      return res.status(400).json(response);
    }

    // Check if user already exists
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

    // Determine branchId based on user role and current user
    let assignedBranchId;
    if (['platform_admin', 'org_admin'].includes(role)) {
      assignedBranchId = undefined; // Platform/org admins don't have a branch
    } else if (['platform_admin', 'org_admin'].includes(req.user!.role)) {
      // Platform/org admin creating user - use provided branchId
      assignedBranchId = branchId;
    } else {
      // Branch-level user creating user - use their own branch
      assignedBranchId = req.user!.branchId;
      
      if (!assignedBranchId) {
        const response: ApiResponse = {
          success: false,
          message: 'Your account is not assigned to a branch. Please contact administrator to fix your account.'
        };
        return res.status(400).json(response);
      }
    }



    // Ensure branch-level users have a branchId
    if (!['platform_admin', 'org_admin'].includes(role) && !assignedBranchId) {
      const response: ApiResponse = {
        success: false,
        message: 'Unable to determine branch for user. Please contact administrator.'
      };
      return res.status(400).json(response);
    }

    // Set default permissions based on role
    let defaultPermissions = permissions || [];
    
    // Accountants automatically get accounting module permissions
    if (role === 'accountant') {
      const hasAccountingPermission = defaultPermissions.some(
        (p: any) => p.module === 'accounting'
      );
      
      if (!hasAccountingPermission) {
        defaultPermissions.push({
          module: 'accounting',
          actions: ['create', 'read', 'update', 'delete']
        });
      }
    }

    // Create new user
    const user = new User({
      email,
      mobile,
      pin,
      name,
      role,
      organizationId: assignedOrgId,
      branchId: assignedBranchId,
      permissions: defaultPermissions,
      status: status || 'active'
    });

    await user.save();

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Users',
      details: `Created new user: ${name} (${role})`,
      ipAddress: req.ip,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          role: user.role,
          organizationId: user.organizationId,
          branchId: user.branchId,
          permissions: user.permissions,
          status: user.status
        }
      }
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Registration error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong during registration. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
router.get('/profile', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const userJson: any =
      typeof (req.user as any)?.toJSON === 'function' ? (req.user as any).toJSON() : { ...(req.user as any) };
    // Dynamic-role fields are set by the auth middleware but are not schema
    // fields, so re-attach them after toJSON().
    userJson.roleId = (req.user as any)?.roleId ?? userJson.roleId ?? null;
    userJson.roleName = (req.user as any)?.roleName;

    const response: ApiResponse = {
      success: true,
      message: 'Profile retrieved successfully',
      data: {
        user: userJson
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Profile error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading profile. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Change user PIN
// @route   PUT /api/auth/change-pin
// @access  Private
router.put('/change-pin', authenticate, validate(changePasswordSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { currentPin, newPin } = req.body;

    // Get user with PIN
    const user = await User.findById(req.user!._id).select('+pin');
    if (!user) {
      const response: ApiResponse = {
        success: false,
        message: 'User was not found.'
      };
      return res.status(404).json(response);
    }

    // Verify current PIN
    const isMatch = await user.comparePin(currentPin);
    if (!isMatch) {
      const response: ApiResponse = {
        success: false,
        message: 'Current PIN is incorrect'
      };
      return res.status(400).json(response);
    }

    // Update PIN
    user.pin = newPin;
    await user.save();

    // Log activity
    await ActivityLog.create({
      userId: user._id,
      userName: user.name,
      userRole: user.role,
      action: 'UPDATE',
      module: 'Authentication',
      details: 'Changed PIN',
      ipAddress: req.ip,
      organizationId: user.organizationId,
      branchId: user.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'PIN changed successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Change PIN error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while changing PIN. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
router.post('/logout', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'LOGOUT',
      module: 'Authentication',
      details: 'User logged out',
      ipAddress: req.ip,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Logout successful'
    };

    res.json(response);
  } catch (error) {
    console.error('Logout error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong during logout. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    List organizations the current account can access
// @route   GET /api/auth/organizations
// @access  Private
router.get('/organizations', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const organizations = await getAccessibleOrgs(req.user!);
    const response: ApiResponse = {
      success: true,
      message: 'Organizations retrieved successfully',
      data: { organizations }
    };
    res.json(response);
  } catch (error) {
    console.error('List organizations error:', error);
    res.status(500).json({
      success: false,
      message: 'Something went wrong while loading your organizations. Please try again.'
    });
  }
});

// @desc    Switch the active organization for the current account
// @route   POST /api/auth/switch-org
// @access  Private
router.post('/switch-org', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const { organizationId } = req.body as { organizationId?: string };
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: 'organizationId is required.'
      });
    }

    const user = req.user!;

    // platform_admin has global access and no single active org to switch.
    if (user.role === 'platform_admin') {
      return res.status(400).json({
        success: false,
        message: 'Platform administrators have global access and cannot switch organizations.'
      });
    }

    // Verify the user is allowed to access the requested org (home org or active membership).
    const context = await resolveActiveContext(user, organizationId);
    if (!context) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to that organization.'
      });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not defined');
    }

    const token = jwt.sign(
      { userId: user._id, activeOrgId: organizationId },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } as any
    );

    await ActivityLog.create({
      userId: user._id,
      userName: user.name,
      userRole: context.role,
      action: 'UPDATE',
      module: 'Authentication',
      details: 'Switched active organization',
      ipAddress: req.ip,
      organizationId: context.organizationId,
      branchId: context.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Organization switched successfully',
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          mobile: user.mobile,
          role: context.role,
          roleId: context.roleId,
          roleName: context.roleName,
          organizationId: context.organizationId,
          branchId: context.branchId,
          permissions: context.permissions,
          status: user.status,
          lastLogin: user.lastLogin
        }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Switch organization error:', error);
    res.status(500).json({
      success: false,
      message: 'Something went wrong while switching organizations. Please try again.'
    });
  }
});

export default router;