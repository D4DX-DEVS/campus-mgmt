import express from 'express';
import Joi from 'joi';
import { HostelRoom, HostelAllocation } from '../models/Hostel';
import { Student } from '../models/Student';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

// ─── Rooms ────────────────────────────────────────────────────────────────────

const roomCreateSchema = Joi.object({
  roomNumber: Joi.string().min(1).max(30).required().trim(),
  block: Joi.string().optional().allow('').trim(),
  floor: Joi.string().optional().allow('').trim(),
  type: Joi.string().valid('boys', 'girls', 'staff').default('boys'),
  capacity: Joi.number().integer().min(1).default(1),
  monthlyFee: Joi.number().min(0).default(0),
  status: Joi.string().valid('active', 'inactive').default('active'),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const roomUpdateSchema = Joi.object({
  roomNumber: Joi.string().min(1).max(30).optional().trim(),
  block: Joi.string().optional().allow('').trim(),
  floor: Joi.string().optional().allow('').trim(),
  type: Joi.string().valid('boys', 'girls', 'staff').optional(),
  capacity: Joi.number().integer().min(1).optional(),
  monthlyFee: Joi.number().min(0).optional(),
  status: Joi.string().valid('active', 'inactive').optional(),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

// GET /api/hostel/rooms
router.get('/rooms', checkPermission('hostel', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.type) filter.type = req.query.type;
    if (req.query.search) {
      filter.$or = [
        { roomNumber: { $regex: req.query.search, $options: 'i' } },
        { block: { $regex: req.query.search, $options: 'i' } }
      ];
    }
    const rooms = await HostelRoom.find(filter).sort({ roomNumber: 1 }).lean();
    res.json({ success: true, message: 'Rooms retrieved successfully', data: rooms } as ApiResponse);
  } catch (error) {
    console.error('Get rooms error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading rooms.' } as ApiResponse);
  }
});

// POST /api/hostel/rooms
router.post('/rooms', checkPermission('hostel', 'create'), validate(roomCreateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);
    const room = await HostelRoom.create({ ...req.body, organizationId: orgBranch.organizationId, branchId: orgBranch.branchId });
    res.status(201).json({ success: true, message: 'Room created successfully', data: room } as ApiResponse);
  } catch (error) {
    console.error('Create room error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the room.' } as ApiResponse);
  }
});

// PUT /api/hostel/rooms/:id
router.put('/rooms/:id', checkPermission('hostel', 'update'), validate(roomUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const room = await HostelRoom.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' } as ApiResponse);
    res.json({ success: true, message: 'Room updated successfully', data: room } as ApiResponse);
  } catch (error) {
    console.error('Update room error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the room.' } as ApiResponse);
  }
});

// DELETE /api/hostel/rooms/:id
router.delete('/rooms/:id', checkPermission('hostel', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const active = await HostelAllocation.countDocuments({ roomId: req.params.id, status: 'active' });
    if (active > 0) return res.status(400).json({ success: false, message: 'Cannot delete a room with active allocations.' } as ApiResponse);
    const room = await HostelRoom.findOneAndDelete(filter);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' } as ApiResponse);
    res.json({ success: true, message: 'Room deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the room.' } as ApiResponse);
  }
});

// ─── Allocations ────────────────────────────────────────────────────────────

const allocCreateSchema = Joi.object({
  studentId: Joi.string().required(),
  roomId: Joi.string().required(),
  allocatedDate: Joi.date().optional(),
  feeStatus: Joi.string().valid('pending', 'paid', 'partial').default('pending'),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const allocUpdateSchema = Joi.object({
  allocatedDate: Joi.date().optional(),
  vacatedDate: Joi.date().optional().allow(null, ''),
  status: Joi.string().valid('active', 'vacated').optional(),
  feeStatus: Joi.string().valid('pending', 'paid', 'partial').optional(),
  notes: Joi.string().optional().allow('').trim()
});

// GET /api/hostel/allocations
router.get('/allocations', checkPermission('hostel', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.status) filter.status = req.query.status;
    if (req.query.roomId) filter.roomId = req.query.roomId;
    if (req.query.search) filter.studentName = { $regex: req.query.search, $options: 'i' };
    const allocations = await HostelAllocation.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, message: 'Allocations retrieved successfully', data: allocations } as ApiResponse);
  } catch (error) {
    console.error('Get allocations error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading allocations.' } as ApiResponse);
  }
});

// POST /api/hostel/allocations
router.post('/allocations', checkPermission('hostel', 'create'), validate(allocCreateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);

    const studentFilter: any = { _id: req.body.studentId };
    Object.assign(studentFilter, getOrgBranchFilter(req));
    const student = await Student.findOne(studentFilter).select('name');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);

    const roomFilter: any = { _id: req.body.roomId };
    Object.assign(roomFilter, getOrgBranchFilter(req));
    const room = await HostelRoom.findOne(roomFilter);
    if (!room) return res.status(404).json({ success: false, message: 'Room not found.' } as ApiResponse);
    if (room.occupied >= room.capacity) return res.status(400).json({ success: false, message: 'Room is already at full capacity.' } as ApiResponse);

    const existing = await HostelAllocation.findOne({ studentId: req.body.studentId, status: 'active' });
    if (existing) return res.status(409).json({ success: false, message: 'Student already has an active hostel allocation.' } as ApiResponse);

    const allocation = await HostelAllocation.create({
      studentId: student._id,
      studentName: student.name,
      roomId: room._id,
      roomNumber: room.roomNumber,
      allocatedDate: req.body.allocatedDate || new Date(),
      feeStatus: req.body.feeStatus || 'pending',
      notes: req.body.notes,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    room.occupied = Math.min(room.capacity, room.occupied + 1);
    await room.save();

    res.status(201).json({ success: true, message: 'Allocation created successfully', data: allocation } as ApiResponse);
  } catch (error) {
    console.error('Create allocation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the allocation.' } as ApiResponse);
  }
});

// PUT /api/hostel/allocations/:id
router.put('/allocations/:id', checkPermission('hostel', 'update'), validate(allocUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const allocation = await HostelAllocation.findOne(filter);
    if (!allocation) return res.status(404).json({ success: false, message: 'Allocation not found.' } as ApiResponse);

    const wasActive = allocation.status === 'active';
    if (req.body.allocatedDate !== undefined) allocation.allocatedDate = req.body.allocatedDate;
    if (req.body.vacatedDate !== undefined) allocation.vacatedDate = req.body.vacatedDate || null;
    if (req.body.feeStatus !== undefined) allocation.feeStatus = req.body.feeStatus;
    if (req.body.notes !== undefined) allocation.notes = req.body.notes;
    if (req.body.status !== undefined) allocation.status = req.body.status;

    // Free up the room when vacating
    if (wasActive && allocation.status === 'vacated') {
      if (!allocation.vacatedDate) allocation.vacatedDate = new Date();
      const room = await HostelRoom.findById(allocation.roomId);
      if (room) { room.occupied = Math.max(0, room.occupied - 1); await room.save(); }
    }
    await allocation.save();
    res.json({ success: true, message: 'Allocation updated successfully', data: allocation } as ApiResponse);
  } catch (error) {
    console.error('Update allocation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the allocation.' } as ApiResponse);
  }
});

// DELETE /api/hostel/allocations/:id
router.delete('/allocations/:id', checkPermission('hostel', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const allocation = await HostelAllocation.findOneAndDelete(filter);
    if (!allocation) return res.status(404).json({ success: false, message: 'Allocation not found.' } as ApiResponse);
    if (allocation.status === 'active') {
      const room = await HostelRoom.findById(allocation.roomId);
      if (room) { room.occupied = Math.max(0, room.occupied - 1); await room.save(); }
    }
    res.json({ success: true, message: 'Allocation deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete allocation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the allocation.' } as ApiResponse);
  }
});

export default router;
