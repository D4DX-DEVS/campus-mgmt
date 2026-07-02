import express from 'express';
import { authenticate, checkPermission } from '../middleware/auth';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { Coupon } from '../models/Coupon';
import { ActivityLog } from '../models/ActivityLog';
import { getOrgBranchFilter } from '../utils/orgFilter';

const router = express.Router();
router.use(authenticate);

const pickCouponFields = (body: any) => ({
  code: typeof body.code === 'string' ? body.code.trim().toUpperCase() : undefined,
  description: body.description?.trim(),
  discountType: body.discountType,
  discountValue: body.discountValue !== undefined ? Number(body.discountValue) : undefined,
  maxDiscountAmount: body.maxDiscountAmount !== undefined && body.maxDiscountAmount !== null && body.maxDiscountAmount !== ''
    ? Number(body.maxDiscountAmount) : undefined,
  minOrderAmount: body.minOrderAmount !== undefined && body.minOrderAmount !== null && body.minOrderAmount !== ''
    ? Number(body.minOrderAmount) : undefined,
  appliesTo: body.appliesTo,
  feeTypes: Array.isArray(body.feeTypes) ? body.feeTypes : undefined,
  classIds: Array.isArray(body.classIds) ? body.classIds : undefined,
  validFrom: body.validFrom ? new Date(body.validFrom) : undefined,
  validUntil: body.validUntil ? new Date(body.validUntil) : undefined,
  usageLimit: body.usageLimit !== undefined && body.usageLimit !== null && body.usageLimit !== ''
    ? Number(body.usageLimit) : undefined,
  perStudentLimit: body.perStudentLimit !== undefined && body.perStudentLimit !== null && body.perStudentLimit !== ''
    ? Number(body.perStudentLimit) : undefined,
  status: body.status,
});

// ─── GET /api/coupons ───
router.get('/', checkPermission('fees', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = getOrgBranchFilter(req);
    if (req.query.status) filter.status = req.query.status;
    const coupons = await Coupon.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: coupons });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── POST /api/coupons ───
router.post('/', checkPermission('fees', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const fields = pickCouponFields(req.body);
    if (!fields.code || fields.code.length < 3) {
      return res.status(400).json({ success: false, message: 'Coupon code must be at least 3 characters.' });
    }
    if (!['percentage', 'fixed'].includes(fields.discountType)) {
      return res.status(400).json({ success: false, message: 'Discount type must be percentage or fixed.' });
    }
    if (!fields.discountValue || fields.discountValue <= 0) {
      return res.status(400).json({ success: false, message: 'Discount value must be greater than zero.' });
    }
    if (fields.discountType === 'percentage' && fields.discountValue > 100) {
      return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 100.' });
    }

    const existing = await Coupon.findOne({
      organizationId: req.user!.organizationId,
      code: fields.code,
    }).lean();
    if (existing) {
      return res.status(409).json({ success: false, message: 'A coupon with this code already exists.' });
    }

    const coupon = await Coupon.create({
      ...fields,
      organizationId: req.user!.organizationId,
      branchId: req.user!.branchId || undefined,
      createdBy: req.user!._id,
    });

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CREATE',
      module: 'Fees',
      details: `Created coupon ${coupon.code} (${coupon.discountType === 'percentage' ? `${coupon.discountValue}%` : coupon.discountValue})`,
      ipAddress: req.ip,
      branchId: req.user!.branchId,
    }).catch(() => undefined);

    const response: ApiResponse = { success: true, message: 'Coupon created successfully', data: coupon };
    res.status(201).json(response);
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── PUT /api/coupons/:id ───
router.put('/:id', checkPermission('fees', 'update'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id, organizationId: req.user!.organizationId };
    const fields = pickCouponFields(req.body);
    if (fields.discountType === 'percentage' && fields.discountValue && fields.discountValue > 100) {
      return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 100.' });
    }

    // Strip undefined so partial updates don't blank fields
    const update: any = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) update[key] = value;
    }

    if (update.code) {
      const duplicate = await Coupon.findOne({
        organizationId: req.user!.organizationId,
        code: update.code,
        _id: { $ne: req.params.id },
      }).lean();
      if (duplicate) {
        return res.status(409).json({ success: false, message: 'A coupon with this code already exists.' });
      }
    }

    const coupon = await Coupon.findOneAndUpdate(filter, update, { new: true, runValidators: true });
    if (!coupon) return res.status(404).json({ success: false, message: 'Coupon was not found.' });

    res.json({ success: true, message: 'Coupon updated successfully', data: coupon });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── DELETE /api/coupons/:id ───
router.delete('/:id', checkPermission('fees', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const coupon = await Coupon.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
    });
    if (!coupon) return res.status(404).json({ success: false, message: 'Coupon was not found.' });

    await ActivityLog.create({
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'DELETE',
      module: 'Fees',
      details: `Deleted coupon ${coupon.code}`,
      ipAddress: req.ip,
      branchId: req.user!.branchId,
    }).catch(() => undefined);

    res.json({ success: true, message: 'Coupon deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
