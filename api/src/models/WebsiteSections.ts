import mongoose, { Document, Schema } from 'mongoose';

/**
 * Public-website section list items, scoped per organization. These power the
 * marketing site (`web/`): Facilities, Features, Programs and Gallery.
 * Each is org-scoped and ordered; `published` toggles visibility.
 */

// ─── Facility ────────────────────────────────────────────────────────────
export interface IWebsiteFacility extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  imageUrl?: string;
  icon?: string;
  order: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteFacilitySchema = new Schema<IWebsiteFacility>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, trim: true },
    icon: { type: String, trim: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
WebsiteFacilitySchema.index({ organizationId: 1, order: 1 });

export const WebsiteFacility = mongoose.model<IWebsiteFacility>('WebsiteFacility', WebsiteFacilitySchema);

// ─── Feature ─────────────────────────────────────────────────────────────
export interface IWebsiteFeature extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  icon?: string;
  order: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteFeatureSchema = new Schema<IWebsiteFeature>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    icon: { type: String, trim: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
WebsiteFeatureSchema.index({ organizationId: 1, order: 1 });

export const WebsiteFeature = mongoose.model<IWebsiteFeature>('WebsiteFeature', WebsiteFeatureSchema);

// ─── Program ─────────────────────────────────────────────────────────────
export interface IWebsiteProgram extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  date?: Date;
  location: string;
  imageUrl?: string;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteProgramSchema = new Schema<IWebsiteProgram>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    date: { type: Date },
    location: { type: String, trim: true, default: '' },
    imageUrl: { type: String, trim: true },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
WebsiteProgramSchema.index({ organizationId: 1, date: 1 });

export const WebsiteProgram = mongoose.model<IWebsiteProgram>('WebsiteProgram', WebsiteProgramSchema);

// ─── Gallery image ───────────────────────────────────────────────────────
export interface IWebsiteGallery extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  category: string;
  imageUrl: string;
  order: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteGallerySchema = new Schema<IWebsiteGallery>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, trim: true, default: '' },
    category: { type: String, trim: true, default: 'Campus' },
    imageUrl: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
WebsiteGallerySchema.index({ organizationId: 1, order: 1 });

export const WebsiteGallery = mongoose.model<IWebsiteGallery>('WebsiteGallery', WebsiteGallerySchema);

// ─── Testimonial ─────────────────────────────────────────────────────────
export interface IWebsiteTestimonial extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  role: string;
  message: string;
  imageUrl?: string;
  rating?: number;
  order: number;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WebsiteTestimonialSchema = new Schema<IWebsiteTestimonial>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, trim: true, default: '' },
    message: { type: String, default: '' },
    imageUrl: { type: String, trim: true },
    rating: { type: Number, min: 0, max: 5 },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
WebsiteTestimonialSchema.index({ organizationId: 1, order: 1 });

export const WebsiteTestimonial = mongoose.model<IWebsiteTestimonial>(
  'WebsiteTestimonial',
  WebsiteTestimonialSchema
);
