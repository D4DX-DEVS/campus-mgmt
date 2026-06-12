import mongoose, { Document, Schema } from 'mongoose';

/**
 * Singleton-per-organization document that holds all editable site-wide content
 * for the public marketing website (`web/` Next.js app). One document per org.
 * Section lists (facilities, features, programs, gallery) live in their own
 * collections — see WebsiteFacility / WebsiteFeature / WebsiteProgram / WebsiteGallery.
 */
export interface IWebsiteContent extends Document {
  organizationId: mongoose.Types.ObjectId;

  // Identity
  schoolName: string;
  tagline: string;

  // Hero
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;

  // About / Vision / Mission
  aboutTitle: string;
  aboutBody: string;
  visionBody: string;
  missionBody: string;

  // Contact
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  mapEmbed: string;

  // Socials
  facebook: string;
  instagram: string;
  youtube: string;
  twitter: string;

  // Home stats (editable)
  statStudents: string;
  statTeachers: string;
  statYears: string;
  statAwards: string;

  // Section visibility / ordering on the homepage
  sectionOrder: string[];

  // Top navigation menu (editable). Empty => web falls back to default links.
  // `external: true` => href is an outside URL, opened in a new tab.
  navItems: { label: string; href: string; external?: boolean }[];

  // Hero banner carousel images (CDN URLs). Empty => web falls back to defaults.
  bannerImages: string[];

  // Per-section design variant: { [sectionKey]: variantId }. Missing => default.
  sectionDesigns: Record<string, string>;

  // Per-section design variant for the dedicated list pages (facilities/programs/gallery).
  pageDesigns: Record<string, string>;

  createdAt: Date;
  updatedAt: Date;
}

const WebsiteContentSchema = new Schema<IWebsiteContent>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      unique: true,
      index: true,
    },

    schoolName: { type: String, trim: true, default: '' },
    tagline: { type: String, trim: true, default: '' },

    heroTitle: { type: String, trim: true, default: '' },
    heroSubtitle: { type: String, trim: true, default: '' },
    heroImageUrl: { type: String, trim: true },

    aboutTitle: { type: String, trim: true, default: 'About Us' },
    aboutBody: { type: String, default: '' },
    visionBody: { type: String, default: '' },
    missionBody: { type: String, default: '' },

    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    whatsapp: { type: String, trim: true, default: '' },
    mapEmbed: { type: String, default: '' },

    facebook: { type: String, trim: true, default: '' },
    instagram: { type: String, trim: true, default: '' },
    youtube: { type: String, trim: true, default: '' },
    twitter: { type: String, trim: true, default: '' },

    statStudents: { type: String, trim: true, default: '' },
    statTeachers: { type: String, trim: true, default: '' },
    statYears: { type: String, trim: true, default: '' },
    statAwards: { type: String, trim: true, default: '' },

    sectionOrder: { type: [String], default: undefined },

    navItems: {
      type: [{ label: { type: String, trim: true }, href: { type: String, trim: true }, external: { type: Boolean, default: false }, _id: false }],
      default: undefined,
    },
    bannerImages: { type: [String], default: undefined },
    sectionDesigns: { type: Schema.Types.Mixed, default: undefined },
    pageDesigns: { type: Schema.Types.Mixed, default: undefined },
  },
  { timestamps: true }
);

export const WebsiteContent = mongoose.model<IWebsiteContent>(
  'WebsiteContent',
  WebsiteContentSchema
);
