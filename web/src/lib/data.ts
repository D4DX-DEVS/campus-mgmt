import { getBrandingByCode, getOrgContext } from "./org";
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
  navItems?: { label: string; href: string; external?: boolean }[];
  /** Hero carousel images. Empty/undefined → default banners. */
  bannerImages?: string[];
  /** Per-section design variant id keyed by section key. */
  sectionDesigns?: Record<string, string>;
  /** Per-section design variant id for the dedicated list pages (facilities/programs/gallery). */
  pageDesigns?: Record<string, string>;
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
  schoolName: "Our School",
  tagline: "Excellence. Leadership. Success.",
  heroTitle: "Leading you toward excellence, leadership, and success.",
  heroSubtitle:
    "A future-ready school nurturing knowledge, discipline and confidence.",
  heroImageUrl: null,
  aboutTitle: "About Us",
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
  // Left empty so a school never shows numbers it did not enter
  statStudents: "",
  statTeachers: "",
  statYears: "",
  statAwards: "",
  sectionOrder: [],
  navItems: [],
  bannerImages: [],
  sectionDesigns: {},
  pageDesigns: {},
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
  async (orgId: string, orgName: string): Promise<SiteContent> => {
    const { WebsiteContent } = await import("@campus/shared");
    const doc = await WebsiteContent.findOne({ organizationId: orgId }).lean();
    if (!doc) return { ...DEFAULT_SETTINGS, schoolName: orgName };
    const d = doc as Record<string, unknown>;
    return {
      ...DEFAULT_SETTINGS,
      schoolName: (d.schoolName as string) || orgName,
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
        ? (d.navItems as { label: string; href: string; external?: boolean }[]).filter((n) => n && n.label && n.href)
        : [],
      bannerImages: Array.isArray(d.bannerImages)
        ? (d.bannerImages as string[]).filter(Boolean)
        : [],
      sectionDesigns:
        d.sectionDesigns && typeof d.sectionDesigns === "object"
          ? (d.sectionDesigns as Record<string, string>)
          : {},
      pageDesigns:
        d.pageDesigns && typeof d.pageDesigns === "object"
          ? (d.pageDesigns as Record<string, string>)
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

// ---- Server-side pagination -------------------------------------------------
// Page-by-page (lazy) loading for the public list pages, mirroring the admin
// panel: a slice of `pageSize` rows + the total count for Prev/Next controls.

/** A single page of results plus the totals needed for pagination controls. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Default rows per page for the public website list pages. */
export const FACILITIES_PAGE_SIZE = 10;
export const PROGRAMS_PAGE_SIZE = 10;
export const GALLERY_PAGE_SIZE = 10;

/** Programs date filter (a per-page "filter option"). */
export type ProgramsWhen = "all" | "upcoming" | "past";

function emptyPage<T>(page: number, pageSize: number): Paged<T> {
  return { items: [], total: 0, page, pageSize, totalPages: 0 };
}

const getFacilitiesPageFromOrg = unstable_cache(
  async (
    orgId: string,
    page: number,
    pageSize: number,
    onlyPublished: boolean
  ): Promise<{ items: FacilityItem[]; total: number }> => {
    const { WebsiteFacility, connectToDatabase } = await import("@campus/shared");
    await connectToDatabase();
    const orgObjectId = new WebsiteFacility.base.Types.ObjectId(orgId);
    const query: Record<string, unknown> = { organizationId: orgObjectId };
    if (onlyPublished) query.published = true;
    const ids = await WebsiteFacility.find(query).select({ _id: 1 }).lean();
    const total = ids.length;
    const docs = await WebsiteFacility.find(query)
      .sort({ order: 1, createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean();
    return {
      total,
      items: docs.map((d) => {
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
      }),
    };
  },
  ["web-facilities-page"],
  cacheOpts
);

const getProgramsPageFromOrg = unstable_cache(
  async (
    orgId: string,
    page: number,
    pageSize: number,
    when: ProgramsWhen,
    onlyPublished: boolean
  ): Promise<{ items: ProgramItem[]; total: number }> => {
    const { WebsiteProgram, connectToDatabase } = await import("@campus/shared");
    await connectToDatabase();
    const orgObjectId = new WebsiteProgram.base.Types.ObjectId(orgId);
    const query: Record<string, unknown> = { organizationId: orgObjectId };
    if (onlyPublished) query.published = true;
    if (when === "upcoming") {
      const now = new Date();
      query.$or = [{ date: { $gte: now } }, { date: null }, { date: { $exists: false } }];
    } else if (when === "past") {
      query.date = { $lt: new Date(), $ne: null };
    }
    const ids = await WebsiteProgram.find(query).select({ _id: 1 }).lean();
    const total = ids.length;
    const docs = await WebsiteProgram.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean();
    return {
      total,
      items: docs.map((d) => {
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
      }),
    };
  },
  ["web-programs-page"],
  cacheOpts
);

const getGalleryPageFromOrg = unstable_cache(
  async (
    orgId: string,
    page: number,
    pageSize: number,
    category: string | null,
    onlyPublished: boolean
  ): Promise<{ items: GalleryItem[]; total: number }> => {
    const { WebsiteGallery, connectToDatabase } = await import("@campus/shared");
    await connectToDatabase();
    const orgObjectId = new WebsiteGallery.base.Types.ObjectId(orgId);
    const query: Record<string, unknown> = { organizationId: orgObjectId };
    if (onlyPublished) query.published = true;
    if (category) query.category = category;
    const ids = await WebsiteGallery.find(query).select({ _id: 1 }).lean();
    const total = ids.length;
    const docs = await WebsiteGallery.find(query)
      .sort({ order: 1, createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean();
    return {
      total,
      items: docs.map((d) => {
        const x = d as Record<string, unknown>;
        return {
          id: String(x._id),
          title: (x.title as string) ?? "",
          category: (x.category as string) ?? "Campus",
          imageUrl: (x.imageUrl as string) ?? "",
          order: (x.order as number) ?? 0,
          published: (x.published as boolean) ?? true,
        };
      }),
    };
  },
  ["web-gallery-page"],
  cacheOpts
);

const getGalleryCategoriesFromOrg = unstable_cache(
  async (orgId: string, onlyPublished: boolean): Promise<string[]> => {
    const { WebsiteGallery, connectToDatabase } = await import("@campus/shared");
    await connectToDatabase();
    const orgObjectId = new WebsiteGallery.base.Types.ObjectId(orgId);
    const query: Record<string, unknown> = { organizationId: orgObjectId };
    if (onlyPublished) query.published = true;
    const docs = await WebsiteGallery.find(query).select({ category: 1 }).lean();
    const cats = Array.from(
      new Set(
        docs
          .map((d) => (d as Record<string, unknown>).category as string)
          .filter(Boolean)
      )
    );
    return cats.sort();
  },
  ["web-gallery-categories"],
  cacheOpts
);

// ---- Public API -------------------------------------------------------------

/** Returns the org's settings from Mongo, or defaults when no org/content. */
export async function getSiteSettings(): Promise<SiteContent> {
  const orgId = await resolveOrgId();
  if (orgId) {
    const { branding } = await getOrgContext();
    return getSettingsFromOrg(orgId, branding.name);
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

// ---- Custom pages -----------------------------------------------------------

export interface PageSegmentItem {
  id: string;
  type: "html" | "section" | "form";
  title?: string;
  html?: string;
  sectionKey?: string;
  formSlug?: string;
  visible: boolean;
}

export interface PageItem {
  title: string;
  slug: string;
  content: string;
  segments: PageSegmentItem[];
  isSystem: boolean;
  published: boolean;
}

const getPagesFromOrg = unstable_cache(
  async (orgId: string): Promise<PageItem[]> => {
    const { WebsitePage } = await import("@campus/shared");
    const docs = await WebsitePage.find({ organizationId: orgId })
      .sort({ order: 1, createdAt: 1 })
      .lean();
    return docs.map((d) => {
      const x = d as Record<string, unknown>;
      const rawSegs = Array.isArray(x.segments) ? (x.segments as Record<string, unknown>[]) : [];
      return {
        title: (x.title as string) ?? "",
        slug: (x.slug as string) ?? "",
        content: (x.content as string) ?? "",
        isSystem: x.isSystem === true,
        segments: rawSegs
          .filter((s) => s.visible !== false)
          .map((s) => ({
            id: (s.id as string) ?? "",
            type:
              s.type === "section"
                ? "section"
                : s.type === "form"
                ? "form"
                : "html",
            title: (s.title as string) ?? "",
            html: (s.html as string) ?? "",
            sectionKey: (s.sectionKey as string) ?? "",
            formSlug: (s.formSlug as string) ?? "",
            visible: s.visible !== false,
          })) as PageSegmentItem[],
        published: x.published !== false,
      };
    });
  },
  ["web-pages-all"],
  cacheOpts
);

/** All published custom pages for the active org. */
export async function getPages(): Promise<PageItem[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return (await getPagesFromOrg(orgId)).filter((p) => p.published);
}

/** A built-in page (About, Facilities, …) as saved in the admin, hidden or not. */
export async function getSystemPage(slug: string): Promise<PageItem | null> {
  const orgId = await resolveOrgId();
  if (!orgId) return null;
  const pages = await getPagesFromOrg(orgId);
  return pages.find((p) => p.isSystem && p.slug === slug) ?? null;
}

/** Links to the built-in pages the admin has hidden, e.g. ["/gallery"]. */
export async function getHiddenLinks(): Promise<string[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  const pages = await getPagesFromOrg(orgId);
  return pages.filter((p) => p.isSystem && !p.published && p.slug !== "home").map((p) => `/${p.slug}`);
}

/** A single published page by slug, or null. */
export async function getPageBySlug(slug: string): Promise<PageItem | null> {
  const pages = await getPages();
  return pages.find((p) => p.slug === slug) ?? null;
}

export interface PublicFormData {
  slug: string;
  title: string;
  description: string;
  submitButtonText: string;
  successMessage: string;
  fields: {
    key: string;
    label: string;
    type: string;
    required: boolean;
    placeholder?: string;
    helpText?: string;
    options: { label: string; value: string }[];
  }[];
}

const getFormFromOrg = unstable_cache(
  async (orgId: string, slug: string): Promise<PublicFormData | null> => {
    const { Form } = await import("@campus/shared");
    const form = (await Form.findOne({
      organizationId: orgId,
      slug: slug.toLowerCase(),
      status: "published",
    }).lean()) as Record<string, unknown> | null;
    if (!form) return null;
    const rawFields = Array.isArray(form.fields)
      ? (form.fields as Record<string, unknown>[])
      : [];
    return {
      slug: (form.slug as string) ?? slug,
      title: (form.title as string) ?? "",
      description: (form.description as string) ?? "",
      submitButtonText: (form.submitButtonText as string) || "Submit",
      successMessage:
        (form.successMessage as string) ||
        "Thank you! Your response has been recorded.",
      fields: rawFields
        .slice()
        .sort(
          (a, b) =>
            ((a.order as number) ?? 0) - ((b.order as number) ?? 0)
        )
        .map((f) => ({
          key: (f.key as string) ?? "",
          label: (f.label as string) ?? "",
          type: (f.type as string) ?? "text",
          required: f.required === true,
          placeholder: (f.placeholder as string) ?? "",
          helpText: (f.helpText as string) ?? "",
          options: Array.isArray(f.options)
            ? (f.options as Record<string, unknown>[]).map((o) => ({
                label: (o.label as string) ?? "",
                value: (o.value as string) ?? "",
              }))
            : [],
        })),
    };
  },
  ["web-form"],
  cacheOpts
);

/** A single published form by slug for embedding in a page, or null. */
export async function getFormBySlug(
  slug: string
): Promise<PublicFormData | null> {
  const orgId = await resolveOrgId();
  if (!orgId || !slug) return null;
  return getFormFromOrg(orgId, slug);
}

// ---- Paginated public getters (server-side, page-by-page) -------------------

function buildPage<T>(
  res: { items: T[]; total: number },
  page: number,
  pageSize: number
): Paged<T> {
  return {
    items: res.items,
    total: res.total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(res.total / pageSize)),
  };
}

export async function getFacilitiesPage(
  page = 1,
  pageSize = FACILITIES_PAGE_SIZE,
  onlyPublished = true
): Promise<Paged<FacilityItem>> {
  const orgId = await resolveOrgId();
  if (!orgId) return emptyPage<FacilityItem>(page, pageSize);
  const res = await getFacilitiesPageFromOrg(orgId, page, pageSize, onlyPublished);
  return buildPage(res, page, pageSize);
}

export async function getProgramsPage(
  page = 1,
  pageSize = PROGRAMS_PAGE_SIZE,
  when: ProgramsWhen = "all",
  onlyPublished = true
): Promise<Paged<ProgramItem>> {
  const orgId = await resolveOrgId();
  if (!orgId) return emptyPage<ProgramItem>(page, pageSize);
  const res = await getProgramsPageFromOrg(orgId, page, pageSize, when, onlyPublished);
  return buildPage(res, page, pageSize);
}

export async function getGalleryPage(
  page = 1,
  pageSize = GALLERY_PAGE_SIZE,
  category: string | null = null,
  onlyPublished = true
): Promise<Paged<GalleryItem>> {
  const orgId = await resolveOrgId();
  if (!orgId) return emptyPage<GalleryItem>(page, pageSize);
  const res = await getGalleryPageFromOrg(orgId, page, pageSize, category, onlyPublished);
  return buildPage(res, page, pageSize);
}

export async function getGalleryCategories(onlyPublished = true): Promise<string[]> {
  const orgId = await resolveOrgId();
  if (!orgId) return [];
  return getGalleryCategoriesFromOrg(orgId, onlyPublished);
}

// ---- Preview-by-org-code (admin design previews) ----------------------------
// Resolves an organization directly by its `code` so the admin panel can render
// an isolated live preview of any org it manages, independent of the request
// Host. Only public website content is exposed (no PII).

const resolveOrgIdByCode = unstable_cache(
  async (code: string): Promise<string | null> => {
    const { Organization, connectToDatabase } = await import("@campus/shared");
    await connectToDatabase();
    const org = await Organization.findOne({ code: code.toUpperCase() })
      .select({ _id: 1 })
      .lean();
    return org ? String((org as Record<string, unknown>)._id) : null;
  },
  ["web-org-id-by-code"],
  { revalidate: 60, tags: [WEBSITE_CONTENT_TAG] }
);

export interface PreviewBundle {
  settings: SiteContent;
  facilities: FacilityItem[];
  features: FeatureItem[];
  programs: ProgramItem[];
  gallery: GalleryItem[];
  testimonials: TestimonialItem[];
}

/** Resolve an org by code and return everything needed to render a live preview. */
export async function getPreviewBundle(code: string): Promise<PreviewBundle | null> {
  if (!process.env.MONGODB_URI || !code) return null;
  let orgId: string | null = null;
  try {
    orgId = await resolveOrgIdByCode(code);
  } catch {
    return null;
  }
  if (!orgId) return null;
  const branding = await getBrandingByCode(code);
  const [settings, facilities, features, programs, gallery, testimonials] = await Promise.all([
    getSettingsFromOrg(orgId, branding?.name || "Our School"),
    getFacilitiesFromOrg(orgId, true),
    getFeaturesFromOrg(orgId, true),
    getProgramsFromOrg(orgId, true),
    getGalleryFromOrg(orgId, true),
    getTestimonialsFromOrg(orgId, true),
  ]);
  return { settings, facilities, features, programs, gallery, testimonials };
}