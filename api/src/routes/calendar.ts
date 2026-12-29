import express from 'express';
import Joi from 'joi';
import { CalendarEvent } from '../models/CalendarEvent';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { toEndOfDay } from '../utils/dateRange';

const router = express.Router();
router.use(authenticate);

const TYPES = ['holiday', 'event', 'exam', 'meeting', 'activity', 'other'];
const AUDIENCES = ['all', 'staff', 'students', 'parents'];

const createSchema = Joi.object({
  title: Joi.string().min(2).max(160).required().trim(),
  description: Joi.string().optional().allow('').trim(),
  type: Joi.string().valid(...TYPES).default('event'),
  startDate: Joi.date().required(),
  endDate: Joi.date().optional().allow(null, ''),
  allDay: Joi.boolean().default(true),
  audience: Joi.string().valid(...AUDIENCES).default('all'),
  location: Joi.string().optional().allow('').trim(),
  color: Joi.string().optional().allow('').trim(),
  isHoliday: Joi.boolean().default(false),
  branchId: Joi.string().optional().allow('').trim()
});

const updateSchema = Joi.object({
  title: Joi.string().min(2).max(160).optional().trim(),
  description: Joi.string().optional().allow('').trim(),
  type: Joi.string().valid(...TYPES).optional(),
  startDate: Joi.date().optional(),
  endDate: Joi.date().optional().allow(null, ''),
  allDay: Joi.boolean().optional(),
  audience: Joi.string().valid(...AUDIENCES).optional(),
  location: Joi.string().optional().allow('').trim(),
  color: Joi.string().optional().allow('').trim(),
  isHoliday: Joi.boolean().optional(),
  branchId: Joi.string().optional().allow('').trim()
});

const querySchema = Joi.object({
  from: Joi.date().optional(),
  to: Joi.date().optional(),
  type: Joi.string().valid(...TYPES).optional(),
  audience: Joi.string().valid(...AUDIENCES).optional()
});

// GET /api/calendar
router.get('/', checkPermission('calendar', 'read'), validateQuery(querySchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { from, to, type, audience } = req.query as any;
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (type) filter.type = type;
    if (audience) filter.audience = audience;
    if (from || to) {
      filter.startDate = {};
      if (from) filter.startDate.$gte = new Date(from);
      if (to) filter.startDate.$lte = toEndOfDay(to);
    }
    const items = await CalendarEvent.find(filter).sort({ startDate: 1 }).lean();
    res.json({ success: true, message: 'Calendar events retrieved successfully', data: items } as ApiResponse);
  } catch (error) {
    console.error('Get calendar error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the calendar.' } as ApiResponse);
  }
});

// POST /api/calendar
router.post('/', checkPermission('calendar', 'create'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) {
      return res.status(400).json({ success: false, message: 'Branch is required to create a calendar event.' } as ApiResponse);
    }
    const item = await CalendarEvent.create({
      ...req.body,
      isHoliday: req.body.isHoliday || req.body.type === 'holiday',
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId,
      createdBy: req.user!.name
    });
    res.status(201).json({ success: true, message: 'Calendar event created successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Create calendar error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the event.' } as ApiResponse);
  }
});

// PUT /api/calendar/:id
router.put('/:id', checkPermission('calendar', 'update'), validate(updateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await CalendarEvent.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Event not found.' } as ApiResponse);
    res.json({ success: true, message: 'Calendar event updated successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Update calendar error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the event.' } as ApiResponse);
  }
});

// DELETE /api/calendar/:id
router.delete('/:id', checkPermission('calendar', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await CalendarEvent.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Event not found.' } as ApiResponse);
    res.json({ success: true, message: 'Calendar event deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete calendar error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the event.' } as ApiResponse);
  }
});

export default router;
