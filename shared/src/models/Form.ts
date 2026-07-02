import mongoose, { Schema, Document } from 'mongoose';

/**
 * Public-website view of a custom Form. Maps to the same `forms` collection as
 * api/src/models/Form.ts. Used by web/ SSR to render a published form at
 * `/forms/<slug>` for the resolved organization.
 */
export interface ISharedFormFieldOption {
  label: string;
  value: string;
}
export interface ISharedFormField {
  key: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  helpText?: string;
  options: ISharedFormFieldOption[];
  order: number;
}
export interface ISharedForm extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId | null;
  title: string;
  slug: string;
  description?: string;
  purpose: string;
  fields: ISharedFormField[];
  status: string;
  submitButtonText: string;
  successMessage: string;
}

const FieldOptionSchema = new Schema<ISharedFormFieldOption>(
  {
    label: { type: String, trim: true },
    value: { type: String, trim: true },
  },
  { _id: false }
);
const FormFieldSchema = new Schema<ISharedFormField>(
  {
    key: { type: String, trim: true },
    label: { type: String, trim: true },
    type: { type: String, default: 'text' },
    required: { type: Boolean, default: false },
    placeholder: { type: String, trim: true },
    helpText: { type: String, trim: true },
    options: { type: [FieldOptionSchema], default: [] },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const FormSchema = new Schema<ISharedForm>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null },
    title: { type: String, trim: true },
    slug: { type: String, lowercase: true, trim: true },
    description: { type: String, trim: true },
    purpose: { type: String, default: 'enquiry' },
    fields: { type: [FormFieldSchema], default: [] },
    status: { type: String, default: 'draft' },
    submitButtonText: { type: String, default: 'Submit' },
    successMessage: { type: String, default: 'Thank you! Your response has been recorded.' },
  },
  { timestamps: true, collection: 'forms', strict: false }
);

export const Form =
  (mongoose.models.Form as mongoose.Model<ISharedForm>) ||
  mongoose.model<ISharedForm>('Form', FormSchema);
