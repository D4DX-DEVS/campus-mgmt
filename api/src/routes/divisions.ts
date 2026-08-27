import express from 'express';
import mongoose from 'mongoose';
import { Division } from '../models/Division';
import { Class } from '../models/Class';
import { Staff } from '../models/Staff';
import { Student } from '../models/Student';
import { ActivityLog } from '../models/ActivityLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import Joi from 'joi';

import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import {
  resolveTeacherStaff,
  resolveTeacherAllocations,
  teacherCanAccessClass,
  TEACHER_FORBIDDEN,
  TEACHER_STAFF_NOT_FOUND,
} from '../utils/teacherOwnership';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticate);

// Validation schemas
const createDivisionSchema = Joi.object({
  classId: Joi.string().required(),
  className: Joi.string().required().trim(),
  name: Joi.string().required().trim(),
  capacity: Joi.number().integer().min(1).required(),
  classTeacherId: Joi.string().optional().allow(''),
  status: Joi.string().valid('active', 'inactive').default('active')
});

const updateDivisionSchema = Joi.object({
  classId: Joi.string().optional(),
  className: Joi.string().optional().trim(),
  name: Joi.string().optional().trim(),
  capacity: Joi.number().integer().min(1).optional(),
  classTeacherId: Joi.string().optional().allow(''),
  classTeacherName: Joi.string().optional().allow('').trim(),
  status: Joi.string().valid('active', 'inactive').optional()
});

const queryDivisionsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(10),
  search: Joi.string().optional().allow(''),
  classId: Joi.string().optional().allow(''),
  status: Joi.string().valid('active', 'inactive').optional(),
  sortBy: Joi.string().valid('name', 'className', 'capacity', 'createdAt').default('className'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc')
});

// @desc    Get all divisions
// @route   GET /api/divisions
// @access  Private
router.get('/', checkPermission('divisions', 'read'), validateQuery(queryDivisionsSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      classId = '',
      status = '',
      sortBy = 'className',
      sortOrder = 'asc'
    } = req.query as QueryParams;

    // Build filter object
    const filter: any = {};

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { className: { $regex: search, $options: 'i' } },
        { classTeacherName: { $regex: search, $options: 'i' } }
      ];
    }

    if (classId) filter.classId = classId;
    if (status) filter.status = status;

    // Calculate pagination
    const skip = (page - 1) * limit;
    const sortOptions: any = {};
    sortOptions[sortBy] = sortOrder === 'asc' ? 1 : -1;

    // Execute query with student count
    const [divisions, total] = await Promise.all([
      Division.aggregate([
        { $match: filter },
        {
          $lookup: {
            from: 'classes',
            localField: 'classId',
            foreignField: '_id',
            as: 'classInfo'
          }
        },
        {
          $lookup: {
            from: 'staffs',
            localField: 'classTeacherId',
            foreignField: '_id',
            as: 'teacherInfo'
          }
        },
        {
          $addFields: {
            className: { $arrayElemAt: ['$classInfo.name', 0] },
            classTeacherName: { $arrayElemAt: ['$teacherInfo.name', 0] }
          }
        },
        { $project: { classInfo: 0, teacherInfo: 0 } },
        { $sort: sortOptions },
        ...(limit > 0 ? [{ $skip: skip }, { $limit: limit }] : [])
      ]),
      Division.countDocuments(filter)
    ]);

    // Get student count for each division
    const divisionsWithStudentCount = await Promise.all(
      divisions.map(async (division) => {
        const studentCount = await Student.countDocuments({
          class: division.className,
          section: division.name,
          branchId: division.branchId
        });
        return {
          ...division,
          studentCount,
          availableCapacity: division.capacity - studentCount
        };
      })
    );

    const response: ApiResponse = {
      success: true,
      message: 'Divisions retrieved successfully',
      data: divisionsWithStudentCount,
      pagination: {
        page,
        limit,
        total,
        pages: (limit > 0 ? Math.ceil(total / limit) : 1)
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get divisions error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading divisions. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get division by ID
// @route   GET /api/divisions/:id
// @access  Private
router.get('/:id', checkPermission('divisions', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const divisionData = await Division.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: 'classes',
          localField: 'classId',
          foreignField: '_id',
          as: 'classInfo'
        }
      },
      {
        $lookup: {
          from: 'staffs',
          localField: 'classTeacherId',
          foreignField: '_id',
          as: 'teacherInfo'
        }
      },
      {
        $addFields: {
          className: { $arrayElemAt: ['$classInfo.name', 0] },
          classTeacherName: { $arrayElemAt: ['$teacherInfo.name', 0] }
        }
      },
      { $project: { classInfo: 0, teacherInfo: 0 } }
    ]);

    if (!divisionData || divisionData.length === 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Division was not found.'
      };
      return res.status(404).json(response);
    }

    const division = divisionData[0];

    // Get student count
    const studentCount = await Student.countDocuments({
      class: division.className,
      section: division.name,
      branchId: division.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Division retrieved successfully',
      data: {
        ...division,
        studentCount,
        availableCapacity: division.capacity - studentCount
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Get division error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading division. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Create new division
// @route   POST /api/divisions
// @access  Private
router.post('/', checkPermission('divisions', 'create'), validate(createDivisionSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { classId, name, capacity, classTeacherId } = req.body;

    // Verify class exists and belongs to the same org/branch
    const classFilter: any = { _id: classId };
    Object.assign(classFilter, getOrgBranchFilter(req));
    const classExists = await Class.findOne(classFilter);

    if (!classExists) {
      const response: ApiResponse = {
        success: false,
        message: 'Class was not found.'
      };
      return res.status(404).json(response);
    }

    // Check if division name already exists for the same class
    const divisionFilter: any = { classId, name };
    if (!['platform_admin', 'org_admin'].includes(req.user!.role)) {
      divisionFilter.branchId = req.user!.branchId;
    } else {
      // For super admin, use the class's branchId
      divisionFilter.branchId = classExists.branchId;
    }
    const existingDivision = await Division.findOne(divisionFilter);

    if (existingDivision) {
      const response: ApiResponse = {
        success: false,
        message: 'Division with this name already exists for the class'
      };
      return res.status(400).json(response);
    }

    // Verify class teacher exists if provided
    let classTeacherName = '';
    if (classTeacherId) {
      const teacherFilter: any = { _id: classTeacherId };
      if (!['platform_admin', 'org_admin'].includes(req.user!.role)) {
        teacherFilter.branchId = req.user!.branchId;
      } else {
        // For super admin, use the class's branchId
        teacherFilter.branchId = classExists.branchId;
      }
      const teacher = await Staff.findOne(teacherFilter);

      if (!teacher) {
        const response: ApiResponse = {
          success: false,
          message: 'The assigned class teacher was not found in the staff records.'
        };
        return res.status(404).json(response);
      }
      classTeacherName = teacher.name;
    }

    // Create division
    const divisionData = {
      classId,
      className: classExists.name,
      name,
      capacity,
      classTeacherId: classTeacherId || undefined,
      classTeacherName: classTeacherName || undefined,
      branchId: !['platform_admin', 'org_admin'].includes(req.user!.role) ? req.user!.branchId : classExists.branchId,
      organizationId: req.user!.organizationId || classExists.organizationId
    };

    const division = new Division(divisionData);
    await division.save();

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Divisions',
      details: `Created division: ${classExists.name}-${name}`,
      ipAddress: req.ip,
      organizationId: req.user!.organizationId,
      branchId: division.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Division created successfully',
      data: division
    };

    res.status(201).json(response);
  } catch (error) {
    console.error('Create division error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while creating the division. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Update division
// @route   PUT /api/divisions/:id
// @access  Private
router.put('/:id', checkPermission('divisions', 'update'), validate(updateDivisionSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const existingDivision = await Division.findOne(filter);
    if (!existingDivision) {
      const response: ApiResponse = {
        success: false,
        message: 'Division was not found.'
      };
      return res.status(404).json(response);
    }

    // Check if division name is being updated and already exists
    if (req.body.name && req.body.name !== existingDivision.name) {
      const duplicateDivision = await Division.findOne({
        classId: existingDivision.classId,
        name: req.body.name,
        branchId: existingDivision.branchId,
        _id: { $ne: req.params.id }
      });

      if (duplicateDivision) {
        const response: ApiResponse = {
          success: false,
          message: 'Another division with this name already exists for the class'
        };
        return res.status(400).json(response);
      }
    }

    // Verify class teacher exists if provided
    let updateData = { ...req.body };
    if (req.body.classTeacherId) {
      const teacher = await Staff.findOne({
        _id: req.body.classTeacherId,
        branchId: existingDivision.branchId
      });

      if (!teacher) {
        const response: ApiResponse = {
          success: false,
          message: 'The assigned class teacher was not found in the staff records.'
        };
        return res.status(404).json(response);
      }
      updateData.classTeacherName = teacher.name;
    } else if (req.body.classTeacherId === '') {
      updateData.classTeacherId = undefined;
      updateData.classTeacherName = undefined;
    }

    const updatedDivision = await Division.findOneAndUpdate(
      filter,
      updateData,
      { new: true, runValidators: true }
    );

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'UPDATE',
      module: 'Divisions',
      details: `Updated division: ${updatedDivision!.className}-${updatedDivision!.name}`,
      ipAddress: req.ip,
      branchId: updatedDivision!.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Division updated successfully',
      data: updatedDivision
    };

    res.json(response);
  } catch (error) {
    console.error('Update division error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while updating the division. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Delete division
// @route   DELETE /api/divisions/:id
// @access  Private
router.delete('/:id', checkPermission('divisions', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };

    // Branch filter for non-super admins
    Object.assign(filter, getOrgBranchFilter(req));

    const division = await Division.findOne(filter);
    if (!division) {
      const response: ApiResponse = {
        success: false,
        message: 'Division was not found.'
      };
      return res.status(404).json(response);
    }

    // Check if division has students
    const studentsCount = await Student.countDocuments({
      class: division.className,
      section: division.name,
      branchId: division.branchId
    });

    if (studentsCount > 0) {
      const response: ApiResponse = {
        success: false,
        message: 'Cannot delete division with existing students. Please move students first.'
      };
      return res.status(400).json(response);
    }

    await Division.findOneAndDelete(filter);

    // Log activity
    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Divisions',
      details: `Deleted division: ${division.className}-${division.name}`,
      ipAddress: req.ip,
      branchId: division.branchId
    });

    const response: ApiResponse = {
      success: true,
      message: 'Division deleted successfully'
    };

    res.json(response);
  } catch (error) {
    console.error('Delete division error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while deleting the division. Please try again.'
    };
    res.status(500).json(response);
  }
});

// @desc    Get divisions by class ID
// @route   GET /api/divisions/class/:classId
// @access  Private — teachers (TeacherAllocation ownership), branch_admin+, or divisions→read permission
router.get('/class/:classId', async (req: AuthenticatedRequest, res) => {
  try {
    // ── Authorization ────────────────────────────────────────────────────────
    if (req.user!.role === 'teacher') {
      // Teacher: must have an active TeacherAllocation for the requested class
      const staff = await resolveTeacherStaff(req);
      if (!staff) {
        return res.status(403).json(TEACHER_STAFF_NOT_FOUND);
      }
      const allocations = await resolveTeacherAllocations(req, staff._id);
      if (!teacherCanAccessClass(allocations, req.params.classId)) {
        return res.status(403).json(TEACHER_FORBIDDEN);
      }
    } else if (!['platform_admin', 'org_admin', 'branch_admin'].includes(req.user!.role)) {
      // Other non-admin roles: require divisions → read permission (unchanged behavior)
      const hasPermission = req.user!.permissions.some(
        (p) => p.module === 'divisions' && p.actions.includes('read')
      );
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: "You don't have permission to view Divisions. Please contact your administrator.",
        });
      }
    }
    // platform_admin / org_admin / branch_admin: no further restriction (unchanged)
    // ─────────────────────────────────────────────────────────────────────────

    // First, let's find the class to get its name
    const classInfo = await Class.findById(req.params.classId);
    
    if (!classInfo) {
      const response: ApiResponse = {
        success: false,
        message: 'Class was not found.'
      };
      return res.status(404).json(response);
    }

    // Convert classId to ObjectId
    const classIdFilter = new mongoose.Types.ObjectId(req.params.classId);
    
    const filter: any = { classId: classIdFilter };

    // Org + Branch filter
    Object.assign(filter, getOrgBranchFilter(req));

    let divisions = await Division.find(filter)
      .populate('classTeacherId', 'name designation')
      .sort({ name: 1 });


    // If no divisions found by classId, try searching by className as fallback
    if (divisions.length === 0) {
      const fallbackFilter: any = { className: classInfo.name };
      Object.assign(fallbackFilter, getOrgBranchFilter(req));
      
      divisions = await Division.find(fallbackFilter)
        .populate('classTeacherId', 'name designation')
        .sort({ name: 1 });
      
    }

    // Teacher-specific recovery: if both branch-scoped queries returned nothing,
    // retry using classId + organizationId only (no branchId constraint).
    // This handles Division documents created with branchId: null (org-level class
    // setup) which are invisible to the branch filter but are legitimate for the
    // teacher's allocated class.
    //
    // SECURITY: This path is only reached after the TeacherAllocation ownership
    // check above has already confirmed the teacher is allocated to req.params.classId.
    // An unauthorized teacher never reaches this point — they receive 403 above.
    if (req.user!.role === 'teacher' && divisions.length === 0) {
      const teacherFallbackFilter: any = { classId: classIdFilter };
      if (req.user!.organizationId) {
        teacherFallbackFilter.organizationId = new mongoose.Types.ObjectId(
          String(req.user!.organizationId)
        );
      }
      divisions = await Division.find(teacherFallbackFilter)
        .populate('classTeacherId', 'name designation')
        .sort({ name: 1 });
    }

    // Get student count for each division
    const divisionsWithStudentCount = await Promise.all(
      divisions.map(async (division) => {
        const studentCount = await Student.countDocuments({
          classId: division.classId,
          section: division.name,
          branchId: division.branchId
        });
        return {
          ...division.toObject(),
          studentCount,
          availableCapacity: division.capacity - studentCount
        };
      })
    );

    const response: ApiResponse = {
      success: true,
      message: 'Divisions retrieved successfully',
      data: divisionsWithStudentCount
    };

    res.json(response);
  } catch (error) {
    console.error('Get divisions by class error:', error);
    const response: ApiResponse = {
      success: false,
      message: 'Something went wrong while loading divisions. Please try again.'
    };
    res.status(500).json(response);
  }
});

export default router;