import mongoose, { Schema, Document } from 'mongoose';

/** A single brand asset (logo/whiteLogo/seal) with optional preferred render size. */
export interface IBrandAsset {
  url?: string;
  width?: number;
  height?: number;
}

export interface IBrandAssets {
  logo?: IBrandAsset;
  whiteLogo?: IBrandAsset;
  seal?: IBrandAsset;
}

/** Admin-saved website theme preset (colours + optional fonts). */
export interface ICustomPreset {
  id: string;
  name: string;
  brand: string;
  brand700?: string;
  accent?: string;
  bg?: string;
  text?: string;
  headingFont?: string;
  bodyFont?: string;
}

/**
 * Communication channel configuration (org defaults, optionally overridden per
 * branch — see Branch.communication). Secrets are encrypted at rest via
 * secretVault and excluded from queries by default (select: false).
 */
export interface ICommunicationConfig {
  whatsapp?: {
    provider?: 'msghex';
    enabled?: boolean;
    apiSecret?: string;        // MsgHex API secret — encrypted, never exposed
    deviceSessionId?: string;  // MsgHex device session id (the `account` param)
    deviceName?: string;
    connectedPhone?: string;   // populated once QR pairing completes
    connectionStatus?: 'disconnected' | 'pending' | 'connected';
  };
  email?: {
    enabled?: boolean;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure?: boolean;
    smtpUser?: string;
    smtpPass?: string;         // encrypted at rest — never exposed
    fromName?: string;
    fromAddress?: string;
  };
}

/** Shared schema definition for the communication sub-doc (org + branch). */
export const CommunicationConfigSchemaDefinition = {
  whatsapp: {
    provider: { type: String, enum: ['msghex'], default: 'msghex' },
    enabled: { type: Boolean, default: false },
    apiSecret: { type: String, trim: true, select: false },
    deviceSessionId: { type: String, trim: true },
    deviceName: { type: String, trim: true },
    connectedPhone: { type: String, trim: true },
    connectionStatus: { type: String, enum: ['disconnected', 'pending', 'connected'], default: 'disconnected' }
  },
  email: {
    enabled: { type: Boolean, default: false },
    smtpHost: { type: String, trim: true },
    smtpPort: { type: Number },
    smtpSecure: { type: Boolean, default: false },
    smtpUser: { type: String, trim: true },
    smtpPass: { type: String, trim: true, select: false },
    fromName: { type: String, trim: true },
    fromAddress: { type: String, trim: true }
  }
};

export interface IOrganization extends Document {
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  // Canonical organization identity logo. Managed by Platform Admin under
  // Platform Admin → Organizations (create/edit). Shown on the organization
  // login page and public website branding. Also the field the Website Theme
  // page edits (org_admin self-service theming reuses the same identity logo).
  logo?: string;
  status: 'active' | 'inactive';
  subscriptionPlan?: string;
  maxBranches?: number;
  // Branding settings
  favicon?: string;
  pageTitle?: string;
  tagline?: string;
  sidebarLogo?: string;
  // Legacy field — briefly used as a candidate "document logo" before `logo`
  // was established as the canonical organization identity/document-fallback
  // logo. Retained read-only for backward compatibility (consulted only after
  // `logo` in resolution chains); no current UI writes to it. Do not treat
  // this as the organization's main logo.
  receiptLogo?: string;
  primaryColor?: string;
  // Public website theming (used by the multi-tenant Next.js `web/` site)
  secondaryColor?: string;   // supporting brand colour
  accentColor?: string;      // e.g. gold accent
  bgColor?: string;          // page background
  textColor?: string;        // base text/ink colour
  themePreset?: number;      // 1..12 — selects a prebuilt website skin
  fontFamily?: string;       // optional website font (legacy single-font field)
  headingFont?: string;      // curated FONT_CATALOG key for headings
  bodyFont?: string;         // curated FONT_CATALOG key for body text
  siteTemplate?: string;     // global public-site skin ('classic' | 'modern' | 'editorial' | ...)
  customPresets?: ICustomPreset[]; // admin-saved theme presets
  // Brand asset library (Design Studio + website). Falls back to legacy `logo` when unset.
  brandAssets?: IBrandAssets;
  metaDescription?: string;  // SEO description
  ogImage?: string;          // social share image
  mapEmbed?: string;         // contact-page map embed
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    youtube?: string;
    twitter?: string;
    linkedin?: string;
  };
  // Public website access
  websiteEnabled?: boolean;  // is the public website turned on for this org
  publicApiKey?: string;     // server-to-server key for non-SSR/3rd-party public clients
  // Online payments (Razorpay / Stripe)
  paymentGateway?: {
    provider?: 'razorpay' | 'stripe';
    enabled?: boolean;             // master switch for online fee payments
    publicPaymentsEnabled?: boolean; // allow paying via the public website
    keyId?: string;                // Razorpay key id / Stripe publishable key
    keySecret?: string;            // encrypted at rest (secretVault) — never exposed
    webhookSecret?: string;        // encrypted at rest — set by automatic webhook setup
    webhookId?: string;            // gateway-side webhook id (for re-configuration)
    webhookConfigured?: boolean;   // true once the webhook is registered with the gateway
    receiptNotifyEmail?: boolean;  // send fee receipt by email after online payment
    receiptNotifyWhatsApp?: boolean; // send fee receipt by WhatsApp after online payment
  };
  // Communication channels (WhatsApp via MsgHex + SMTP email). Branch may override.
  communication?: ICommunicationConfig;
  // Business settings (defaults for all branches)
  taxId?: string;          // GST / Tax Registration Number
  taxLabel?: string;       // Label for the tax field (e.g. "GST", "VAT", "TRN")
  currency: string;        // Default currency code (e.g. "BHD", "INR", "USD")
  currencySymbol?: string; // Symbol (e.g. "₹", "$", "BD")
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
  registrationNumber?: string;
  footerText?: string;    // Default receipt footer text
  enabledFeatures?: string[];  // Feature keys enabled for this org (empty/undefined = all)
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true
    },
    code: {
      type: String,
      required: [true, 'Organization code is required'],
      unique: true,
      uppercase: true,
      trim: true
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true
    },
    phone: {
      type: String,
      required: [true, 'Phone is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true
    },
    website: {
      type: String,
      trim: true
    },
    logo: {
      type: String,
      trim: true
    },
    favicon: {
      type: String,
      trim: true
    },
    pageTitle: {
      type: String,
      trim: true
    },
    tagline: {
      type: String,
      trim: true
    },
    sidebarLogo: {
      type: String,
      trim: true
    },
    receiptLogo: {
      type: String,
      trim: true
    },
    primaryColor: {
      type: String,
      trim: true
    },
    // Public website theming
    secondaryColor: { type: String, trim: true },
    accentColor: { type: String, trim: true },
    bgColor: { type: String, trim: true },
    textColor: { type: String, trim: true },
    themePreset: { type: Number, min: 1, max: 12, default: 1 },
    fontFamily: { type: String, trim: true },
    headingFont: { type: String, trim: true },
    bodyFont: { type: String, trim: true },
    siteTemplate: { type: String, trim: true },
    customPresets: {
      type: [
        {
          _id: false,
          id: { type: String, required: true, trim: true },
          name: { type: String, required: true, trim: true },
          brand: { type: String, required: true, trim: true },
          brand700: { type: String, trim: true },
          accent: { type: String, trim: true },
          bg: { type: String, trim: true },
          text: { type: String, trim: true },
          headingFont: { type: String, trim: true },
          bodyFont: { type: String, trim: true }
        }
      ],
      default: undefined
    },
    brandAssets: {
      logo: {
        url: { type: String, trim: true },
        width: { type: Number },
        height: { type: Number }
      },
      whiteLogo: {
        url: { type: String, trim: true },
        width: { type: Number },
        height: { type: Number }
      },
      seal: {
        url: { type: String, trim: true },
        width: { type: Number },
        height: { type: Number }
      }
    },
    metaDescription: { type: String, trim: true },
    ogImage: { type: String, trim: true },
    mapEmbed: { type: String, trim: true },
    socialLinks: {
      facebook: { type: String, trim: true },
      instagram: { type: String, trim: true },
      youtube: { type: String, trim: true },
      twitter: { type: String, trim: true },
      linkedin: { type: String, trim: true }
    },
    // Public website access
    websiteEnabled: { type: Boolean, default: false },
    publicApiKey: { type: String, trim: true, index: true },
    // Online payments (Razorpay / Stripe)
    paymentGateway: {
      provider: { type: String, enum: ['razorpay', 'stripe'], default: 'razorpay' },
      enabled: { type: Boolean, default: false },
      publicPaymentsEnabled: { type: Boolean, default: false },
      keyId: { type: String, trim: true },
      keySecret: { type: String, trim: true, select: false },
      webhookSecret: { type: String, trim: true, select: false },
      webhookId: { type: String, trim: true },
      webhookConfigured: { type: Boolean, default: false },
      receiptNotifyEmail: { type: Boolean, default: true },
      receiptNotifyWhatsApp: { type: Boolean, default: true }
    },
    // Communication channels (WhatsApp via MsgHex + SMTP email)
    communication: CommunicationConfigSchemaDefinition,
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active'
    },
    subscriptionPlan: {
      type: String,
      trim: true
    },
    maxBranches: {
      type: Number,
      default: 10
    },
    // Business settings
    taxId: {
      type: String,
      trim: true
    },
    taxLabel: {
      type: String,
      trim: true,
      default: 'GST'
    },
    currency: {
      type: String,
      trim: true,
      default: 'BHD'
    },
    currencySymbol: {
      type: String,
      trim: true,
      default: 'BD'
    },
    country: {
      type: String,
      trim: true
    },
    state: {
      type: String,
      trim: true
    },
    city: {
      type: String,
      trim: true
    },
    pincode: {
      type: String,
      trim: true
    },
    registrationNumber: {
      type: String,
      trim: true
    },
    footerText: {
      type: String,
      trim: true
    },
    enabledFeatures: {
      type: [String],
      default: undefined
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true
  }
);

// Indexes
OrganizationSchema.index({ status: 1 });

export const Organization = mongoose.model<IOrganization>('Organization', OrganizationSchema);
