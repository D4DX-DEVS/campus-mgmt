import mongoose, { Schema, Document } from 'mongoose';

/**
 * Custom form / enquiry builder. Org-scoped (branch optional — forms are
 * usually published at the organisation's public website, which is per-org).
 *
 * Each form has an org-unique `slug`; the public site renders it at
 * `https://<org-domain>/forms/<slug>` and submissions become FormResponse
 * documents that can be triaged through a light lead pipeline and converted
 * into an Admission.
 */
export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'heading'
  | 'paragraph';

export interface IFormFieldOption {
  label: string;
  value: string;
}

export interface IFormField {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options: IFormFieldOption[];
  order: number;
}

export interface IForm extends Document {
  title: string;
  slug: string;
  description?: string;
  purpose: 'admission' | 'enquiry' | 'vacancy' | 'event' | 'general';
  fields: IFormField[];
  status: 'draft' | 'published' | 'closed';
  submitButtonText: string;
  successMessage: string;
  notifyEmail?: string;
  responseCount: number;
  createdBy?: string;
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const FieldOptionSchema = new Schema<IFormFieldOption>({
  label: { type: String, required: true, trim: true },
  value: { type: String, required: true, trim: true }
}, { _id: false });

const FormFieldSchema = new Schema<IFormField>({
  key: { type: String, required: true, trim: true },
  label: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['text', 'textarea', 'email', 'phone', 'number', 'date', 'select', 'radio', 'checkbox', 'heading', 'paragraph'],
    default: 'text'
  },
  required: { type: Boolean, default: false },
  placeholder: { type: String, trim: true },
  helpText: { type: String, trim: true },
  options: { type: [FieldOptionSchema], default: [] },
  order: { type: Number, default: 0 }
}, { _id: false });

const FormSchema = new Schema<IForm>({
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, trim: true, lowercase: true },
  description: { type: String, trim: true },
  purpose: {
    type: String,
    enum: ['admission', 'enquiry', 'vacancy', 'event', 'general'],
    default: 'enquiry'
  },
  fields: { type: [FormFieldSchema], default: [] },
  status: { type: String, enum: ['draft', 'published', 'closed'], default: 'draft' },
  submitButtonText: { type: String, default: 'Submit', trim: true },
  successMessage: { type: String, default: 'Thank you! Your response has been recorded.', trim: true },
  notifyEmail: { type: String, trim: true, lowercase: true },
  responseCount: { type: Number, default: 0 },
  createdBy: { type: String, trim: true },
  organizationId: { type: Schema.Types.ObjectId as any, ref: 'Organization', required: true },
  branchId: { type: Schema.Types.ObjectId as any, ref: 'Branch', default: null }
}, { timestamps: true });

FormSchema.index({ organizationId: 1, slug: 1 }, { unique: true });
FormSchema.index({ organizationId: 1, status: 1 });

export const Form = mongoose.model<IForm>('Form', FormSchema);
