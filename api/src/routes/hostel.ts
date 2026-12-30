import express from 'express';
import Joi from 'joi';
import { HostelRoom, HostelBed, HostelAllocation } from '../models/Hostel';
import { Student } from '../models/Student';
import { FeePayment } from '../models/FeePayment';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { createFeePaymentRecord } from './fees';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

/** Create/trim beds so the room has exactly `capacity` beds. Never removes occupied/maintenance beds. */
const syncBedsToCapacity = async (room: any) => {
  const beds = await HostelBed.find({ roomId: room._id }).sort({ bedNumber: 1 });
  if (beds.length < room.capacity) {
    const existing = new Set(beds.map((b) => b.bedNumber));
    const toCreate: any[] = [];
    let n = 1;
    while (beds.length + toCreate.length < room.capacity) {
      const candidate = String(n);
      if (!existing.has(candidate)) {
        toCreate.push({
          roomId: room._id,
          bedNumber: candidate,
          status: 'available',
          organizationId: room.organizationId,
          branchId: room.branchId
        });
        existing.add(candidate);
      }
      n += 1;
    }
    if (toCreate.length) await HostelBed.insertMany(toCreate);
  } else if (beds.length > room.capacity) {
    // Remove surplus available beds only (highest bed numbers first)
    const removable = beds.filter((b) => b.status === 'available').reverse();
    const surplus = beds.length - room.capacity;
    const ids = removable.slice(0, surplus).map((b) => b._id);
    if (ids.length) await HostelBed.deleteMany({ _id: { $in: ids } });
  }
};

/** Recompute room.occupied from active allocations (source of truth). */
const syncRoomOccupancy = async (roomId: any) => {
  const occupied = await HostelAllocation.countDocuments({ roomId, status: 'active' });
  await HostelRoom.findByIdAndUpdate(roomId, { $set: { occupied } });
};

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
        { roomNumber: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { block: { $regex: escapeRegex(req.query.search), $options: 'i' } }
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
    await syncBedsToCapacity(room);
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
    await syncBedsToCapacity(room);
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
    await HostelBed.deleteMany({ roomId: room._id });
    res.json({ success: true, message: 'Room deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the room.' } as ApiResponse);
  }
});

// ─── Beds ──────────────────────────────────────────────────────────────────────

const bedUpdateSchema = Joi.object({
  bedNumber: Joi.string().min(1).max(20).optional().trim(),
  status: Joi.string().valid('available', 'maintenance').optional(),
  notes: Joi.string().optional().allow('').trim()
});

// GET /api/hostel/beds?roomId=
router.get('/beds', checkPermission('hostel', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.roomId) filter.roomId = req.query.roomId;
    if (req.query.status) filter.status = req.query.status;
    const beds = await HostelBed.find(filter).sort({ bedNumber: 1 }).lean();
    res.json({ success: true, message: 'Beds retrieved successfully', data: beds } as ApiResponse);
  } catch (error) {
    console.error('Get beds error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading beds.' } as ApiResponse);
  }
});

// PUT /api/hostel/beds/:id — rename or toggle maintenance
router.put('/beds/:id', checkPermission('hostel', 'update'), validate(bedUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const bed = await HostelBed.findOne(filter);
    if (!bed) return res.status(404).json({ success: false, message: 'Bed not found.' } as ApiResponse);
    if (req.body.status && bed.status === 'occupied') {
      return res.status(400).json({ success: false, message: 'Cannot change status of an occupied bed. Vacate the student first.' } as ApiResponse);
    }
    if (req.body.bedNumber !== undefined) bed.bedNumber = req.body.bedNumber;
    if (req.body.status !== undefined) bed.status = req.body.status;
    if (req.body.notes !== undefined) bed.notes = req.body.notes;
    await bed.save();
    res.json({ success: true, message: 'Bed updated successfully', data: bed } as ApiResponse);
  } catch (error: any) {
    if (error?.code === 11000) return res.status(409).json({ success: false, message: 'A bed with that number already exists in this room.' } as ApiResponse);
    console.error('Update bed error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the bed.' } as ApiResponse);
  }
});

// ─── Consolidated overview ──────────────────────────────────────────────────────

// GET /api/hostel/overview — rooms + bed map + occupancy summary
router.get('/overview', checkPermission('hostel', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    const roomFilter = { ...filter };
    if (req.query.type) roomFilter.type = req.query.type;

    const [rooms, activeAllocs] = await Promise.all([
      HostelRoom.find(roomFilter).sort({ block: 1, roomNumber: 1 }).lean(),
      HostelAllocation.find({ ...filter, status: 'active' }).lean()
    ]);

    // Backfill beds for rooms created before bed-level tracking existed
    const roomIdsWithBeds = new Set((await HostelBed.distinct('roomId', { roomId: { $in: rooms.map((r: any) => r._id) } })).map(String));
    for (const room of rooms) {
      if (!roomIdsWithBeds.has(String(room._id))) await syncBedsToCapacity(room);
    }
    const beds = await HostelBed.find(filter).sort({ bedNumber: 1 }).lean();

    const allocByBed = new Map<string, any>();
    const allocByRoom = new Map<string, any[]>();
    for (const a of activeAllocs) {
      if (a.bedId) allocByBed.set(String(a.bedId), a);
      const key = String(a.roomId);
      if (!allocByRoom.has(key)) allocByRoom.set(key, []);
      allocByRoom.get(key)!.push(a);
    }

    const bedsByRoom = new Map<string, any[]>();
    for (const b of beds) {
      const key = String(b.roomId);
      if (!bedsByRoom.has(key)) bedsByRoom.set(key, []);
      bedsByRoom.get(key)!.push(b);
    }

    let totalBeds = 0; let occupiedBeds = 0; let maintenanceBeds = 0;
    const roomViews = rooms.map((room: any) => {
      const roomBeds = bedsByRoom.get(String(room._id)) || [];
      const roomAllocs = allocByRoom.get(String(room._id)) || [];
      const unassigned = roomAllocs.filter((a) => !a.bedId);
      let unassignedIdx = 0;
      const bedViews = roomBeds.map((b: any) => {
        let alloc = allocByBed.get(String(b._id)) || null;
        // Legacy room-level allocations (no bedId): show them on free beds
        if (!alloc && b.status === 'available' && unassignedIdx < unassigned.length) {
          alloc = unassigned[unassignedIdx++];
        }
        const status = b.status === 'maintenance' ? 'maintenance' : alloc ? 'occupied' : 'available';
        totalBeds += 1;
        if (status === 'occupied') occupiedBeds += 1;
        if (status === 'maintenance') maintenanceBeds += 1;
        return {
          _id: b._id,
          bedNumber: b.bedNumber,
          status,
          notes: b.notes,
          studentId: alloc?.studentId || null,
          studentName: alloc?.studentName || null,
          allocationId: alloc?._id || null,
          feeStatus: alloc?.feeStatus || null
        };
      });
      const occupied = bedViews.filter((b) => b.status === 'occupied').length;
      const available = bedViews.filter((b) => b.status === 'available').length;
      return {
        _id: room._id,
        roomNumber: room.roomNumber,
        block: room.block,
        floor: room.floor,
        type: room.type,
        capacity: room.capacity,
        monthlyFee: room.monthlyFee,
        status: room.status,
        occupied,
        available,
        beds: bedViews
      };
    });

    const feePending = activeAllocs.filter((a) => a.feeStatus !== 'paid').length;
    res.json({
      success: true,
      message: 'Hostel overview retrieved successfully',
      data: {
        summary: {
          totalRooms: rooms.length,
          totalBeds,
          occupiedBeds,
          availableBeds: totalBeds - occupiedBeds - maintenanceBeds,
          maintenanceBeds,
          occupancyRate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
          activeAllocations: activeAllocs.length,
          feePending
        },
        rooms: roomViews
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Hostel overview error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the hostel overview.' } as ApiResponse);
  }
});

// ─── Allocations ────────────────────────────────────────────────────────────

const allocCreateSchema = Joi.object({
  studentId: Joi.string().required(),
  roomId: Joi.string().required(),
  bedId: Joi.string().optional().allow('', null),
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
    if (req.query.search) filter.studentName = { $regex: escapeRegex(req.query.search), $options: 'i' };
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

    // Resolve the bed — use the requested one or auto-pick the first free bed
    let bed: any = null;
    if (req.body.bedId) {
      bed = await HostelBed.findOne({ _id: req.body.bedId, roomId: room._id });
      if (!bed) return res.status(404).json({ success: false, message: 'Bed not found in this room.' } as ApiResponse);
      if (bed.status !== 'available') return res.status(400).json({ success: false, message: `Bed ${bed.bedNumber} is not available.` } as ApiResponse);
    } else {
      bed = await HostelBed.findOne({ roomId: room._id, status: 'available' }).sort({ bedNumber: 1 });
    }

    const allocation = await HostelAllocation.create({
      studentId: student._id,
      studentName: student.name,
      roomId: room._id,
      roomNumber: room.roomNumber,
      bedId: bed?._id || null,
      bedNumber: bed?.bedNumber || undefined,
      allocatedDate: req.body.allocatedDate || new Date(),
      feeStatus: req.body.feeStatus || 'pending',
      notes: req.body.notes,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
    if (bed) { bed.status = 'occupied'; await bed.save(); }
    await syncRoomOccupancy(room._id);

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
    if (!wasActive && req.body.status === 'active') {
      return res.status(400).json({ success: false, message: 'This allocation has ended. Create a new allocation to give the student a bed again.' } as ApiResponse);
    }
    if (req.body.allocatedDate !== undefined) allocation.allocatedDate = req.body.allocatedDate;
    if (req.body.vacatedDate !== undefined) allocation.vacatedDate = req.body.vacatedDate || null;
    if (req.body.feeStatus !== undefined) allocation.feeStatus = req.body.feeStatus;
    if (req.body.notes !== undefined) allocation.notes = req.body.notes;
    if (req.body.status !== undefined) allocation.status = req.body.status;

    // Free up the bed when vacating
    if (wasActive && allocation.status === 'vacated') {
      if (!allocation.vacatedDate) allocation.vacatedDate = new Date();
      if (allocation.bedId) await HostelBed.findByIdAndUpdate(allocation.bedId, { $set: { status: 'available' } });
    }
    await allocation.save();
    if (wasActive && allocation.status === 'vacated') await syncRoomOccupancy(allocation.roomId);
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
      if (allocation.bedId) await HostelBed.findByIdAndUpdate(allocation.bedId, { $set: { status: 'available' } });
      await syncRoomOccupancy(allocation.roomId);
    }
    res.json({ success: true, message: 'Allocation deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete allocation error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the allocation.' } as ApiResponse);
  }
});

// ─── Hostel fees ────────────────────────────────────────────────────────────────────────

const HOSTEL_FEE_TYPE = 'hostel';

// GET /api/hostel/fees?feeMonth=YYYY-MM — collection status for active hostelers
router.get('/fees', checkPermission('hostel', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const feeMonth = String(req.query.feeMonth || '').trim();
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    const allocations = await HostelAllocation.find({ ...filter, status: 'active' }).lean();
    const roomIds = [...new Set(allocations.map((a) => String(a.roomId)))];
    const rooms = await HostelRoom.find({ _id: { $in: roomIds } }).select('roomNumber monthlyFee').lean();
    const roomMap = new Map(rooms.map((r: any) => [String(r._id), r]));

    const paymentFilter: any = {
      studentId: { $in: allocations.map((a) => a.studentId) },
      status: { $ne: 'cancelled' },
      'feeItems.feeType': HOSTEL_FEE_TYPE
    };
    if (feeMonth) paymentFilter.feeMonth = feeMonth;
    Object.assign(paymentFilter, getOrgBranchFilter(req));
    const payments = await FeePayment.find(paymentFilter).select('studentId receiptNo totalAmount paymentDate feeItems feeMonth').lean();
    const paidByStudent = new Map<string, any[]>();
    for (const p of payments) {
      const key = String(p.studentId);
      if (!paidByStudent.has(key)) paidByStudent.set(key, []);
      paidByStudent.get(key)!.push(p);
    }

    const rows = allocations.map((a: any) => {
      const room = roomMap.get(String(a.roomId));
      const studentPayments = paidByStudent.get(String(a.studentId)) || [];
      const hostelPaid = studentPayments.reduce((sum, p) => sum + p.feeItems
        .filter((i: any) => i.feeType === HOSTEL_FEE_TYPE)
        .reduce((s: number, i: any) => s + (i.amount || 0), 0), 0);
      return {
        allocationId: a._id,
        studentId: a.studentId,
        studentName: a.studentName,
        roomNumber: a.roomNumber,
        bedNumber: a.bedNumber || null,
        monthlyFee: room?.monthlyFee || 0,
        paidAmount: hostelPaid,
        paid: feeMonth ? hostelPaid >= (room?.monthlyFee || 0) && hostelPaid > 0 : undefined,
        receipts: studentPayments.map((p) => ({ receiptNo: p.receiptNo, amount: p.totalAmount, paymentDate: p.paymentDate, feeMonth: p.feeMonth }))
      };
    });

    res.json({ success: true, message: 'Hostel fee status retrieved successfully', data: rows } as ApiResponse);
  } catch (error) {
    console.error('Hostel fees error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading hostel fees.' } as ApiResponse);
  }
});

const feeCollectSchema = Joi.object({
  allocationId: Joi.string().required(),
  amount: Joi.number().min(0.001).required(),
  feeMonth: Joi.string().pattern(/^\d{4}-\d{2}$/).required(),
  paymentMethod: Joi.string().valid('cash', 'bank', 'online').default('cash'),
  paymentDate: Joi.date().optional(),
  remarks: Joi.string().optional().allow('').trim()
});

// POST /api/hostel/fees/collect — records a real FeePayment (receipt, notifications, activity log)
router.post('/fees/collect', checkPermission('fees', 'create'), validate(feeCollectSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { allocationId, amount, feeMonth, paymentMethod = 'cash', paymentDate, remarks } = req.body;
    const filter: any = { _id: allocationId };
    Object.assign(filter, getOrgBranchFilter(req));
    const allocation = await HostelAllocation.findOne(filter);
    if (!allocation) return res.status(404).json({ success: false, message: 'Allocation not found.' } as ApiResponse);

    const student = await Student.findById(allocation.studentId);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' } as ApiResponse);

    const room = await HostelRoom.findById(allocation.roomId).lean();
    const monthlyFee = (room as any)?.monthlyFee || 0;

    // A month can be paid in parts, but not beyond the monthly fee
    const dupFilter: any = {
      studentId: student._id,
      status: { $ne: 'cancelled' },
      feeMonth,
      'feeItems.feeType': HOSTEL_FEE_TYPE
    };
    Object.assign(dupFilter, getOrgBranchFilter(req));
    const existing = await FeePayment.find(dupFilter).lean();
    const alreadyPaid = existing.reduce((sum: number, p: any) => sum + (p.feeItems || [])
      .filter((item: any) => item.feeType === HOSTEL_FEE_TYPE)
      .reduce((s: number, item: any) => s + (item.amount || 0), 0), 0);
    if (existing.length > 0 && alreadyPaid >= monthlyFee) {
      return res.status(409).json({ success: false, message: `Hostel fee for ${feeMonth} already collected (receipt ${existing.map((p: any) => p.receiptNo).join(', ')}).` } as ApiResponse);
    }
    const balance = Number((monthlyFee - alreadyPaid).toFixed(3));
    if (existing.length > 0 && Number(amount) > balance) {
      return res.status(400).json({ success: false, message: `Only ${balance} is left to pay for ${feeMonth}.` } as ApiResponse);
    }

    const feePayment = await createFeePaymentRecord({
      req,
      student,
      feeItems: [{
        title: `Hostel Fee — Room ${allocation.roomNumber}${allocation.bedNumber ? ` / Bed ${allocation.bedNumber}` : ''} (${feeMonth})`,
        feeType: HOSTEL_FEE_TYPE,
        amount: Number(amount)
      }],
      paymentMethod,
      remarks: remarks || `Hostel fee for ${feeMonth}`,
      feeMonth,
      paymentDate
    });

    // Keep the allocation's quick fee flag in sync for the current period
    allocation.feeStatus = monthlyFee > 0 && alreadyPaid + Number(amount) < monthlyFee ? 'partial' : 'paid';
    await allocation.save();

    res.status(201).json({ success: true, message: `Hostel fee collected — receipt ${feePayment.receiptNo}`, data: feePayment } as ApiResponse);
  } catch (error) {
    console.error('Hostel fee collect error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while collecting the hostel fee.' } as ApiResponse);
  }
});

// ─── Student hostel details ────────────────────────────────────────────────────────────

// GET /api/hostel/students/:studentId — hostel info for the student profile
router.get('/students/:studentId', checkPermission('students', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { studentId: req.params.studentId };
    Object.assign(filter, getOrgBranchFilter(req));
    const allocation = await HostelAllocation.findOne({ ...filter, status: 'active' }).lean();
    if (!allocation) {
      return res.json({ success: true, message: 'No active hostel allocation', data: { isHosteler: false } } as ApiResponse);
    }
    const room = await HostelRoom.findById(allocation.roomId).lean();
    const payFilter: any = {
      studentId: allocation.studentId,
      status: { $ne: 'cancelled' },
      'feeItems.feeType': HOSTEL_FEE_TYPE
    };
    Object.assign(payFilter, getOrgBranchFilter(req));
    const payments = await FeePayment.find(payFilter)
      .select('receiptNo totalAmount paymentDate feeMonth paymentMethod')
      .sort({ paymentDate: -1 })
      .limit(12)
      .lean();

    res.json({
      success: true,
      message: 'Student hostel details retrieved successfully',
      data: {
        isHosteler: true,
        allocation: {
          _id: allocation._id,
          roomNumber: allocation.roomNumber,
          bedNumber: allocation.bedNumber || null,
          block: (room as any)?.block || null,
          floor: (room as any)?.floor || null,
          type: (room as any)?.type || null,
          monthlyFee: (room as any)?.monthlyFee || 0,
          allocatedDate: allocation.allocatedDate,
          feeStatus: allocation.feeStatus
        },
        payments
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Student hostel details error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading hostel details.' } as ApiResponse);
  }
});

export default router;
