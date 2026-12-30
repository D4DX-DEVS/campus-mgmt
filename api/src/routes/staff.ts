import express from 'express';
import { Staff } from '../models/Staff';
import { User } from '../models/User';
import { Department } from '../models/Department';
import { Branch } from '../models/Branch';
import { Organization } from '../models/Organization';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import Joi from 'joi';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// Validation schemas
const createStaffSchema = Joi.object({
  employeeId: Joi.string().required().trim().messages({
    'any.required': 'Employee ID is required.',
    'string.empty': 'Employee ID cannot be empty.'
  }),
  name: Joi.string().min(2).max(100).required().trim().messages({
    'any.required': 'Full Name is required.',
    'string.empty': 'Full Name cannot be empty.',
    'string.min': 'Full Name must be at least 2 characters.',
    'string.max': 'Full Name must not exceed 100 characters.'
  }),
  category: Joi.string().optional().allow('').trim(),
  designation: Joi.string().required().trim().messages({
    'any.required': 'Designation is required.',
    'string.empty': 'Designation cannot be empty.'
  }),
  branchId: Joi.string().optional().allow('').trim(),
  department: Joi.string().required().trim().messages({
    'any.required': 'Department is required.',
    'string.empty': 'Department cannot be empty.'
  }),
  dateOfJoining: Joi.date().required().messages({
    'any.required': 'Date of Joining is required.',
    'date.base': 'Date of Joining must be a valid date.'
  }),
  phone: Joi.string().pattern(/^(\+\d{1,4}\d{6,14}|\d{10})$/).required().messages({
    'any.required': 'Phone Number is required.',
    'string.empty': 'Phone Number cannot be empty.',
    'string.pattern.base': 'Phone Number must be either 10 digits or include country code (e.g., +911234567890).'
  }),
  email: Joi.string().email().optional().allow('').messages({
    'string.email': 'Please enter a valid email address.'
  }),
  address: Joi.string().min(10).max(500).required().trim().messages({
    'any.required': 'Address is required.',
    'string.empty': 'Address cannot be empty.',
    'string.min': 'Address must be at least 10 characters.',
    'string.max': 'Address must not exceed 500 characters.'
  }),
  salary: Joi.number().min(0).required().messages({
    'any.required': 'Monthly Salary is required.',
    'number.base': 'Monthly Salary must be a number.',
    'number.min': 'Monthly Salary cannot be negative.'
  }),
  status: Joi.string().valid('active', 'inactive', 'terminated', 'resigned').default('active').messages({
    'any.only': 'Status must be one of: active, inactive, terminated, or resigned.'
  })
});

const updateStaffSchema = Joi.object({
  employeeId: Joi.string().optional().trim(),
  name: Joi.string().min(2).max(100).optional().trim(),
  category: Joi.string().optional().allow('').trim(),
  designation: Joi.string().optional().trim(),
  branchId: Joi.string().optional().allow('').trim(),
  department: Joi.string().optional().trim(),
  dateOfJoining: Joi.date().optional(),
  phone: Joi.string().pattern(/^(\+\d{1,4}\d{6,14}|\d{10})$/).optional().messages({
    'string.pattern.base': 'Phone must be either 10 digits or include country code (e.g., +911234567890)'
  }),
  email: Joi.string().email().optional().allow(''),
  address: Joi.string().min(10).max(500).optional().trim(),
  salary: Joi.number().min(0).optional(),
  status: Joi.string().valid('active', 'inactive', 'terminated', 'resigned').optional()
});

const queryStaffSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(10),
  search: Joi.string().optional().allow(''),
  category: Joi.string().optional().allow(''),
  department: Joi.string().optional().allow(''),
  designation: Joi.string().optional().allow(''),
  status: Joi.string().valid('active', 'inactive', 'terminated', 'resigned').optional(),
  sortBy: Joi.string().valid('name', 'employeeId', 'designation', 'salary', 'createdAt').default('createdAt'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// @desc    Get all staff members
// @route   GET /api/staff
// @access  Private
router.get('/', checkPermission('staff', 'read'), validateQuery(queryStaffSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      category = '',
      department = '',
      designation = '',
      status = '',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query as QueryParams;

    // Build filter object
    const filter: any = {};

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { employeeId: { $regex: escapeRegex(search), $options: 'i' } },
        { designation: { $regex: escapeRegex(search), $options: 'i' } },
        { email: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }

    if (category) filter.category = category;
    if (department) filter.department = department;
    if (designation) filter.designation = { $regex: escapeRegex(designation), $options: 'i' };
    if (status) filter.status = status;

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sortOptions: any = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute query
    const [staff, total] = await Promise.all([
      Staff.find(filter)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .lean(),
      Staff.countDocuments(filter)
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Staff members retrieved successfully',
      data: staff,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get staff error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading staff members. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get next auto-generated employee ID
// @route   GET /api/staff/next-employee-id
// @access  Private
router.get('/next-employee-id', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const year = new Date().getFullYear().toString();
    const prefix = `EMP${year}`;

    // Find highest existing sequence for this year
    const existing = await Staff.find(
      { organizationId: getOrgBranchForCreate(req).organizationId, employeeId: { $regex: `^${prefix}\\d+$` } },
      { employeeId: 1 }
    ).lean();

    let maxSeq = 0;
    for (const s of existing) {
      const numPart = s.employeeId.slice(prefix.length);
      const num = parseInt(numPart, 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }

    const nextId = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;

    const response: ApiResponse = {
      success: true,
      message: 'Next employee ID generated',
      data: { employeeId: nextId }
    };
    res.json(response);
  } catch (error) {
    console.error('Next employee ID error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while generating the employee ID. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get staff member by ID
// @route   GET /api/staff/:id
// @access  Private
router.get('/:id', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);

    if (!staff) {
      const response: ApiResponse = {
        success: false,
        message: 'Staff member was not found.'
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse = {
      success: true,
      message: 'Staff member retrieved successfully',
      data: staff
    };

    res.json(response);
  } catch (error) {
    console.error('Get staff member error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading the staff details. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create new staff member
// @route   POST /api/staff
// @access  Private
router.post('/', checkPermission('staff', 'create'), validate(createStaffSchema), async (req: AuthenticatedRequest, res) => {
  try {
    // Employee IDs are unique within a school
    const orgBranch = getOrgBranchForCreate(req);
    const existingStaff = await Staff.findOne({ organizationId: orgBranch.organizationId, employeeId: req.body.employeeId });
    if (existingStaff) {
      const response: ApiResponse = {
        success: false,
        message: 'A staff member with this Employee ID already exists. Please use a different ID.'
      };
      return res.status(400).json(response);
    }

    // Check if email already exists (only if email is provided)
    if (req.body.email) {
      const existingEmail = await Staff.findOne({ email: req.body.email });
      if (existingEmail) {
        const response: ApiResponse = {
          success: false,
          message: 'A staff member with this email address already exists.'
        };
        return res.status(400).json(response);
      }
    }

    if (!orgBranch.branchId) {
      const response: ApiResponse = {
        success: false,
        message: 'Branch information is missing. Please select a branch before creating a staff member.'
      };
      return res.status(400).json(response);
    }

    // Create staff member with branch ID
    const staffData = {
      ...req.body,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    };

    const staff = new Staff(staffData);
    await staff.save();

    // Auto-create a User record with 'pending' approval status
    // The staff member will appear in User Access list for approval
    let userAccessRecord = null;
    if (staff.phone) {
      // Normalize mobile: strip country code prefix to get last 10 digits
      const normalizedMobile = staff.phone.replace(/^\+\d{1,4}/, '').slice(-10);
      // Check if a user with this mobile already exists
      const existingUser = await User.findOne({ mobile: normalizedMobile });
      if (!existingUser) {
        // Generate a temporary PIN (will be regenerated on approval)
        const tempPin = Math.floor(1000 + Math.random() * 9000).toString();
        const userRecord = new User({
          email: staff.email || `staff_${staff._id}@placeholder.local`,
          mobile: normalizedMobile,
          pin: tempPin,
          name: staff.name,
          role: 'staff',
          organizationId: orgBranch.organizationId,
          branchId: orgBranch.branchId,
          staffId: staff._id,
          permissions: [],
          status: 'inactive',
          approvalStatus: 'pending'
        });
        await userRecord.save();
        userAccessRecord = userRecord.toJSON();
      }
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Staff',
      details: `Created staff member: ${staff.name} (${staff.employeeId})`,
      ipAddress: req.ip,
      branchId: staff.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Staff member created successfully',
      data: staff
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create staff error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while creating the staff member. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Update staff member
// @route   PUT /api/staff/:id
// @access  Private
router.put('/:id', checkPermission('staff', 'update'), validate(updateStaffSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    // Check if email is being updated and already exists
    if (req.body.email) {
      const existingEmail = await Staff.findOne({ 
        email: req.body.email, 
        _id: { $ne: req.params.id } 
      });
      if (existingEmail) {
        const response: ApiResponse = {
          success: false,
          message: 'Another staff member already uses this email address.'
        };
        return res.status(400).json(response);
      }
    }

    const staff = await Staff.findOneAndUpdate(
      filter,
      req.body,
      { new: true, runValidators: true }
    );

    if (!staff) {
      const response: ApiResponse = {
        success: false,
        message: 'Staff member was not found.'
      };
      return res.status(404).json(response);
    }

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Staff',
      details: `Updated staff member: ${staff.name} (${staff.employeeId})`,
      ipAddress: req.ip,
      branchId: staff.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Staff member updated successfully',
      data: staff
    };

    res.json(response);
  } catch (error) {
    console.error('Update staff error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the staff member. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete staff member
// @route   DELETE /api/staff/:id
// @access  Private
router.delete('/:id', checkPermission('staff', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOneAndDelete(filter);

    if (!staff) {
      const response: ApiResponse = {
        success: false,
        message: 'Staff member was not found.'
      };
      return res.status(404).json(response);
    }

    // Their login must stop working too
    await User.updateMany({ staffId: staff._id }, { $set: { status: 'inactive' } });

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Staff',
      details: `Deleted staff member: ${staff.name} (${staff.employeeId})`,
      ipAddress: req.ip,
      branchId: staff.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Staff member deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete staff error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while deleting the staff member. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get staff statistics
// @route   GET /api/staff/stats/overview
// @access  Private
router.get('/stats/overview', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const [
      totalStaff,
      activeStaff,
      inactiveStaff,
      departmentStats,
      salaryStats
    ] = await Promise.all([
      Staff.countDocuments(filter),
      Staff.countDocuments({ ...filter, status: 'active' }),
      Staff.countDocuments({ ...filter, status: 'inactive' }),
      Staff.aggregate([
        { $match: filter },
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Staff.aggregate([
        { $match: filter },
        { 
          $group: { 
            _id: null, 
            totalSalary: { $sum: '$salary' },
            avgSalary: { $avg: '$salary' },
            minSalary: { $min: '$salary' },
            maxSalary: { $max: '$salary' }
          } 
        }
      ])
    ]);

    const response: ApiResponse = {
      success: true,
      message: 'Staff statistics retrieved successfully',
      data: {
        total: totalStaff,
        active: activeStaff,
        inactive: inactiveStaff,
        departmentStats,
        salaryStats: salaryStats[0] || {
          totalSalary: 0,
          avgSalary: 0,
          minSalary: 0,
          maxSalary: 0
        }
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get staff stats error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading statistics. Please try again.'
    };
    res.status(500).json(response);
  }
});

// ── SALARY INCREMENT ────────────────────────────────────────────────

const salaryIncrementSchema = Joi.object({
  newSalary: Joi.number().min(0).required(),
  effectiveDate: Joi.date().required(),
  reason: Joi.string().required().trim()
});

// @desc    Add salary increment for staff
// @route   POST /api/staff/:id/salary-increment
// @access  Private
router.post('/:id/salary-increment', checkPermission('staff', 'update'), validate(salaryIncrementSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    const previousSalary = staff.salary;
    const { newSalary, effectiveDate, reason } = req.body;

    // Push to salary history
    staff.salaryHistory = staff.salaryHistory || [];
    staff.salaryHistory.push({
      previousSalary,
      newSalary,
      effectiveDate,
      reason,
      incrementedBy: req.user!.name,
      createdAt: new Date()
    });

    staff.salary = newSalary;
    await staff.save();

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Staff',
      details: `Salary increment for ${staff.name}: ${previousSalary} → ${newSalary} (${reason})`,
      ipAddress: req.ip,
      branchId: staff.branchId
    });

    res.json({ success: true, message: 'Salary increment recorded successfully', data: staff } as ApiResponse);
  } catch (error) {
    console.error('Salary increment error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while recording the salary increment. Please try again.' } as ApiResponse);
  }
});

// @desc    Get salary history for staff
// @route   GET /api/staff/:id/salary-history
// @access  Private
router.get('/:id/salary-history', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter).select('name employeeId salary salaryHistory');
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    res.json({
      success: true,
      message: 'Salary history retrieved successfully',
      data: {
        name: staff.name,
        employeeId: staff.employeeId,
        currentSalary: staff.salary,
        history: (staff.salaryHistory || []).sort((a: any, b: any) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Get salary history error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading salary history. Please try again.' } as ApiResponse);
  }
});

// ── SEPARATION (TERMINATION / RESIGNATION) ──────────────────────────

const separationSchema = Joi.object({
  separationType: Joi.string().valid('terminated', 'resigned').required(),
  separationDate: Joi.date().required(),
  lastWorkingDate: Joi.date().required(),
  separationReason: Joi.string().required().trim()
});

// @desc    Record staff termination or resignation
// @route   POST /api/staff/:id/separation
// @access  Private
router.post('/:id/separation', checkPermission('staff', 'update'), validate(separationSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    if (staff.status === 'terminated' || staff.status === 'resigned') {
      return res.status(400).json({ success: false, message: 'Staff member is already separated' } as ApiResponse);
    }

    const { separationType, separationDate, lastWorkingDate, separationReason } = req.body;

    staff.status = separationType;
    staff.separationType = separationType;
    staff.separationDate = separationDate;
    staff.lastWorkingDate = lastWorkingDate;
    staff.separationReason = separationReason;
    await staff.save();

    // Their login must stop working too
    await User.updateMany({ staffId: staff._id }, { $set: { status: 'inactive' } });

    const actionLabel = separationType === 'terminated' ? 'Terminated' : 'Resigned';

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Staff',
      details: `${actionLabel}: ${staff.name} (${staff.employeeId}) - ${separationReason}`,
      ipAddress: req.ip,
      branchId: staff.branchId
    });

    res.json({ success: true, message: `Staff ${actionLabel.toLowerCase()} successfully`, data: staff } as ApiResponse);
  } catch (error) {
    console.error('Staff separation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while processing the separation. Please try again.' } as ApiResponse);
  }
});

// ── EXPERIENCE CERTIFICATE ──────────────────────────────────────────

// @desc    Generate experience certificate data for staff
// @route   GET /api/staff/:id/experience-certificate
// @access  Private
router.get('/:id/experience-certificate', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    // Get organization and branch info
    const [org, branch] = await Promise.all([
      Organization.findById(staff.organizationId),
      Branch.findById(staff.branchId)
    ]);

    const endDate = staff.lastWorkingDate || (staff.status === 'active' ? new Date() : staff.separationDate || new Date());
    const startDate = staff.dateOfJoining;

    // Calculate duration
    const diffMs = new Date(endDate).getTime() - new Date(startDate).getTime();
    const diffYears = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25));
    const diffMonths = Math.floor((diffMs % (1000 * 60 * 60 * 24 * 365.25)) / (1000 * 60 * 60 * 24 * 30.44));

    const certificateData = {
      staffName: staff.name,
      employeeId: staff.employeeId,
      designation: staff.designation,
      department: staff.department,
      category: staff.category,
      dateOfJoining: staff.dateOfJoining,
      lastWorkingDate: endDate,
      duration: `${diffYears} year(s) and ${diffMonths} month(s)`,
      status: staff.status,
      organizationName: org?.name || '',
      organizationAddress: org?.address || '',
      organizationPhone: org?.phone || '',
      organizationEmail: org?.email || '',
      organizationLogo: org?.logo || '',
      branchName: branch?.name || '',
      branchAddress: branch?.address || '',
      principalName: branch?.principalName || '',
      issueDate: new Date(),
    };

    res.json({ success: true, message: 'Experience certificate data generated', data: certificateData } as ApiResponse);
  } catch (error) {
    console.error('Experience certificate error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while generating the experience certificate. Please try again.' } as ApiResponse);
  }
});

// ── LETTER CONTEXT (appointment / promotion / experience / termination) ──

// @desc    Get the full context needed to generate any HR letter for a staff member
// @route   GET /api/staff/:id/letter-context
// @access  Private
router.get('/:id/letter-context', checkPermission('staff', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    const [org, branch] = await Promise.all([
      Organization.findById(staff.organizationId),
      Branch.findById(staff.branchId)
    ]);

    const endDate = staff.lastWorkingDate || (staff.status === 'active' ? new Date() : staff.separationDate || new Date());
    const diffMs = new Date(endDate).getTime() - new Date(staff.dateOfJoining).getTime();
    const diffYears = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25)));
    const diffMonths = Math.max(0, Math.floor((diffMs % (1000 * 60 * 60 * 24 * 365.25)) / (1000 * 60 * 60 * 24 * 30.44)));

    const lastIncrement = (staff.salaryHistory || [])
      .slice()
      .sort((a: any, b: any) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())[0];

    res.json({
      success: true,
      message: 'Letter context generated',
      data: {
        staffName: staff.name,
        employeeId: staff.employeeId,
        designation: staff.designation,
        department: staff.department,
        category: staff.category,
        address: staff.address,
        phone: staff.phone,
        email: staff.email,
        dateOfJoining: staff.dateOfJoining,
        salary: staff.salary,
        status: staff.status,
        separationType: staff.separationType,
        separationDate: staff.separationDate,
        separationReason: staff.separationReason,
        lastWorkingDate: endDate,
        duration: `${diffYears} year(s) and ${diffMonths} month(s)`,
        previousDesignation: lastIncrement ? staff.designation : staff.designation,
        previousSalary: lastIncrement?.previousSalary,
        organizationName: org?.name || '',
        organizationAddress: org?.address || '',
        organizationPhone: org?.phone || '',
        organizationEmail: org?.email || '',
        organizationLogo: org?.logo || '',
        branchName: branch?.name || '',
        branchAddress: branch?.address || '',
        principalName: branch?.principalName || '',
        issueDate: new Date(),
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Letter context error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while preparing the letter. Please try again.' } as ApiResponse);
  }
});

// ── STAFF DOCUMENTS ─────────────────────────────────────────────────

const addDocumentSchema = Joi.object({
  title: Joi.string().min(1).max(200).required().trim(),
  type: Joi.string()
    .valid('id_proof', 'resume', 'certificate', 'contract', 'offer_letter', 'appointment_letter', 'qualification', 'other')
    .default('other'),
  url: Joi.string().min(1).max(2000).required().trim(),
  fileName: Joi.string().allow('').max(300),
  note: Joi.string().allow('').max(1000),
});

// @desc    Add a document to a staff member
// @route   POST /api/staff/:id/documents
// @access  Private
router.post('/:id/documents', checkPermission('staff', 'update'), validate(addDocumentSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    staff.documents = staff.documents || [];
    staff.documents.push({
      title: req.body.title,
      type: req.body.type || 'other',
      url: req.body.url,
      fileName: req.body.fileName || '',
      note: req.body.note || '',
      uploadedBy: req.user!.name,
      uploadedAt: new Date(),
    } as any);
    await staff.save();

    res.status(201).json({ success: true, message: 'Document added successfully', data: staff.documents } as ApiResponse);
  } catch (error) {
    console.error('Add staff document error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while adding the document. Please try again.' } as ApiResponse);
  }
});

// @desc    Delete a document from a staff member
// @route   DELETE /api/staff/:id/documents/:docId
// @access  Private
router.delete('/:id/documents/:docId', checkPermission('staff', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));

    const staff = await Staff.findOne(filter);
    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff member was not found.' } as ApiResponse);
    }

    const before = (staff.documents || []).length;
    staff.documents = (staff.documents || []).filter((d: any) => String(d._id) !== req.params.docId) as any;
    if ((staff.documents || []).length === before) {
      return res.status(404).json({ success: false, message: 'Document was not found.' } as ApiResponse);
    }
    await staff.save();

    res.json({ success: true, message: 'Document deleted successfully', data: staff.documents } as ApiResponse);
  } catch (error) {
    console.error('Delete staff document error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the document. Please try again.' } as ApiResponse);
  }
});

export default router;