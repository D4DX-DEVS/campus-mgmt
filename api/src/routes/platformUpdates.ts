import express from 'express';
import { Types } from 'mongoose';
import Joi from 'joi';
import { PlatformUpdate } from '../models/PlatformUpdate';
import { authenticate } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';

const router = express.Router();
router.use(authenticate);

// Roles allowed to VIEW platform/product updates (admins only).
const ADMIN_ROLES = ['platform_admin', 'org_admin', 'branch_admin'];

const createSchema = Joi.object({
  title: Joi.string().min(3).max(200).required(),
  body: Joi.string().min(3).max(8000).required(),
  version: Joi.string().max(40).allow('', null),
  tag: Joi.string().valid('feature', 'improvement', 'fix', 'announcement').default('feature'),
  isPublished: Joi.boolean().default(true),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(20),
  tag: Joi.string().valid('feature', 'improvement', 'fix', 'announcement').allow(''),
});

function isAdmin(req: AuthenticatedRequest): boolean {
  return ADMIN_ROLES.includes(req.user!.role);
}

// ─── LIST (admins) ───────────────────────────────────────────────────
router.get('/', validateQuery(querySchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!isAdmin(req)) return res.json({ success: true, data: [], pagination: { page: 1, limit: 0, total: 0, pages: 1 } });

    const { page = 1, limit = 20, tag } = req.query as any;
    const isPlatform = req.user!.role === 'platform_admin';

    // Platform admin sees drafts too; other admins only published.
    const filter: any = isPlatform ? {} : { isPublished: true };
    if (tag) filter.tag = tag;

    const skip = (Number(page) - 1) * Number(limit);
    const [updates, total] = await Promise.all([
      PlatformUpdate.find(filter).sort({ publishedAt: -1, createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
      PlatformUpdate.countDocuments(filter),
    ]);

    const data = updates.map((u: any) => ({
      ...u,
      isRead: (u.readBy || []).some((id: any) => id.toString() === req.user!._id.toString()),
      readBy: undefined,
    }));

    res.json({ success: true, data, pagination: { page: Number(page), limit: Number(limit), total, pages: Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1 } });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── UNREAD COUNT (admins) ───────────────────────────────────────────
router.get('/unread-count', async (req: AuthenticatedRequest, res) => {
  try {
    if (!isAdmin(req)) return res.json({ success: true, data: { count: 0 } });
    const userId = new Types.ObjectId(req.user!._id);
    const count = await PlatformUpdate.countDocuments({ isPublished: true, readBy: { $ne: userId } });
    res.json({ success: true, data: { count } });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── MARK AS READ ────────────────────────────────────────────────────
router.put('/:id/read', async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });
    await PlatformUpdate.findByIdAndUpdate(id, { $addToSet: { readBy: new Types.ObjectId(req.user!._id) } });
    res.json({ success: true, message: 'Marked as read' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── MARK ALL AS READ ────────────────────────────────────────────────
router.put('/read-all', async (req: AuthenticatedRequest, res) => {
  try {
    const userId = new Types.ObjectId(req.user!._id);
    await PlatformUpdate.updateMany({ isPublished: true, readBy: { $ne: userId } }, { $addToSet: { readBy: userId } });
    res.json({ success: true, message: 'All marked as read' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── CREATE (platform_admin only) ────────────────────────────────────
router.post('/', validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== 'platform_admin') {
      return res.status(403).json({ success: false, message: 'Only the platform administrator can publish product updates' });
    }
    const update = await PlatformUpdate.create({
      title: req.body.title,
      body: req.body.body,
      version: req.body.version || undefined,
      tag: req.body.tag,
      isPublished: req.body.isPublished !== false,
      publishedAt: new Date(),
      readBy: [],
      createdBy: new Types.ObjectId(req.user!._id),
      createdByName: req.user!.name,
    });
    res.status(201).json({ success: true, message: 'Product update published', data: update });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── UPDATE (platform_admin only) ────────────────────────────────────
router.put('/:id', validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== 'platform_admin') {
      return res.status(403).json({ success: false, message: 'Only the platform administrator can edit product updates' });
    }
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });
    const update = await PlatformUpdate.findById(id);
    if (!update) return res.status(404).json({ success: false, message: 'Not found' });

    update.title = req.body.title;
    update.body = req.body.body;
    update.version = req.body.version || undefined;
    update.tag = req.body.tag;
    update.isPublished = req.body.isPublished !== false;
    await update.save();
    res.json({ success: true, message: 'Product update saved', data: update });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ─── DELETE (platform_admin only) ────────────────────────────────────
router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== 'platform_admin') {
      return res.status(403).json({ success: false, message: 'Only the platform administrator can delete product updates' });
    }
    const { id } = req.params;
    if (!Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'The provided ID is not valid.' });
    await PlatformUpdate.findByIdAndDelete(id);
    res.json({ success: true, message: 'Product update deleted' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
