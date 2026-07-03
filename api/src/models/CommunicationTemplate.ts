import mongoose, { Document, Schema } from 'mongoose';

export type TemplatePurpose =
  | 'appreciation'
  | 'warning'
  | 'fee_reminder'
  | 'absence'
  | 'general'
  | 'custom';

export const STANDARD_PURPOSES: TemplatePurpose[] = [
  'appreciation',
  'warning',
  'fee_reminder',
  'absence',
  'general',
];

/**
 * Org-scoped message template used by the Communication module for email +
 * WhatsApp sends. Standard purposes (appreciation/warning/...) are synthesized
 * from code-level defaults until an admin customizes them; deleting a
 * customized standard template resets it back to the default.
 * Bodies support {{variable}} placeholders (see utils/templateInterpolation).
 */
export interface ICommunicationTemplate extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  purpose: TemplatePurpose;
  name: string;
  subject: string;    // email subject (supports {{vars}})
  bodyHtml: string;   // email body, HTML (supports {{vars}})
  bodyText: string;   // WhatsApp / plain-text body (supports {{vars}})
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CommunicationTemplateSchema = new Schema<ICommunicationTemplate>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    purpose: {
      type: String,
      enum: ['appreciation', 'warning', 'fee_reminder', 'absence', 'general', 'custom'],
      required: true,
    },
    name: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    bodyHtml: { type: String, required: true },
    bodyText: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

CommunicationTemplateSchema.index({ organizationId: 1, purpose: 1 });

export const CommunicationTemplate = mongoose.model<ICommunicationTemplate>(
  'CommunicationTemplate',
  CommunicationTemplateSchema
);
