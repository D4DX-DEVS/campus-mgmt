import { getOrgContext } from "./org";
import { unstable_cache } from "next/cache";

/**
 * Marketing-content data layer for the public website.
 *
 * Source = MongoDB (Campus Management) via the shared models, scoped to the
 * organization resolved from the request Host. When no org resolves (or before
 * any content exists) the getters return sensible defaults / empty lists so the
 * site still renders. The legacy Postgres (Prisma) source has been removed — the
 * public site is now Mongo-only and fully multi-tenant.
 *
 * The Mongo reads are wrapped in `unstable_cache` (keyed by orgId) so repeated
 * public hits don't re-query Atlas on every request. They share the
 * `WEBSITE_CONTENT_TAG` cache tag and a short TTL; admin edits can purge them
 * on demand via POST /api/revalidate.
 */

export const SETTINGS_ID = 1;

/** Cache tag for all public website content; purge via /api/revalidate. */
export const WEBSITE_CONTENT_TAG = "website-content";
/** Cross-request TTL (seconds) for cached content reads. */
const CONTENT_REVALIDATE = 300;

// ---- Normalized return shapes (kept identical to the previous Prisma shapes
//      so consuming pages/components need no changes) --------------------------

export interface SiteContent {
  id: number;
  schoolName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string | null;
  aboutTitle: string;
  aboutBody: string;
  visionBody: string;
  missionBody: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  mapEmbed: string;
  facebook: string;
  instagram: string;
  youtube: string;
  twitter: string;
  statStudents: string;
  statTeachers: string;
  statYears: string;
  statAwards: string;
  /** Homepage section order + visibility. Empty/undefined → default order. */
  sectionOrder?: string[];
  /** Editable top navigation. Empty/undefined → default links. */
  navItems?: { label: string; href: string }[];
  /** Hero carousel images. Empty/undefined → default banners. */
  bannerImages?: string[];
  /** Per-section design variant id keyed by section key. */
  sectionDesigns?: Record<string, string>;
}

export interface FacilityItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  icon: string | null;
  order: number;
  published: boolean;
}

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  icon: string | null;
  order: number;
  published: boolean;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
  order: number;
  published: boolean;
}

export interface ProgramItem {
  id: string;
  title: string;
  description: string;
  date: Date | null;
  location: string;
  imageUrl: string | null;
  published: boolean;
}

export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  message: string;
  imageUrl: string | null;
  rating: number | null;
  order: number;
  published: boolean;
}

const DEFAULT_SETTINGS: SiteContent = {
  id: SETTINGS_ID,
  schoolName: "Zenithia Global School",
  tagline: "Excellence. Leadership. Success.",
  heroTitle: "Zenithia leads you toward excellence, leadership, and success.",
  heroSubtitle:
    "A future-ready global school nurturing knowledge, discipline and confidence.",
  heroImageUrl: null,
  aboutTitle: "About Zenithia Global School",
  aboutBody: "",
  visionBody: "",
  missionBody: "",
  address: "",
  phone: "",
  email: "",
  whatsapp: "",
  mapEmbed: "",
  facebook: "",
  instagram: "",
  youtube: "",
  twitter: "",
  statStudents: "100+",
  statTeachers: "10+",
  statYears: "7+",
  statAwards: "2+",
  sectionOrder: [],
  navItems: [],
  bannerImages: [],
  sectionDesigns: {},
};

/** Returns the resolved Mongo organizationId, or null to use the Postgres fallback. */
async function resolveOrgId(): Promise<string | null> {
  if (!process.env.MONGODB_URI) return null;
  try {
    const ctx = await getOrgContext();
    return ctx.resolved ? ctx.branding.organizationId : null;
  } catch {
    return null;
  }
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  const d = new Date(value as string);
  return isNaN(d.getTime()) ? null : d;
}

// ---- Cached Mongo reads (keyed by orgId, shared WEBSITE_CONTENT_TAG) --------
// These throw on DB error so callers fall through to the Postgres fallback;
// `unstable_cache` only memoizes successful results.

const cacheOpts = { revalidate: CONTENT_REVALIDATE, tags: [WEBSITE_CONTENT_TAG] };

const getSettingsFromOrg = unstable_cache(
  async (orgId: string): Promise<SiteContent> => {
    const { WebsiteContent } = await import("@campus/shared");
    const doc = await WebsiteContent.findOne({ organizationId: orgId }).lean();
    if (!doc) return DEFAULT_SETTINGS;
    const d = doc as Record<string, unknown>;
    return {
      ...DEFAULT_SETTINGS,
      schoolName: (d.schoolName as string) ?? DEFAULT_SETTINGS.schoolName,
      tagline: (d.tagline as string) ?? DEFAULT_SETTINGS.tagline,
      heroTitle: (d.heroTitle as string) ?? DEFAULT_SETTINGS.heroTitle,
      heroSubtitle: (d.heroSubtitle as string) ?? DEFAULT_SETTINGS.heroSubtitle,
      heroImageUrl: (d.heroImageUrl as string) ?? null,
      aboutTitle: (d.aboutTitle as string) ?? DEFAULT_SETTINGS.aboutTitle,
      aboutBody: (d.aboutBody as string) ?? "",
      visionBody: (d.visionBody as string) ?? "",
      missionBody: (d.missionBody as string) ?? "",
      address: (d.address as string) ?? "",
      phone: (d.phone as string) ?? "",
      email: (d.email as string) ?? "",
      whatsapp: (d.whatsapp as string) ?? "",
      mapEmbed: (d.mapEmbed as string) ?? "",
      facebook: (d.facebook as string) ?? "",
      instagram: (d.instagram as string) ?? "",
      youtube: (d.youtube as string) ?? "",
      twitter: (d.twitter as string) ?? "",
      statStudents: (d.statStudents as string) ?? DEFAULT_SETTINGS.statStudents,
      statTeachers: (d.statTeachers as string) ?? DEFAULT_SETTINGS.statTeachers,
      statYears: (d.statYears as string) ?? DEFAULT_SETTINGS.statYears,
      statAwards: (d.statAwards as string) ?? DEFAULT_SETTINGS.statAwards,
      sectionOrder: Array.isArray(d.sectionOrder) ? (d.sectionOrder as string[]) : [],
      navItems: Array.isArray(d.navItems)
        ? (d.navItems as { label: string; href: string }[]).filter((n) => n && n.label && n.href)
        : [],
      bannerImages: Array.isArray(d.bannerImages)
        ? (d.bannerImages as string[]).filter(Boolean)
        : [],
      sectionDesigns:
        d.sectionDesigns && typeof d.sectionDesigns === "object"
          ? (d.sectionDesigns as Record<string, string>)
          : {},
    };
  },
  ["web-site-settings"],
  cacheOpts
);

const getFacilitiesFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<FacilityItem[]> => {
    const { WebsiteFacility } = await import("@campus/shared");
    const query: Record<string, unknown> = { organizationId: orgId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteFacility.find(query).sort({ order: 1, createdAt: 1 }).lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      return {
        id: String(x._id),
        title: (x.title as string) ?? "",
        description: (x.description as string) ?? "",
        imageUrl: (x.imageUrl as string) ?? null,
        icon: (x.icon as string) ?? null,
        order: (x.order as number) ?? 0,
        published: (x.published as boolean) ?? true,
      };
    });
  },
  ["web-facilities"],
  cacheOpts
);

const getFeaturesFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<FeatureItem[]> => {
    const { WebsiteFeature } = await import("@campus/shared");
    const query: Record<string, unknown> = { organizationId: orgId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteFeature.find(query).sort({ order: 1, createdAt: 1 }).lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      return {
        id: String(x._id),
        title: (x.title as string) ?? "",
        description: (x.description as string) ?? "",
        icon: (x.icon as string) ?? null,
        order: (x.order as number) ?? 0,
        published: (x.published as boolean) ?? true,
      };
    });
  },
  ["web-features"],
  cacheOpts
);

const getGalleryFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<GalleryItem[]> => {
    const { WebsiteGallery } = await import("@campus/shared");
    const query: Record<string, unknown> = { organizationId: orgId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteGallery.find(query).sort({ order: 1, createdAt: -1 }).lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      return {
        id: String(x._id),
        title: (x.title as string) ?? "",
        category: (x.category as string) ?? "Campus",
        imageUrl: (x.imageUrl as string) ?? "",
        order: (x.order as number) ?? 0,
        published: (x.published as boolean) ?? true,
      };
    });
  },
  ["web-gallery"],
  cacheOpts
);

const getProgramsFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<ProgramItem[]> => {
    const { WebsiteProgram } = await import("@campus/shared");
    const query: Record<string, unknown> = { organizationId: orgId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteProgram.find(query).sort({ createdAt: -1 }).lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      return {
        id: String(x._id),
        title: (x.title as string) ?? "",
        description: (x.description as string) ?? "",
        date: toDate(x.date),
        location: (x.location as string) ?? "",
        imageUrl: (x.imageUrl as string) ?? null,
        published: (x.published as boolean) ?? true,
      };
    });
  },
  ["web-programs"],
  cacheOpts
);

const getTestimonialsFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<TestimonialItem[]> => {
    const { WebsiteTestimonial } = await import("@campus/shared");
    const query: Record<string, unknown> = { organizationId: orgId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteTestimonial.find(query).sort({ order: 1, createdAt: -1 }).lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      return {
        id: String(x._id),
        name: (x.name as string) ?? "",
        role: (x.role as string) ?? "",
        message: (x.message as string) ?? "",
        imageUrl: (x.imageUrl as string) ?? null,
        rating: typeof x.rating === "number" ? (x.rating as number) : null,
        order: (x.order as number) ?? 0,
        published: (x.published as boolean) ?? true,
      };
    });
  },
  ["web-testimonials"],
  cacheOpts
);

// ---- Public API -------------------------------------------------------------

/** Returns the org's settings from Mongo, or defaults when no org/content. */
export async function getSiteSettings(): Promise<SiteContent> {
  const orgId = await resolveOrgId();
  if (orgId) {
    return getSettingsFromOrg(orgId);
  }
  return DEFAULT_SETTINGS;
}

export async function getFacilities(onlyPublished = true): Promise<FacilityItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getFacilitiesFromOrg(orgId, onlyPublished);
}

export async function getFeatures(onlyPublished = true): Promise<FeatureItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getFeaturesFromOrg(orgId, onlyPublished);
}

export async function getGallery(onlyPublished = true): Promise<GalleryItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getGalleryFromOrg(orgId, onlyPublished);
}

export async function getPrograms(onlyPublished = true): Promise<ProgramItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getProgramsFromOrg(orgId, onlyPublished);
}

export async function getTestimonials(onlyPublished = true): Promise<TestimonialItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getTestimonialsFromOrg(orgId, onlyPublished);
}