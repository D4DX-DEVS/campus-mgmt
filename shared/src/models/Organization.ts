import mongoose, { Schema, Document } from 'mongoose';

/**
 * Read-focused Organization model for web/ SSR. Mirrors the branding/theme
 * fields of api/src/models/Organization.ts and maps to the same
 * `organizations` collection. (api/ remains the write authority for now.)
 */
export interface ISharedOrganization extends Document {
  name: string;
  code?: string;
  status: 'active' | 'inactive' | 'suspended';

  // Branding
  logo?: string;
  favicon?: string;
  sidebarLogo?: string;
  receiptLogo?: string;
  pageTitle?: string;
  tagline?: string;
  primaryColor?: string;

  // Theme (added for the public website)
  secondaryColor?: string;
  accentColor?: string;
  bgColor?: string;
  textColor?: string;
  themePreset?: number;
  fontFamily?: string;
  metaDescription?: string;
  ogImage?: string;
  mapEmbed?: string;
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    youtube?: string;
    twitter?: string;
    linkedin?: string;
  };
  websiteEnabled?: boolean;
  publicApiKey?: string;
}

const OrganizationSchema = new Schema<ISharedOrganization>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },

    logo: String,
    favicon: String,
    sidebarLogo: String,
    receiptLogo: String,
    pageTitle: String,
    tagline: String,
    primaryColor: String,

    secondaryColor: String,
    accentColor: String,
    bgColor: String,
    textColor: String,
    themePreset: { type: Number, default: 1 },
    fontFamily: String,
    metaDescription: String,
    ogImage: String,
    mapEmbed: String,
    socialLinks: {
      facebook: String,
      instagram: String,
      youtube: String,
      twitter: String,
      linkedin: String,
    },
    websiteEnabled: { type: Boolean, default: false },
    publicApiKey: { type: String, index: true },
  },
  { timestamps: true, collection: 'organizations', strict: false }
);

export const Organization =
  (mongoose.models.Organization as mongoose.Model<ISharedOrganization>) ||
  mongoose.model<ISharedOrganization>('Organization', OrganizationSchema);
