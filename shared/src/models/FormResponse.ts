import mongoose, { Schema, Document } from 'mongoose';

/**
 * Public-website submission against a Form. Maps to the same `formresponses`
 * collection as api/src/models/FormResponse.ts. web/ writes new submissions
 * here; the Campus admin triages them through the lead pipeline.
 */
export interface ISharedFormResponse extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  formId: mongoose.Types.ObjectId;
  formTitle: string;
  purpose: string;
  data: Record<string, any>;
  name?: string;
  email?: string;
  phone?: string;
  status: string;
  source: string;
  submittedAt: Date;
}

const FormResponseSchema = new Schema<ISharedFormResponse>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    formId: { type: Schema.Types.ObjectId, ref: 'Form', required: true, index: true },
    formTitle: { type: String, trim: true },
    purpose: { type: String, default: 'enquiry' },
    data: { type: Schema.Types.Mixed, default: {} },
    name: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    status: { type: String, default: 'new' },
    source: { type: String, default: 'website_form' },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'formresponses', strict: false }
);

export const FormResponse =
  (mongoose.models.FormResponse as mongoose.Model<ISharedFormResponse>) ||
  mongoose.model<ISharedFormResponse>('FormResponse', FormResponseSchema);
