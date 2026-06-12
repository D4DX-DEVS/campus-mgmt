import mongoose, { Document, Schema } from 'mongoose';

/**
 * Custom content pages for the public marketing website (`web/`), scoped per org.
 * Each page has a URL slug and rich HTML body authored in the admin CMS.
 * Public site renders these at `/<slug>`; menu items can link to a page by slug.
 */
export interface IWebsitePageSegment {
  id: string;
  type: 'html' | 'section' | 'form';
  title?: string;
  html?: string; // sanitized HTML (for type 'html')
  sectionKey?: string; // built-in section reference (for type 'section')
  formSlug?: string; // published Form slug (for type 'form')
  design?: string;
  visible: boolean;
}

export interface IWebsitePage extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  content: string; // sanitized HTML (legacy single body, kept for back-compat)
  segments: IWebsitePageSegment[];
  isSystem: boolean; // true for the 6 default pages (cannot be deleted)
  published: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const SegmentSchema = new Schema<IWebsitePageSegment>(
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

const WebsitePageSchema = new Schema<IWebsitePage>(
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

// Slug is unique within an organization.
WebsitePageSchema.index({ organizationId: 1, slug: 1 }, { unique: true });
WebsitePageSchema.index({ organizationId: 1, order: 1 });

export const WebsitePage = mongoose.model<IWebsitePage>('WebsitePage', WebsitePageSchema);
