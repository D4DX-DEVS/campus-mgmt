import mongoose, { Schema } from 'mongoose';
import { IFeePayment } from '../types';

// Sub-schema for individual fee items
const FeeItemSchema = new Schema({
  feeStructureId: {
    type: Schema.Types.ObjectId as any,
    ref: 'FeeStructure'
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  feeType: {
    type: String,
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  transportDistanceGroup: {
    type: String,
    enum: ['group1', 'group2', 'group3', 'group4']
  }
}, { _id: false });

const FeePaymentChangeSnapshotSchema = new Schema({
  studentId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Student'
  },
  studentName: {
    type: String,
    trim: true
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank', 'online'],
    required: true
  },
  paymentDate: {
    type: Date,
    required: true
  },
  remarks: {
    type: String,
    trim: true
  },
  academicYear: {
    type: String,
    trim: true
  },
  feeMonth: {
    type: String,
    trim: true
  },
  discountAmount: {
    type: Number,
    min: 0
  },
  discountNote: {
    type: String,
    trim: true
  },
  feeItems: {
    type: [FeeItemSchema],
    default: undefined
  },
  totalAmount: {
    type: Number,
    min: 0
  },
  feeMonths: {
    type: [String],
    default: undefined
  }
}, { _id: false });

const FeePaymentEditHistorySchema = new Schema({
  editedAt: {
    type: Date,
    default: Date.now
  },
  editedBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
    required: true
  },
  editedByName: {
    type: String,
    required: true,
    trim: true
  },
  reason: {
    type: String,
    required: true,
    trim: true
  },
  previousValues: {
    type: FeePaymentChangeSnapshotSchema,
    required: true
  },
  newValues: {
    type: FeePaymentChangeSnapshotSchema,
    required: true
  }
}, { _id: false });

const FeePaymentCancellationSchema = new Schema({
  cancelledAt: {
    type: Date,
    required: true
  },
  cancelledBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
    required: true
  },
  cancelledByName: {
    type: String,
    required: true,
    trim: true
  },
  reason: {
    type: String,
    required: true,
    trim: true
  }
}, { _id: false });

const FeePaymentSchema = new Schema<IFeePayment>({
  receiptNo: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  studentId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Student',
    required: true
  },
  studentName: {
    type: String,
    required: true,
    trim: true
  },
  classId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Class',
    required: true
  },
  className: {
    type: String,
    required: true,
    trim: true
  },
  // Multiple fee items in one payment
  feeItems: {
    type: [FeeItemSchema],
    required: true,
    validate: {
      validator: function(items: any[]) {
        return items && items.length > 0;
      },
      message: 'At least one fee item is required'
    }
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  discountAmount: {
    type: Number,
    default: 0,
    min: 0
  },
  discountNote: {
    type: String,
    trim: true
  },
  paymentDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank', 'online'],
    required: true
  },
  transactionId: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['paid', 'partial', 'pending', 'cancelled'],
    default: 'paid'
  },
  remarks: {
    type: String,
    trim: true
  },
  branchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch',
    required: true
  },
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    required: true
  },
  createdBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
    required: true
  },
  invoiceId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Invoice',
    default: undefined
  },
  academicYear: {
    type: String,
    trim: true
  },
  feeMonth: {
    type: String,
    trim: true
  },
  feeMonths: {
    type: [String],
    default: undefined
  },
  editHistory: {
    type: [FeePaymentEditHistorySchema],
    default: []
  },
  cancellation: {
    type: FeePaymentCancellationSchema
  }
}, {
  timestamps: true
});

// Indexes
FeePaymentSchema.index({ studentId: 1 });
FeePaymentSchema.index({ branchId: 1 });
FeePaymentSchema.index({ organizationId: 1 });
FeePaymentSchema.index({ paymentDate: 1 });
FeePaymentSchema.index({ feeType: 1 });
FeePaymentSchema.index({ status: 1 });
FeePaymentSchema.index({ academicYear: 1, branchId: 1 });
FeePaymentSchema.index({ feeMonth: 1 });
FeePaymentSchema.index({ feeMonths: 1 });
FeePaymentSchema.index({ invoiceId: 1 }, { sparse: true });

export const FeePayment = mongoose.model<IFeePayment>('FeePayment', FeePaymentSchema);