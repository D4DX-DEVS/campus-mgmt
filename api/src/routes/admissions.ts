import express from 'express';
import Joi from 'joi';
import { Admission } from '../models/Admission';
import { Student } from '../models/Student';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

const STATUSES = ['enquiry', 'application', 'interview', 'offered', 'admitted', 'rejected', 'withdrawn'];
const SOURCES = ['walk_in', 'website', 'referral', 'phone', 'social', 'other'];

const createSchema = Joi.object({
  applicantName: Joi.string().min(2).max(120).required().trim(),
  dateOfBirth: Joi.date().optional().allow(null, ''),
  gender: Joi.string().valid('male', 'female', 'other').optional().allow(''),
  classApplyingFor: Joi.string().optional().allow('').trim(),
  academicYear: Joi.string().optional().allow('').trim(),
  parentName: Joi.string().optional().allow('').trim(),
  parentMobile: Joi.string().optional().allow('').trim(),
  parentEmail: Joi.string().email().optional().allow('').trim(),
  address: Joi.string().optional().allow('').trim(),
  previousSchool: Joi.string().optional().allow('').trim(),
  source: Joi.string().valid(...SOURCES).default('walk_in'),
  status: Joi.string().valid(...STATUSES).default('enquiry'),
  enquiryDate: Joi.date().optional(),
  followUpDate: Joi.date().optional().allow(null, ''),
  assignedTo: Joi.string().optional().allow('').trim(),
  notes: Joi.string().optional().allow('').trim(),
  applicationNo: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const updateSchema = Joi.object({
  applicantName: Joi.string().min(2).max(120).optional().trim(),
  dateOfBirth: Joi.date().optional().allow(null, ''),
  gender: Joi.string().valid('male', 'female', 'other').optional().allow(''),
  classApplyingFor: Joi.string().optional().allow('').trim(),
  academicYear: Joi.string().optional().allow('').trim(),
  parentName: Joi.string().optional().allow('').trim(),
  parentMobile: Joi.string().optional().allow('').trim(),
  parentEmail: Joi.string().email().optional().allow('').trim(),
  address: Joi.string().optional().allow('').trim(),
  previousSchool: Joi.string().optional().allow('').trim(),
  source: Joi.string().valid(...SOURCES).optional(),
  status: Joi.string().valid(...STATUSES).optional(),
  enquiryDate: Joi.date().optional(),
  followUpDate: Joi.date().optional().allow(null, ''),
  assignedTo: Joi.string().optional().allow('').trim(),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(20),
  search: Joi.string().optional().allow(''),
  status: Joi.string().valid(...STATUSES).optional(),
  source: Joi.string().valid(...SOURCES).optional(),
  sortBy: Joi.string().valid('enquiryDate', 'followUpDate', 'applicantName', 'createdAt').default('enquiryDate'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc')
});

// GET /api/admissions
router.get('/', checkPermission('admissions', 'read'), validateQuery(querySchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { page = 1, limit = 20, search = '', status = '', source = '', sortBy = 'enquiryDate', sortOrder = 'desc' } = req.query as QueryParams & { source?: string };
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (search) {
      filter.$or = [
        { applicantName: { $regex: escapeRegex(search), $options: 'i' } },
        { parentName: { $regex: escapeRegex(search), $options: 'i' } },
        { parentMobile: { $regex: escapeRegex(search), $options: 'i' } },
        { applicationNo: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }
    if (status) filter.status = status;
    if (source) filter.source = source;

    const skip = (page - 1) * limit;
    const sort: any = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };
    const [items, total] = await Promise.all([
      Admission.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      Admission.countDocuments(filter)
    ]);

    // Pipeline counts for the board summary
    const statusAgg = await Admission.aggregate([
      { $match: getOrgBranchFilter(req) },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    const counts: Record<string, number> = {};
    statusAgg.forEach((s: any) => { counts[s._id] = s.count; });

    res.json({
      success: true,
      message: 'Admissions retrieved successfully',
      data: items,
      meta: { counts },
      pagination: { page, limit, total, pages: limit > 0 ? Math.ceil(total / limit) : 1 }
    } as ApiResponse);
  } catch (error) {
    console.error('Get admissions error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading admissions.' } as ApiResponse);
  }
});

// GET /api/admissions/:id
router.get('/:id', checkPermission('admissions', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await Admission.findOne(filter).lean();
    if (!item) return res.status(404).json({ success: false, message: 'Admission not found.' } as ApiResponse);
    res.json({ success: true, message: 'Admission retrieved successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Get admission error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the admission.' } as ApiResponse);
  }
});

// POST /api/admissions
router.post('/', checkPermission('admissions', 'create'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) {
      return res.status(400).json({ success: false, message: 'Branch is required to create an admission.' } as ApiResponse);
    }

    // Auto application number if not supplied
    let applicationNo = (req.body.applicationNo || '').trim();
    if (!applicationNo) {
      const year = new Date().getFullYear();
      const prefix = `ADM-${year}-`;
      // Continue from the highest number used, since counting repeats numbers after a deletion
      const used = await Admission.find({ branchId: orgBranch.branchId, applicationNo: { $regex: `^${prefix}\\d+$` } })
        .select('applicationNo').lean();
      const highest = Math.max(0, ...used.map((a: any) => Number(a.applicationNo.slice(prefix.length))));
      applicationNo = `${prefix}${String(highest + 1).padStart(4, '0')}`;
    }

    const item = await Admission.create({
      ...req.body,
      applicationNo,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    res.status(201).json({ success: true, message: 'Admission created successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Create admission error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the admission.' } as ApiResponse);
  }
});

// PUT /api/admissions/:id
router.put('/:id', checkPermission('admissions', 'update'), validate(updateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await Admission.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Admission not found.' } as ApiResponse);
    res.json({ success: true, message: 'Admission updated successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Update admission error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the admission.' } as ApiResponse);
  }
});

// POST /api/admissions/:id/convert  → mark admitted + link to an existing student
router.post('/:id/convert', checkPermission('admissions', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await Admission.findOne(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Admission not found.' } as ApiResponse);

    const studentId = (req.body.studentId || '').trim();
    if (studentId) {
      const studentFilter: any = { _id: studentId };
      Object.assign(studentFilter, getOrgBranchFilter(req));
      const student = await Student.findOne(studentFilter).select('_id');
      if (!student) return res.status(404).json({ success: false, message: 'Linked student not found.' } as ApiResponse);
      item.convertedStudentId = student._id as any;
    }
    item.status = 'admitted';
    await item.save();
    res.json({ success: true, message: 'Admission marked as admitted', data: item } as ApiResponse);
  } catch (error) {
    console.error('Convert admission error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while converting the admission.' } as ApiResponse);
  }
});

// DELETE /api/admissions/:id
router.delete('/:id', checkPermission('admissions', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await Admission.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Admission not found.' } as ApiResponse);
    res.json({ success: true, message: 'Admission deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete admission error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the admission.' } as ApiResponse);
  }
});

export default router;
