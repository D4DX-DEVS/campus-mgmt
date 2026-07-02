import mongoose, { Document, Schema } from 'mongoose';

/**
 * Org-scoped saved notice content template for the Notice Board maker
 * (replaces the old per-browser localStorage templates so templates are
 * shared across devices/admins).
 */
export interface INoticeTemplate extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  title: string;
  body: string;
  category?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const NoticeTemplateSchema = new Schema<INoticeTemplate>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    category: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

NoticeTemplateSchema.index({ organizationId: 1, name: 1 });

export const NoticeTemplate = mongoose.model<INoticeTemplate>('NoticeTemplate', NoticeTemplateSchema);
