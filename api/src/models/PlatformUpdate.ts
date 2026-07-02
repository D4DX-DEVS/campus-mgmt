import mongoose, { Document, Schema } from 'mongoose';

/**
 * PlatformUpdate — product/system updates authored by the platform owner
 * (platform_admin) and broadcast to ALL organization admins as notifications.
 * Unlike Announcements, these are NOT org-scoped: a single update is visible to
 * every admin across every organization.
 */
export interface IPlatformUpdate extends Document {
  title: string;
  body: string;
  version?: string;
  tag: 'feature' | 'improvement' | 'fix' | 'announcement';
  isPublished: boolean;
  publishedAt?: Date;
  readBy: mongoose.Types.ObjectId[];
  createdBy: mongoose.Types.ObjectId;
  createdByName: string;
}

const PlatformUpdateSchema = new Schema<IPlatformUpdate>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, trim: true, maxlength: 8000 },
    version: { type: String, trim: true, maxlength: 40 },
    tag: { type: String, enum: ['feature', 'improvement', 'fix', 'announcement'], default: 'feature' },
    isPublished: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true },
  },
  { timestamps: true }
);

PlatformUpdateSchema.index({ isPublished: 1, publishedAt: -1 });
PlatformUpdateSchema.index({ readBy: 1 });

export const PlatformUpdate = mongoose.model<IPlatformUpdate>('PlatformUpdate', PlatformUpdateSchema);
