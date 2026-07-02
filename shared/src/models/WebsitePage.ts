import mongoose, { Schema, Document } from 'mongoose';

/**
 * Custom website pages (org-scoped). Mirrors api/src/models/WebsitePage.ts.
 * Collection: websitepages. Consumed by the public site (`web/`).
 */
export interface ISharedWebsitePageSegment {
  id: string;
  type: 'html' | 'section' | 'form';
  title?: string;
  html?: string;
  sectionKey?: string;
  formSlug?: string;
  design?: string;
  visible: boolean;
}

export interface ISharedWebsitePage extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  content: string;
  segments: ISharedWebsitePageSegment[];
  isSystem: boolean;
  published: boolean;
  order: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const SegmentSchema = new Schema<ISharedWebsitePageSegment>(
  {
    id: { type: String, required: true },
    type: { type: String, enum: ['html', 'section', 'form'], default: 'html' },
    title: { type: String, default: '' },
    html: { type: String, default: '' },
    sectionKey: { type: String, default: '' },
    formSlug: { type: String, default: '' },
    design: { type: String, default: '' },
    visible: { type: Boolean, default: true },
  },
  { _id: false }
);

const WebsitePageSchema = new Schema<ISharedWebsitePage>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true },
    content: { type: String, default: '' },
    segments: { type: [SegmentSchema], default: [] },
    isSystem: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

WebsitePageSchema.index({ organizationId: 1, slug: 1 }, { unique: true });

export const WebsitePage =
  (mongoose.models.WebsitePage as mongoose.Model<ISharedWebsitePage>) ||
  mongoose.model<ISharedWebsitePage>('WebsitePage', WebsitePageSchema);
