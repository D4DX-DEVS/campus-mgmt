import express from 'express';
import mongoose from 'mongoose';
import Joi from 'joi';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { WebsiteContent } from '../models/WebsiteContent';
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
  sort: Record<string, 1 | -1>
) {
  // LIST
  router.get(`/${path}`, async (req: AuthenticatedRequest, res) => {
    try {
      const orgId = getTargetOrgId(req);
      if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
      const docs = await (Model as any).find({ organizationId: orgId }).sort(sort);
      return res.json({ success: true, data: docs });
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

registerSection('facilities', WebsiteFacility, facilitySchema, { order: 1, createdAt: 1 });
registerSection('features', WebsiteFeature, featureSchema, { order: 1, createdAt: 1 });
registerSection('programs', WebsiteProgram, programSchema, { date: 1, createdAt: -1 });
registerSection('gallery', WebsiteGallery, gallerySchema, { order: 1, createdAt: -1 });
registerSection('testimonials', WebsiteTestimonial, testimonialSchema, { order: 1, createdAt: -1 });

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
