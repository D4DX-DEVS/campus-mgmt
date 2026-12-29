import mongoose, { Schema, Document } from 'mongoose';

export interface IPaymentOrderFeeItem {
  feeStructureId?: mongoose.Types.ObjectId;
  title: string;
  feeType: string;
  amount: number;
  frequency?: 'monthly' | 'yearly' | 'one_time';
}

export interface IPaymentOrder extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  source: 'portal' | 'public' | 'admin';
  gateway: 'razorpay' | 'stripe';
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  currency: string;
  subtotal: number;          // sum of fee items (major units)
  couponCode?: string;
  couponDiscount: number;
  totalAmount: number;       // subtotal - couponDiscount (major units)
  feeItems: IPaymentOrderFeeItem[];
  academicYear?: string;
  feeMonth?: string;
  payerName?: string;
  payerEmail?: string;
  payerPhone?: string;
  status: 'created' | 'paid' | 'failed' | 'expired';
  failureReason?: string;
  feePaymentId?: mongoose.Types.ObjectId;  // linked FeePayment after success
  recordingAt?: Date;        // set while a receipt is being created, so it is only created once
  createdAt: Date;
  updatedAt: Date;
}

const PaymentOrderFeeItemSchema = new Schema<IPaymentOrderFeeItem>({
  feeStructureId: { type: Schema.Types.ObjectId as any, ref: 'FeeStructure' },
  title: { type: String, required: true, trim: true },
  feeType: { type: String, required: true, trim: true },
  amount: { type: Number, required: true, min: 0 },
  frequency: { type: String, enum: ['monthly', 'yearly', 'one_time'] }
}, { _id: false });

const PaymentOrderSchema = new Schema<IPaymentOrder>({
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', required: true },
  studentId: { type: Schema.Types.ObjectId as any, ref: 'Student', required: true },
  studentName: { type: String, required: true, trim: true },
  source: { type: String, enum: ['portal', 'public', 'admin'], required: true },
  gateway: { type: String, enum: ['razorpay', 'stripe'], default: 'razorpay' },
  gatewayOrderId: { type: String, required: true, unique: true },
  gatewayPaymentId: { type: String, trim: true },
  gatewaySignature: { type: String, trim: true },
  currency: { type: String, required: true, default: 'INR', uppercase: true, trim: true },
  subtotal: { type: Number, required: true, min: 0 },
  couponCode: { type: String, trim: true, uppercase: true },
  couponDiscount: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  feeItems: {
    type: [PaymentOrderFeeItemSchema],
    required: true,
    validate: {
      validator: (items: unknown[]) => Array.isArray(items) && items.length > 0,
      message: 'At least one fee item is required'
    }
  },
  academicYear: { type: String, trim: true },
  feeMonth: { type: String, trim: true },
  payerName: { type: String, trim: true },
  payerEmail: { type: String, trim: true, lowercase: true },
  payerPhone: { type: String, trim: true },
  status: { type: String, enum: ['created', 'paid', 'failed', 'expired'], default: 'created' },
  failureReason: { type: String, trim: true },
  feePaymentId: { type: Schema.Types.ObjectId as any, ref: 'FeePayment' },
  recordingAt: { type: Date }
}, {
  timestamps: true
});

PaymentOrderSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
PaymentOrderSchema.index({ studentId: 1, status: 1 });
// gatewayOrderId index comes from unique: true

export const PaymentOrder = mongoose.model<IPaymentOrder>('PaymentOrder', PaymentOrderSchema);
