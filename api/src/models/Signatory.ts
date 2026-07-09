import mongoose, { Document, Schema } from 'mongoose';

/**
 * Org-scoped signatory used by the maker tools (certificates, letters/TC,
 * progress reports). Holds a name + designation + a signature image so the
 * tools can autofill and stamp signatures. Independent of the heavier Staff
 * model (signatories may be principals/managers without full HR records).
 */
export interface ISignatory extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  designation: string;
  category: 'teacher' | 'principal' | 'admin' | 'manager' | 'staff' | 'authorised_signature';
  signatureUrl?: string;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const SignatorySchema = new Schema<ISignatory>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    designation: { type: String, trim: true, default: '' },
    category: {
      type: String,
      enum: ['teacher', 'principal', 'admin', 'manager', 'staff', 'authorised_signature'],
      default: 'staff',
    },
    signatureUrl: { type: String, trim: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

SignatorySchema.index({ organizationId: 1, category: 1, order: 1 });

export const Signatory = mongoose.model<ISignatory>('Signatory', SignatorySchema);
