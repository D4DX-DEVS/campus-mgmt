import express from 'express';
import mongoose from 'mongoose';
import Joi from 'joi';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { MakerProject, MAKER_KINDS } from '../models/MakerProject';

/**
 * Org-scoped saved Design Studio projects (drafts + finished work). A project
 * is the full serialized state of one certificate / ID card / letter / etc so
 * the admin team can re-open and edit past work. Authenticated; writes limited
 * to platform_admin / org_admin. The list omits the heavy `state` blob and
 * returns thumbnails only, so the recent-projects grid stays light.
 */
const router = express.Router();
router.use(authenticate);

const MANAGE_ROLES = ['platform_admin', 'org_admin'];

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
    res.status(403).json({ success: false, message: 'Not authorized to manage maker projects' });
    return false;
  }
  return true;
}

const bodySchema = Joi.object({
  organizationId: Joi.string().optional(),
  maker: Joi.string().valid(...MAKER_KINDS).required(),
  name: Joi.string().min(1).max(160).required(),
  status: Joi.string().valid('draft', 'saved').default('draft'),
  state: Joi.object().unknown(true).default({}),
  thumbnail: Joi.string().allow('').optional(),
});

// LIST (optionally filtered by maker) — omits the heavy `state` blob.
router.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const filter: any = { organizationId: orgId };
    if (req.query.maker && MAKER_KINDS.includes(req.query.maker as any)) {
      filter.maker = req.query.maker;
    }
    if (req.query.status === 'draft' || req.query.status === 'saved') {
      filter.status = req.query.status;
    }
    const docs = await MakerProject.find(filter)
      .select('-state')
      .sort({ updatedAt: -1 })
      .limit(60);
    return res.json({ success: true, data: docs });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET one (full state, for re-opening)
router.get('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const doc = await MakerProject.findOne({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// CREATE
router.post('/', validate(bodySchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const { organizationId, ...data } = req.body;
    const doc = await MakerProject.create({ ...data, organizationId: orgId, createdBy: req.user!._id });
    return res.status(201).json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// UPDATE
router.put('/:id', validate(bodySchema), async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const { organizationId, ...data } = req.body;
    const doc = await MakerProject.findOneAndUpdate(
      { _id: req.params.id, organizationId: orgId },
      { $set: data },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, data: doc });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE
router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  try {
    if (!requireManage(req, res)) return;
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id' });
    }
    const doc = await MakerProject.findOneAndDelete({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, message: 'Deleted' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
