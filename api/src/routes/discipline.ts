import express from 'express';
import Joi from 'joi';
import { DisciplineRecord } from '../models/DisciplineRecord';
import { Student } from '../models/Student';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

const TYPES = ['incident', 'warning', 'suspension', 'detention', 'merit', 'award'];

const createSchema = Joi.object({
  studentId: Joi.string().required(),
  date: Joi.date().optional(),
  type: Joi.string().valid(...TYPES).default('incident'),
  severity: Joi.string().valid('low', 'medium', 'high').default('low'),
  title: Joi.string().min(2).max(160).required().trim(),
  description: Joi.string().optional().allow('').trim(),
  actionTaken: Joi.string().optional().allow('').trim(),
  points: Joi.number().default(0),
  status: Joi.string().valid('open', 'resolved').default('open'),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const updateSchema = Joi.object({
  date: Joi.date().optional(),
  type: Joi.string().valid(...TYPES).optional(),
  severity: Joi.string().valid('low', 'medium', 'high').optional(),
  title: Joi.string().min(2).max(160).optional().trim(),
  description: Joi.string().optional().allow('').trim(),
  actionTaken: Joi.string().optional().allow('').trim(),
  points: Joi.number().optional(),
  status: Joi.string().valid('open', 'resolved').optional(),
  resolvedDate: Joi.date().optional().allow(null, ''),
  notes: Joi.string().optional().allow('').trim()
});

// GET /api/discipline
router.get('/', checkPermission('discipline', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.type) filter.type = req.query.type;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) filter.studentName = { $regex: escapeRegex(req.query.search), $options: 'i' };
    const items = await DisciplineRecord.find(filter).sort({ date: -1 }).lean();
    res.json({ success: true, message: 'Discipline records retrieved successfully', data: items } as ApiResponse);
  } catch (error) {
    console.error('Get discipline error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading discipline records.' } as ApiResponse);
  }
});

// POST /api/discipline
router.post('/', checkPermission('discipline', 'create'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);
    const studentFilter: any = { _id: req.body.studentId };
    Object.assign(studentFilter, getOrgBranchFilter(req));
    const student = await Student.findOne(studentFilter).select('name class');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);
    const item = await DisciplineRecord.create({
      ...req.body,
      studentName: student.name,
      className: (student as any).class,
      reportedBy: req.user!.name,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    res.status(201).json({ success: true, message: 'Discipline record created successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Create discipline error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the record.' } as ApiResponse);
  }
});

// PUT /api/discipline/:id
router.put('/:id', checkPermission('discipline', 'update'), validate(updateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const body = { ...req.body };
    if (body.status === 'resolved' && !body.resolvedDate) body.resolvedDate = new Date();
    const item = await DisciplineRecord.findOneAndUpdate(filter, { $set: body }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Record not found.' } as ApiResponse);
    res.json({ success: true, message: 'Discipline record updated successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Update discipline error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the record.' } as ApiResponse);
  }
});

// DELETE /api/discipline/:id
router.delete('/:id', checkPermission('discipline', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await DisciplineRecord.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Record not found.' } as ApiResponse);
    res.json({ success: true, message: 'Discipline record deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete discipline error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the record.' } as ApiResponse);
  }
});

export default router;
