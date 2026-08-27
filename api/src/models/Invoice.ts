import mongoose, { Schema, Document } from 'mongoose';

export type InvoiceStatus = 'issued' | 'paid' | 'cancelled';

export interface IInvoiceLineItem {
  feeStructureId: mongoose.Types.ObjectId;
  title: string;
  feeType: string;
  amount: number;
  transportDistanceGroup?: string;
}

export interface IInvoice extends Document {
  invoiceNo: string;
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  studentName: string;
  admissionNo: string;
  classId?: mongoose.Types.ObjectId;
  className: string;
  divisionName?: string;
  academicYear: string;
  feeMonth: string;
  invoiceDate: Date;
  dueDate: Date;
  lineItems: IInvoiceLineItem[];
  subtotal: number;
  discountAmount: number;
  discountNote?: string;
  totalAmount: number;
  status: InvoiceStatus;
  notes?: string;
  cancelledAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancellationReason?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceLineItemSchema = new Schema<IInvoiceLineItem>({
  feeStructureId: {
    type: Schema.Types.ObjectId as any,
    ref: 'FeeStructure',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  feeType: {
    type: String,
    required: true,
    trim: true,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  transportDistanceGroup: {
    type: String,
    enum: ['group1', 'group2', 'group3', 'group4'],
  },
}, { _id: false });

const InvoiceSchema = new Schema<IInvoice>({
  invoiceNo: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    trim: true,
  },
  organizationId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Organization',
    required: true,
  },
  branchId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Branch',
    required: true,
  },
  studentId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Student',
    required: true,
  },
  studentName: {
    type: String,
    required: true,
    trim: true,
  },
  admissionNo: {
    type: String,
    required: true,
    trim: true,
  },
  classId: {
    type: Schema.Types.ObjectId as any,
    ref: 'Class',
  },
  className: {
    type: String,
    required: true,
    trim: true,
  },
  divisionName: {
    type: String,
    trim: true,
  },
  academicYear: {
    type: String,
    required: true,
    trim: true,
  },
  feeMonth: {
    type: String,
    required: true,
    trim: true,
  },
  invoiceDate: {
    type: Date,
    required: true,
    default: Date.now,
  },
  dueDate: {
    type: Date,
    required: true,
  },
  lineItems: {
    type: [InvoiceLineItemSchema],
    required: true,
    validate: {
      validator(items: IInvoiceLineItem[]) {
        return Array.isArray(items) && items.length > 0;
      },
      message: 'At least one invoice line item is required',
    },
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0,
  },
  discountAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  discountNote: {
    type: String,
    trim: true,
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0,
  },
  status: {
    type: String,
    enum: ['issued', 'paid', 'cancelled'],
    default: 'issued',
    required: true,
  },
  notes: {
    type: String,
    trim: true,
  },
  cancelledAt: {
    type: Date,
  },
  cancelledBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
  },
  cancellationReason: {
    type: String,
    trim: true,
  },
  createdBy: {
    type: Schema.Types.ObjectId as any,
    ref: 'User',
    required: true,
  },
}, {
  timestamps: true,
});

InvoiceSchema.index({ organizationId: 1, branchId: 1, createdAt: -1 });
InvoiceSchema.index({ studentId: 1, academicYear: 1, feeMonth: 1 });
InvoiceSchema.index({ status: 1, dueDate: 1 });

/**
 * Prevents two active (issued/paid) invoices from covering the same
 * student + academic year + fee month + fee structure.
 * Cancelled invoices are excluded so they may be regenerated.
 */
InvoiceSchema.index(
  { studentId: 1, academicYear: 1, feeMonth: 1, 'lineItems.feeStructureId': 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['issued', 'paid'] } },
    name: 'uniq_active_invoice_fee_structure',
  }
);

export const Invoice = mongoose.model<IInvoice>('Invoice', InvoiceSchema);
