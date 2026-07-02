import mongoose, { Schema, Document } from 'mongoose';

/**
 * Per-organization website content (singleton document per org).
 * Maps to the same `websitecontents` collection as
 * api/src/models/WebsiteContent.ts.
 */
export interface ISharedWebsiteContent extends Document {
  organizationId: mongoose.Types.ObjectId;
  schoolName?: string;
  tagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  aboutTitle?: string;
  aboutBody?: string;
  visionBody?: string;
  missionBody?: string;
  address?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  mapEmbed?: string;
  facebook?: string;
  instagram?: string;
  youtube?: string;
  twitter?: string;
  statStudents?: string;
  statTeachers?: string;
  statYears?: string;
  statAwards?: string;
  sectionOrder?: string[];
  navItems?: { label: string; href: string; external?: boolean }[];
  bannerImages?: string[];
  sectionDesigns?: Record<string, string>;
  pageDesigns?: Record<string, string>;
}

const WebsiteContentSchema = new Schema<ISharedWebsiteContent>(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, unique: true, index: true },
    schoolName: String,
    tagline: String,
    heroTitle: String,
    heroSubtitle: String,
    heroImageUrl: String,
    aboutTitle: { type: String, default: 'About Us' },
    aboutBody: String,
    visionBody: String,
    missionBody: String,
    address: String,
    phone: String,
    email: String,
    whatsapp: String,
    mapEmbed: String,
    facebook: String,
    instagram: String,
    youtube: String,
    twitter: String,
    statStudents: String,
    statTeachers: String,
    statYears: String,
    statAwards: String,
    sectionOrder: [String],
    navItems: { type: [{ label: String, href: String, external: { type: Boolean, default: false }, _id: false }], default: undefined },
    bannerImages: { type: [String], default: undefined },
    sectionDesigns: { type: Schema.Types.Mixed, default: undefined },
    pageDesigns: { type: Schema.Types.Mixed, default: undefined },
  },
  { timestamps: true, collection: 'websitecontents', strict: false }
);

export const WebsiteContent =
  (mongoose.models.WebsiteContent as mongoose.Model<ISharedWebsiteContent>) ||
  mongoose.model<ISharedWebsiteContent>('WebsiteContent', WebsiteContentSchema);
