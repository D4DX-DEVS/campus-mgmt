import express from 'express';
import Joi from 'joi';
import { HealthRecord, HealthIncident } from '../models/Health';
import { Student } from '../models/Student';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

// ─── Health records (one per student) ───────────────────────────────────────

const recordSchema = Joi.object({
  studentId: Joi.string().required(),
  bloodGroup: Joi.string().optional().allow('').trim(),
  height: Joi.number().min(0).optional().allow(null),
  weight: Joi.number().min(0).optional().allow(null),
  allergies: Joi.string().optional().allow('').trim(),
  medicalConditions: Joi.string().optional().allow('').trim(),
  medications: Joi.string().optional().allow('').trim(),
  emergencyContact: Joi.string().optional().allow('').trim(),
  emergencyPhone: Joi.string().optional().allow('').trim(),
  doctorName: Joi.string().optional().allow('').trim(),
  doctorPhone: Joi.string().optional().allow('').trim(),
  lastCheckupDate: Joi.date().optional().allow(null, ''),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

// GET /api/health/records
router.get('/records', checkPermission('health', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.search) filter.studentName = { $regex: escapeRegex(req.query.search), $options: 'i' };
    const records = await HealthRecord.find(filter).sort({ studentName: 1 }).lean();
    res.json({ success: true, message: 'Health records retrieved successfully', data: records } as ApiResponse);
  } catch (error) {
    console.error('Get health records error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading health records.' } as ApiResponse);
  }
});

// POST /api/health/records  (upsert by student)
router.post('/records', checkPermission('health', 'create'), validate(recordSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);

    const studentFilter: any = { _id: req.body.studentId };
    Object.assign(studentFilter, getOrgBranchFilter(req));
    const student = await Student.findOne(studentFilter).select('name class');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);

    const payload = {
      ...req.body,
      studentName: student.name,
      className: (student as any).class,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    };
    const record = await HealthRecord.findOneAndUpdate(
      { studentId: req.body.studentId },
      { $set: payload },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ success: true, message: 'Health record saved successfully', data: record } as ApiResponse);
  } catch (error) {
    console.error('Save health record error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while saving the health record.' } as ApiResponse);
  }
});

// PUT /api/health/records/:id
router.put('/records/:id', checkPermission('health', 'update'), validate(recordSchema.fork(['studentId'], (s) => s.optional())), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const record = await HealthRecord.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!record) return res.status(404).json({ success: false, message: 'Health record not found.' } as ApiResponse);
    res.json({ success: true, message: 'Health record updated successfully', data: record } as ApiResponse);
  } catch (error) {
    console.error('Update health record error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the health record.' } as ApiResponse);
  }
});

// DELETE /api/health/records/:id
router.delete('/records/:id', checkPermission('health', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const record = await HealthRecord.findOneAndDelete(filter);
    if (!record) return res.status(404).json({ success: false, message: 'Health record not found.' } as ApiResponse);
    res.json({ success: true, message: 'Health record deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete health record error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the health record.' } as ApiResponse);
  }
});

// ─── Incidents / clinic log ─────────────────────────────────────────────────

const incidentSchema = Joi.object({
  studentId: Joi.string().required(),
  date: Joi.date().optional(),
  type: Joi.string().valid('illness', 'injury', 'checkup', 'vaccination', 'other').default('illness'),
  description: Joi.string().min(2).required().trim(),
  treatment: Joi.string().optional().allow('').trim(),
  actionTaken: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

// GET /api/health/incidents
router.get('/incidents', checkPermission('health', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.studentId) filter.studentId = req.query.studentId;
    if (req.query.type) filter.type = req.query.type;
    const items = await HealthIncident.find(filter).sort({ date: -1 }).lean();
    res.json({ success: true, message: 'Incidents retrieved successfully', data: items } as ApiResponse);
  } catch (error) {
    console.error('Get incidents error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading incidents.' } as ApiResponse);
  }
});

// POST /api/health/incidents
router.post('/incidents', checkPermission('health', 'create'), validate(incidentSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);
    const studentFilter: any = { _id: req.body.studentId };
    Object.assign(studentFilter, getOrgBranchFilter(req));
    const student = await Student.findOne(studentFilter).select('name');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);
    const item = await HealthIncident.create({
      ...req.body,
      studentName: student.name,
      recordedBy: req.user!.name,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    res.status(201).json({ success: true, message: 'Incident recorded successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Create incident error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while recording the incident.' } as ApiResponse);
  }
});

// DELETE /api/health/incidents/:id
router.delete('/incidents/:id', checkPermission('health', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await HealthIncident.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Incident not found.' } as ApiResponse);
    res.json({ success: true, message: 'Incident deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete incident error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the incident.' } as ApiResponse);
  }
});

export default router;
