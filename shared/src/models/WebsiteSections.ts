import mongoose, { Schema, Document } from 'mongoose';

/**
 * Website marketing sections (org-scoped). Map to the same collections as
 * api/src/models/WebsiteSections.ts:
 *   WebsiteFacility -> websitefacilities
 *   WebsiteFeature  -> websitefeatures
 *   WebsiteProgram  -> websiteprograms
 *   WebsiteGallery  -> websitegalleries
 */

export interface ISharedWebsiteFacility extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  imageUrl?: string;
  icon?: string;
  order: number;
  published: boolean;
}

export interface ISharedWebsiteFeature extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  icon?: string;
  order: number;
  published: boolean;
}

export interface ISharedWebsiteProgram extends Document {
  organizationId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  date?: Date | null;
  location?: string;
  imageUrl?: string;
  published: boolean;
}

export interface ISharedWebsiteGallery extends Document {
  organizationId: mongoose.Types.ObjectId;
  title?: string;
  category: string;
  imageUrl: string;
  order: number;
  published: boolean;
}

export interface ISharedWebsiteTestimonial extends Document {
  organizationId: mongoose.Types.ObjectId;
  name: string;
  role?: string;
  message?: string;
  imageUrl?: string;
  rating?: number;
  order: number;
  published: boolean;
}

const FacilitySchema = new Schema<ISharedWebsiteFacility>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: String,
    imageUrl: String,
    icon: String,
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'websitefacilities', strict: false }
);
FacilitySchema.index({ organizationId: 1, published: 1, order: 1 });

const FeatureSchema = new Schema<ISharedWebsiteFeature>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: String,
    icon: String,
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'websitefeatures', strict: false }
);
FeatureSchema.index({ organizationId: 1, published: 1, order: 1 });

const ProgramSchema = new Schema<ISharedWebsiteProgram>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: String,
    date: Date,
    location: String,
    imageUrl: String,
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'websiteprograms', strict: false }
);
ProgramSchema.index({ organizationId: 1, published: 1 });

const GallerySchema = new Schema<ISharedWebsiteGallery>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    title: String,
    category: { type: String, default: 'Campus' },
    imageUrl: { type: String, required: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'websitegalleries', strict: false }
);
GallerySchema.index({ organizationId: 1, published: 1, order: 1 });

const TestimonialSchema = new Schema<ISharedWebsiteTestimonial>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    role: String,
    message: String,
    imageUrl: String,
    rating: Number,
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'websitetestimonials', strict: false }
);
TestimonialSchema.index({ organizationId: 1, published: 1, order: 1 });

export const WebsiteFacility =
  (mongoose.models.WebsiteFacility as mongoose.Model<ISharedWebsiteFacility>) ||
  mongoose.model<ISharedWebsiteFacility>('WebsiteFacility', FacilitySchema);

export const WebsiteFeature =
  (mongoose.models.WebsiteFeature as mongoose.Model<ISharedWebsiteFeature>) ||
  mongoose.model<ISharedWebsiteFeature>('WebsiteFeature', FeatureSchema);

export const WebsiteProgram =
  (mongoose.models.WebsiteProgram as mongoose.Model<ISharedWebsiteProgram>) ||
  mongoose.model<ISharedWebsiteProgram>('WebsiteProgram', ProgramSchema);

export const WebsiteGallery =
  (mongoose.models.WebsiteGallery as mongoose.Model<ISharedWebsiteGallery>) ||
  mongoose.model<ISharedWebsiteGallery>('WebsiteGallery', GallerySchema);

export const WebsiteTestimonial =
  (mongoose.models.WebsiteTestimonial as mongoose.Model<ISharedWebsiteTestimonial>) ||
  mongoose.model<ISharedWebsiteTestimonial>('WebsiteTestimonial', TestimonialSchema);
