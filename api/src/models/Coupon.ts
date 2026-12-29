import mongoose, { Schema, Document } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;          // % (1-100) or fixed amount in major units
  maxDiscountAmount?: number;     // cap for percentage coupons
  minOrderAmount?: number;        // minimum fee subtotal to qualify
  appliesTo: 'all' | 'fee_types' | 'classes';
  feeTypes: string[];             // when appliesTo = fee_types
  classIds: mongoose.Types.ObjectId[]; // when appliesTo = classes
  validFrom?: Date;
  validUntil?: Date;
  usageLimit?: number;            // total redemptions allowed (undefined = unlimited)
  usedCount: number;
  perStudentLimit?: number;       // redemptions allowed per student
  status: 'active' | 'inactive';
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;  // optional: branch-specific coupon
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>({
  code: {
    type: String,
    required: [true, 'Coupon code is required'],
    trim: true,
    uppercase: true,
    minlength: 3,
    maxlength: 24
  },
  description: { type: String, trim: true, maxlength: 300 },
  discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
  discountValue: { type: Number, required: true, min: 0.001 },
  maxDiscountAmount: { type: Number, min: 0 },
  minOrderAmount: { type: Number, min: 0 },
  appliesTo: { type: String, enum: ['all', 'fee_types', 'classes'], default: 'all' },
  feeTypes: { type: [String], default: [] },
  classIds: { type: [Schema.Types.ObjectId] as any, ref: 'Class', default: [] },
  validFrom: { type: Date },
  validUntil: { type: Date },
  usageLimit: { type: Number, min: 1 },
  usedCount: { type: Number, default: 0, min: 0 },
  perStudentLimit: { type: Number, min: 1 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch' },
  createdBy: { type: Schema.Types.ObjectId as any, ref: 'User', required: true }
}, {
  timestamps: true
});

// A code must be unique within an organization
CouponSchema.index({ organizationId: 1, code: 1 }, { unique: true });
CouponSchema.index({ organizationId: 1, status: 1 });

export interface CouponEvaluationInput {
  subtotal: number;
  feeItems: Array<{ feeType: string; amount: number }>;
  classId?: string;
  studentUsageCount?: number;
}

export interface CouponEvaluationResult {
  valid: boolean;
  reason?: string;
  discount: number;
}

/** Pure evaluation of a coupon against an order — shared by admin preview + checkout. */
export function evaluateCoupon(coupon: ICoupon, input: CouponEvaluationInput): CouponEvaluationResult {
  const now = new Date();
  if (coupon.status !== 'active') return { valid: false, reason: 'This coupon is inactive.', discount: 0 };
  if (coupon.validFrom && now < coupon.validFrom) return { valid: false, reason: 'This coupon is not active yet.', discount: 0 };
  if (coupon.validUntil && now > coupon.validUntil) return { valid: false, reason: 'This coupon has expired.', discount: 0 };
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, reason: 'This coupon has reached its usage limit.', discount: 0 };
  }
  if (coupon.perStudentLimit && (input.studentUsageCount || 0) >= coupon.perStudentLimit) {
    return { valid: false, reason: 'You have already used this coupon the maximum number of times.', discount: 0 };
  }
  if (coupon.minOrderAmount && input.subtotal < coupon.minOrderAmount) {
    return { valid: false, reason: `Minimum order amount for this coupon is ${coupon.minOrderAmount}.`, discount: 0 };
  }
  // A fee-type coupon only discounts the fees it was made for, not the whole order
  let eligibleAmount = input.subtotal;
  if (coupon.appliesTo === 'fee_types' && coupon.feeTypes.length > 0) {
    const eligibleItems = input.feeItems.filter((item) => coupon.feeTypes.includes(item.feeType));
    eligibleAmount = eligibleItems.reduce((sum, item) => sum + item.amount, 0);
    if (eligibleItems.length === 0) return { valid: false, reason: 'This coupon does not apply to the selected fees.', discount: 0 };
  }
  if (coupon.appliesTo === 'classes' && coupon.classIds.length > 0) {
    const matches = input.classId && coupon.classIds.some((id) => id.toString() === input.classId);
    if (!matches) return { valid: false, reason: 'This coupon does not apply to your class.', discount: 0 };
  }

  let discount = coupon.discountType === 'percentage'
    ? (eligibleAmount * coupon.discountValue) / 100
    : coupon.discountValue;
  if (coupon.discountType === 'percentage' && coupon.maxDiscountAmount) {
    discount = Math.min(discount, coupon.maxDiscountAmount);
  }
  discount = Math.min(discount, eligibleAmount);
  discount = Number(discount.toFixed(3));

  return { valid: true, discount };
}

export const Coupon = mongoose.model<ICoupon>('Coupon', CouponSchema);
