import mongoose, { Schema, Document } from 'mongoose';

/**
 * A single submission against a Form. Org-scoped. Holds the raw answer map
 * plus a light lead pipeline (new → contacted → qualified → converted /
 * rejected) so a school can triage enquiries without a full CRM, and link a
 * response to the Admission it was converted into.
 */
export interface IFormResponse extends Document {
  formId: mongoose.Types.ObjectId;
  formTitle: string;
  purpose: 'admission' | 'enquiry' | 'vacancy' | 'event' | 'general';
  data: Record<string, any>;
  name?: string;
  email?: string;
  phone?: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'rejected' | 'spam';
  assignedTo?: string;
  notes?: string;
  convertedAdmissionId?: mongoose.Types.ObjectId | null;
  source: string;
  submittedAt: Date;
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const FormResponseSchema = new Schema<IFormResponse>({
  formId: { type: Schema.Types.ObjectId as any, ref: 'Form', required: true },
  formTitle: { type: String, trim: true },
  purpose: {
    type: String,
    enum: ['admission', 'enquiry', 'vacancy', 'event', 'general'],
    default: 'enquiry'
  },
  data: { type: Schema.Types.Mixed, default: {} },
  name: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true },
  phone: { type: String, trim: true },
  status: {
    type: String,
    enum: ['new', 'contacted', 'qualified', 'converted', 'rejected', 'spam'],
    default: 'new'
  },
  assignedTo: { type: String, trim: true },
  notes: { type: String, trim: true },
  convertedAdmissionId: { type: Schema.Types.ObjectId as any, ref: 'Admission', default: null },
  source: { type: String, trim: true, default: 'website_form' },
  submittedAt: { type: Date, default: Date.now },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', default: null }
}, { timestamps: true });

FormResponseSchema.index({ organizationId: 1, formId: 1, status: 1 });
FormResponseSchema.index({ organizationId: 1, status: 1 });
FormResponseSchema.index({ formId: 1, submittedAt: -1 });

export const FormResponse = mongoose.model<IFormResponse>('FormResponse', FormResponseSchema);
