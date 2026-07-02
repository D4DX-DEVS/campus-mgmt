import express from 'express';
import mongoose from 'mongoose';
import Joi from 'joi';
import sanitizeHtml from 'sanitize-html';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { WebsiteContent } from '../models/WebsiteContent';
import { WebsitePage } from '../models/WebsitePage';
import {
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGallery,
  WebsiteTestimonial,
} from '../models/WebsiteSections';
import { ContactMessage } from '../models/ContactMessage';
import { revalidateWebsite } from '../utils/revalidateWebsite';

/**
 * Admin CRUD for the public marketing website content, scoped per organization.
 * Powers the "Website" CMS section in the Campus Management admin (front/).
 * The public site (web/) reads the same collections through @campus/shared.
 */
const router = express.Router();
router.use(authenticate);

const MANAGE_ROLES = ['platform_admin', 'org_admin'];

/** Resolve the organization the request targets, honoring platform_admin overrides. */
function getTargetOrgId(req: AuthenticatedRequest): mongoose.Types.ObjectId | null {
  let raw: any;
  if (req.user!.role === 'platform_admin') {
    raw = req.query.organizationId || req.body.organizationId || req.user!.organizationId;
  } else {
    raw = req.user!.organizationId;
  }
  if (!raw) return null;
  if (raw instanceof mongoose.Types.ObjectId) return raw;
  if (typeof raw === 'string' && mongoose.Types.ObjectId.isValid(raw)) {
    return new mongoose.Types.ObjectId(raw);
  }
  return null;
}

function requireManage(req: AuthenticatedRequest, res: express.Response): boolean {
  if (!MANAGE_ROLES.includes(req.user!.role)) {
    res.status(403).json({ success: false, message: 'Not authorized to manage website content' });
    return false;
  }
  return true;
}

// ─── Site content (singleton per org) ────────────────────────────────────
const contentSchema = Joi.object({
  organizationId: Joi.string().optional(),
  schoolName: Joi.string().allow('').max(200),
  tagline: Joi.string().allow('').max(300),
  heroTitle: Joi.string().allow('').max(300),
  heroSubtitle: Joi.string().allow('').max(500),
  heroImageUrl: Joi.string().allow('').max(1000),
  aboutTitle: Joi.string().allow('').max(200),
  aboutBody: Joi.string().allow('').max(20000),
  visionBody: Joi.string().allow('').max(20000),
  missionBody: Joi.string().allow('').max(20000),
  address: Joi.string().allow('').max(1000),
  phone: Joi.string().allow('').max(100),
  email: Joi.string().allow('').max(200),
  whatsapp: Joi.string().allow('').max(100),
  mapEmbed: Joi.string().allow('').max(5000),
  facebook: Joi.string().allow('').max(500),
  instagram: Joi.string().allow('').max(500),
  youtube: Joi.string().allow('').max(500),
  twitter: Joi.string().allow('').max(500),
  statStudents: Joi.string().allow('').max(50),
  statTeachers: Joi.string().allow('').max(50),
  statYears: Joi.string().allow('').max(50),
  statAwards: Joi.string().allow('').max(50),
  sectionOrder: Joi.array().items(Joi.string()).optional(),
  navItems: Joi.array()
    .items(
      Joi.object({
        label: Joi.string().allow('').max(60),
        href: Joi.string().allow('').max(300),
        external: Joi.boolean().default(false),
      })
    )
    .optional(),
  bannerImages: Joi.array().items(Joi.string().allow('').max(1000)).optional(),
  sectionDesigns: Joi.object()
    .pattern(Joi.string(), Joi.string().allow('').max(60))
    .optional(),
  pageDesigns: Joi.object()
    .pattern(Joi.string(), Joi.string().allow('').max(60))
    .optional(),
}).min(1);

router.get('/content', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    let doc = await WebsiteContent.findOne({ organizationId: orgId });
    if (!doc) doc = await WebsiteContent.create({ organizationId: orgId });
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/content', validate(contentSchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const { organizationId, ...update } = req.body;
    const doc = await WebsiteContent.findOneAndUpdate(
      { organizationId: orgId },
      { $set: update },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    revalidateWebsite('website-content');
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Generic section CRUD factory ─────────────────────────────────────────
type SectionModel =
  | typeof WebsiteFacility
  | typeof WebsiteFeature
  | typeof WebsiteProgram
  | typeof WebsiteGallery
  | typeof WebsiteTestimonial;

function registerSection(
  path: string,
  Model: SectionModel,
  bodySchema: Joi.ObjectSchema,
  sort: Record<string, 1 | -1>,
  searchFields: string[] = ['title']
) {
  // LIST — supports ?search= / ?page= / ?limit= (default capped at 500)
  router.get(`/${path}`, async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = getTargetOrgId(req);
      if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });

      const filter: any = { organizationId: orgId };
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      if (search) {
        const rx = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
        filter.$or = searchFields.map((f) => ({ [f]: rx }));
      }

      const limit = Math.min(Math.max(parseInt(String(req.query.limit), 10) || 500, 1), 500);
      const page = Math.max(parseInt(String(req.query.page), 10) || 1, 1);

      const [docs, total] = await Promise.all([
        (Model as any).find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
        (Model as any).countDocuments(filter),
      ]);
      return res.json({ success: true, data: docs, pagination: { page, limit, total } });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  });

  // CREATE
  router.post(`/${path}`, validate(bodySchema), async (req: AuthenticatedRequest, res) => {
    try {
      if (!requireManage(req, res)) return;
      const orgId = getTargetOrgId(req);
      if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
      const { organizationId, ...data } = req.body;
      const doc = await (Model as any).create({ ...data, organizationId: orgId });
      revalidateWebsite('website-content');
      return res.status(201).json({ success: true, data: doc });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  });

  // UPDATE
  router.put(`/${path}/:id`, validate(bodySchema), async (req: AuthenticatedRequest, res) => {
    try {
      if (!requireManage(req, res)) return;
      const orgId = getTargetOrgId(req);
      if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid id' });
      }
      const { organizationId, ...data } = req.body;
      const doc = await (Model as any).findOneAndUpdate(
        { _id: req.params.id, organizationId: orgId },
        { $set: data },
        { new: true }
      );
      if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
      revalidateWebsite('website-content');
      return res.json({ success: true, data: doc });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  });

  // DELETE
  router.delete(`/${path}/:id`, async (req: AuthenticatedRequest, res) => {
    try {
      if (!requireManage(req, res)) return;
      const orgId = getTargetOrgId(req);
      if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ success: false, message: 'Invalid id' });
      }
      const doc = await (Model as any).findOneAndDelete({ _id: req.params.id, organizationId: orgId });
      if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
      revalidateWebsite('website-content');
      return res.json({ success: true, message: 'Deleted' });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  });
}

const facilitySchema = Joi.object({
  organizationId: Joi.string().optional(),
  title: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow('').max(5000),
  imageUrl: Joi.string().allow('').max(1000),
  icon: Joi.string().allow('').max(100),
  order: Joi.number().integer().default(0),
  published: Joi.boolean().default(true),
});

const featureSchema = Joi.object({
  organizationId: Joi.string().optional(),
  title: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow('').max(5000),
  icon: Joi.string().allow('').max(100),
  order: Joi.number().integer().default(0),
  published: Joi.boolean().default(true),
});

const programSchema = Joi.object({
  organizationId: Joi.string().optional(),
  title: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow('').max(5000),
  date: Joi.date().iso().allow(null),
  location: Joi.string().allow('').max(300),
  imageUrl: Joi.string().allow('').max(1000),
  published: Joi.boolean().default(true),
});

const gallerySchema = Joi.object({
  organizationId: Joi.string().optional(),
  title: Joi.string().allow('').max(200),
  category: Joi.string().allow('').max(100),
  imageUrl: Joi.string().min(1).max(1000).required(),
  order: Joi.number().integer().default(0),
  published: Joi.boolean().default(true),
});

const testimonialSchema = Joi.object({
  organizationId: Joi.string().optional(),
  name: Joi.string().min(1).max(200).required(),
  role: Joi.string().allow('').max(200),
  message: Joi.string().allow('').max(5000),
  imageUrl: Joi.string().allow('').max(1000),
  rating: Joi.number().min(0).max(5).allow(null),
  order: Joi.number().integer().default(0),
  published: Joi.boolean().default(true),
});

registerSection('facilities', WebsiteFacility, facilitySchema, { order: 1, createdAt: 1 }, ['title', 'description']);
registerSection('features', WebsiteFeature, featureSchema, { order: 1, createdAt: 1 }, ['title', 'description']);
registerSection('programs', WebsiteProgram, programSchema, { date: 1, createdAt: -1 }, ['title', 'description', 'location']);
registerSection('gallery', WebsiteGallery, gallerySchema, { order: 1, createdAt: -1 }, ['title', 'category']);
registerSection('testimonials', WebsiteTestimonial, testimonialSchema, { order: 1, createdAt: -1 }, ['name', 'role', 'message']);

// ─── Custom pages (HTML content) ──────────────────────────────────────────
const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat([
    'img', 'h1', 'h2', 'figure', 'figcaption', 'iframe', 'span', 'u', 's',
  ]),
  allowedAttributes: {
    '*': ['style', 'class', 'align'],
    a: ['href', 'name', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder'],
  },
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com', 'www.google.com'],
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  transformTags: {
    // Force external links to open safely in a new tab.
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, false),
  },
};

function slugify(input: string): string {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const segmentSchema = Joi.object({
  id: Joi.string().required(),
  type: Joi.string().valid('html', 'section', 'form').default('html'),
  title: Joi.string().allow('').max(200).default(''),
  html: Joi.string().allow('').max(100000).default(''),
  sectionKey: Joi.string().allow('').max(60).default(''),
  formSlug: Joi.string().allow('').max(80).default(''),
  design: Joi.string().allow('').max(60).default(''),
  visible: Joi.boolean().default(true),
});

const pageSchema = Joi.object({
  organizationId: Joi.string().optional(),
  title: Joi.string().min(1).max(200).required(),
  slug: Joi.string().allow('').max(200),
  content: Joi.string().allow('').max(100000),
  segments: Joi.array().items(segmentSchema).default([]),
  published: Joi.boolean().default(true),
  order: Joi.number().integer().default(0),
});

// The six default pages every site has. Seeded lazily so the admin can manage
// their segments alongside custom pages.
const SYSTEM_PAGES: { title: string; slug: string; sectionKey: string }[] = [
  { title: 'Home', slug: 'home', sectionKey: 'home' },
  { title: 'About', slug: 'about', sectionKey: 'about' },
  { title: 'Facilities', slug: 'facilities', sectionKey: 'facilities' },
  { title: 'Programs', slug: 'programs', sectionKey: 'programs' },
  { title: 'Gallery', slug: 'gallery', sectionKey: 'gallery' },
  { title: 'Contact', slug: 'contact', sectionKey: 'contact' },
];

async function ensureSystemPages(orgId: any) {
  const existing = await WebsitePage.find({ organizationId: orgId, isSystem: true }).select('slug');
  const have = new Set(existing.map((d) => d.slug));
  const missing = SYSTEM_PAGES.filter((p) => !have.has(p.slug));
  if (missing.length === 0) return;
  await WebsitePage.insertMany(
    missing.map((p, i) => ({
      organizationId: orgId,
      title: p.title,
      slug: p.slug,
      isSystem: true,
      published: true,
      order: i,
      segments: [{ id: `seed-${p.sectionKey}`, type: 'section', sectionKey: p.sectionKey, visible: true, title: p.title }],
    })),
    { ordered: false }
  ).catch(() => {/* ignore duplicate-key races */});
}

function sanitizeSegments(segments: any[]): any[] {
  if (!Array.isArray(segments)) return [];
  const allowed = new Set(['html', 'section', 'form']);
  return segments.map((s) => {
    const type = allowed.has(s.type) ? s.type : 'html';
    return {
      id: String(s.id),
      type,
      title: String(s.title || ''),
      html: type === 'html' ? sanitizeHtml(String(s.html || ''), SANITIZE_OPTIONS) : '',
      sectionKey: type === 'section' ? String(s.sectionKey || '') : '',
      formSlug: type === 'form' ? String(s.formSlug || '').toLowerCase().trim() : '',
      design: String(s.design || ''),
      visible: s.visible !== false,
    };
  });
}

// LIST
router.get('/pages', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    await ensureSystemPages(orgId);
    const docs = await WebsitePage.find({ organizationId: orgId }).sort({ order: 1, createdAt: 1 });
    return res.json({ success: true, data: docs });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// CREATE
router.post('/pages', validate(pageSchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const slug = slugify(req.body.slug || req.body.title);
    if (!slug) return res.status(400).json({ success: false, message: 'A valid slug or title is required' });
    const exists = await WebsitePage.findOne({ organizationId: orgId, slug });
    if (exists) return res.status(409).json({ success: false, message: 'A page with this slug already exists' });
    const doc = await WebsitePage.create({
      organizationId: orgId,
      title: req.body.title,
      slug,
      content: sanitizeHtml(req.body.content || '', SANITIZE_OPTIONS),
      segments: sanitizeSegments(req.body.segments || []),
      published: req.body.published !== false,
      order: req.body.order ?? 0,
    });
    revalidateWebsite('website-content');
    return res.status(201).json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// UPDATE
router.put('/pages/:id', validate(pageSchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const slug = slugify(req.body.slug || req.body.title);
    if (!slug) return res.status(400).json({ success: false, message: 'A valid slug or title is required' });
    const clash = await WebsitePage.findOne({ organizationId: orgId, slug, _id: { $ne: req.params.id } });
    if (clash) return res.status(409).json({ success: false, message: 'A page with this slug already exists' });
    const existing = await WebsitePage.findOne({ _id: req.params.id, organizationId: orgId });
    if (!existing) return res.status(404).json({ success: false, message: 'Not found' });
    // System pages keep their original slug; only their segments/visibility are editable.
    const setFields: any = {
      title: req.body.title,
      content: sanitizeHtml(req.body.content || '', SANITIZE_OPTIONS),
      segments: sanitizeSegments(req.body.segments || []),
      published: req.body.published !== false,
      order: req.body.order ?? 0,
    };
    if (!existing.isSystem) setFields.slug = slug;
    const doc = await WebsitePage.findOneAndUpdate(
      { _id: req.params.id, organizationId: orgId },
      { $set: setFields },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    revalidateWebsite('website-content');
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE
router.delete('/pages/:id', async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const target = await WebsitePage.findOne({ _id: req.params.id, organizationId: orgId });
    if (!target) return res.status(404).json({ success: false, message: 'Not found' });
    if (target.isSystem) {
      return res.status(400).json({ success: false, message: 'Default pages cannot be deleted. You can hide them instead.' });
    }
    const doc = await WebsitePage.findOneAndDelete({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    revalidateWebsite('website-content');
    return res.json({ success: true, message: 'Deleted' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Contact messages (leads) ─────────────────────────────────────────────
router.get('/messages', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const filter: any = { organizationId: orgId };
    if (req.query.read === 'true') filter.read = true;
    if (req.query.read === 'false') filter.read = false;
    const docs = await ContactMessage.find(filter).sort({ createdAt: -1 }).limit(500);
    return res.json({ success: true, data: docs });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/messages/:id/read', async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const read = req.body?.read !== false;
    const doc = await ContactMessage.findOneAndUpdate(
      { _id: req.params.id, organizationId: orgId },
      { $set: { read } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/messages/:id', async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const doc = await ContactMessage.findOneAndDelete({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, message: 'Deleted' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
