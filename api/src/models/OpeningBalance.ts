import mongoose, { Schema, Document } from 'mongoose';

export interface IOpeningBalance extends Document {
  year: number;
  amount: number;
  notes?: string;
  branchId?: mongoose.Types.ObjectId;
  organizationId?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OpeningBalanceSchema = new Schema<IOpeningBalance>(
  {
    year: {
      type: Number,
      required: [true, 'Year is required'],
    },
    amount: {
      type: Number,
      required: [true, 'Opening balance amount is required'],
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

// Unique opening balance per year per branch
OpeningBalanceSchema.index({ year: 1, branchId: 1 }, { unique: true });
OpeningBalanceSchema.index({ organizationId: 1 });

export const OpeningBalance = mongoose.model<IOpeningBalance>('OpeningBalance', OpeningBalanceSchema);
