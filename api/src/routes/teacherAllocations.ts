import express from 'express';
import { Types } from 'mongoose';
import Joi from 'joi';
import { TeacherAllocation } from '../models/TeacherAllocation';
import { Staff } from '../models/Staff';
import { authenticate, authorize } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

const createSchema = Joi.object({
  teacherId: Joi.string().required(),
  teacherName: Joi.string().required(),
  classId: Joi.string().required(),
  className: Joi.string().required(),
  divisionId: Joi.string().allow('', null),
  divisionName: Joi.string().allow('', null),
  subjectId: Joi.string().allow('', null),
  subjectName: Joi.string().allow('', null),
  isClassTeacher: Joi.boolean().default(false),
  academicYear: Joi.string().required(),
});

const bulkSchema = Joi.object({
  allocations: Joi.array().items(createSchema).min(1).required(),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(100),
  teacherId: Joi.string().allow(''),
  classId: Joi.string().allow(''),
  academicYear: Joi.string().allow(''),
});

// @desc    Get allocations
// @route   GET /api/teacher-allocations
// @access  Admin, Teacher (own)
router.get('/', validateQuery(querySchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { page = 1, limit = 100, teacherId, classId, academicYear } = req.query as any;
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));

    // Teacher can only see their own allocations. TeacherAllocation.teacherId stores the
    // teacher's Staff _id (not their User _id), so resolve their Staff record first —
    // same lookup already used by GET /timetables/my-schedule.
    if (req.user!.role === 'teacher') {
      const staff = await Staff.findOne({
        email: req.user!.email,
        branchId: req.user!.branchId,
        status: 'active',
      }).lean() as any;
      filter.teacherId = staff ? staff._id : null;
    } else if (teacherId && Types.ObjectId.isValid(teacherId)) {
      filter.teacherId = new Types.ObjectId(teacherId);
    }

    if (classId && Types.ObjectId.isValid(classId)) filter.classId = new Types.ObjectId(classId);
    if (academicYear && academicYear !== 'all') filter.academicYear = academicYear;

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      TeacherAllocation.find(filter).sort({ className: 1, subjectName: 1 }).skip(skip).limit(Number(limit)).lean(),
      TeacherAllocation.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: { page: Number(page), limit: Number(limit), total, pages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1) },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get my allocations (teacher shortcut)
// @route   GET /api/teacher-allocations/my
// @access  Teacher
router.get('/my', async (req: AuthenticatedRequest, res) => {
  try {
    // TeacherAllocation.teacherId stores the teacher's Staff _id (not their User _id),
    // so resolve their Staff record first — same lookup used by GET /timetables/my-schedule.
    const staff = await Staff.findOne({
      email: req.user!.email,
      branchId: req.user!.branchId,
      status: 'active',
    }).lean() as any;

    if (!staff) {
      return res.status(404).json({ success: false, message: 'Staff profile not found. Ensure your email matches your staff record.' });
    }

    const filter: any = { teacherId: staff._id };
    Object.assign(filter, getOrgBranchFilter(req));

    const items = await TeacherAllocation.find(filter).sort({ className: 1, subjectName: 1 }).lean();
    res.json({ success: true, data: items });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Create allocation
// @route   POST /api/teacher-allocations
// @access  Admin only
router.post('/', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);

    const allocation = await TeacherAllocation.create({
      ...req.body,
      teacherId: new Types.ObjectId(req.body.teacherId),
      classId: new Types.ObjectId(req.body.classId),
      divisionId: req.body.divisionId ? new Types.ObjectId(req.body.divisionId) : undefined,
      subjectId: req.body.subjectId ? new Types.ObjectId(req.body.subjectId) : undefined,
      ...orgBranch,
    });

    res.status(201).json({ success: true, message: 'Allocation created', data: allocation });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'This teacher is already allocated to this class and subject.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Bulk create allocations
// @route   POST /api/teacher-allocations/bulk
// @access  Admin only
router.post('/bulk', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(bulkSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    const { allocations } = req.body;

    const docs = allocations.map((a: any) => ({
      ...a,
      teacherId: new Types.ObjectId(a.teacherId),
      classId: new Types.ObjectId(a.classId),
      divisionId: a.divisionId ? new Types.ObjectId(a.divisionId) : undefined,
      subjectId: a.subjectId ? new Types.ObjectId(a.subjectId) : undefined,
      ...orgBranch,
    }));

    const result = await TeacherAllocation.insertMany(docs, { ordered: false }).catch((err) => {
      // Some might be duplicates — return what succeeded
      if (err.insertedDocs) return err.insertedDocs;
      throw err;
    });

    res.status(201).json({ success: true, message: `${Array.isArray(result) ? result.length : 0} allocations created`, data: result });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Update allocation
// @route   PUT /api/teacher-allocations/:id
// @access  Admin only
router.put('/:id', authorize('platform_admin', 'org_admin', 'branch_admin'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });

    const setFields: any = {
      teacherId: new Types.ObjectId(req.body.teacherId),
      teacherName: req.body.teacherName,
      classId: new Types.ObjectId(req.body.classId),
      className: req.body.className,
      isClassTeacher: req.body.isClassTeacher,
      academicYear: req.body.academicYear,
    };
    const unsetFields: any = {};
    if (req.body.divisionId) setFields.divisionId = new Types.ObjectId(req.body.divisionId);
    else unsetFields.divisionId = '';
    if (req.body.divisionName) setFields.divisionName = req.body.divisionName;
    else unsetFields.divisionName = '';
    if (req.body.subjectId) setFields.subjectId = new Types.ObjectId(req.body.subjectId);
    else unsetFields.subjectId = '';
    if (req.body.subjectName) setFields.subjectName = req.body.subjectName;
    else unsetFields.subjectName = '';

    const updateOp: any = { $set: setFields };
    if (Object.keys(unsetFields).length) updateOp.$unset = unsetFields;

    const filter: any = { _id: id };
    Object.assign(filter, getOrgBranchFilter(req));

    const allocation = await TeacherAllocation.findOneAndUpdate(filter, updateOp, { new: true, runValidators: true });
    if (!allocation) return res.status(404).json({ success: false, message: 'Not found' });

    res.json({ success: true, message: 'Allocation updated', data: allocation });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'This teacher is already allocated to this class and subject.' });
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete allocation
// @route   DELETE /api/teacher-allocations/:id
// @access  Admin only
router.delete('/:id', authorize('platform_admin', 'org_admin', 'branch_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });

    const result = await TeacherAllocation.findByIdAndDelete(id);
    if (!result) return res.status(404).json({ success: false, message: 'Not found' });

    res.json({ success: true, message: 'Allocation removed' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete all allocations for a class+academicYear
// @route   DELETE /api/teacher-allocations/class/:classId
// @access  Admin only
router.delete('/class/:classId', authorize('platform_admin', 'org_admin', 'branch_admin'), async (req: AuthenticatedRequest, res) => {
  try {
    const { classId } = req.params;
    const { academicYear } = req.query as any;
    if (!Types.ObjectId.isValid(classId)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });

    const filter: any = { classId: new Types.ObjectId(classId) };
    if (academicYear) filter.academicYear = academicYear;
    Object.assign(filter, getOrgBranchFilter(req));

    const result = await TeacherAllocation.deleteMany(filter);
    res.json({ success: true, message: `${result.deletedCount} allocations removed` });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
