import express from 'express';
import mongoose from 'mongoose';
import Joi from 'joi';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { NoticeTemplate } from '../models/NoticeTemplate';

/**
 * Org-scoped saved notice content templates for the Notice Board maker.
 * Authenticated; writes limited to platform_admin / org_admin. Replaces the
 * old per-browser localStorage templates so they're shared across devices.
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
    res.status(403).json({ success: false, message: 'Not authorized to manage notice templates' });
    return false;
  }
  return true;
}

const bodySchema = Joi.object({
  organizationId: Joi.string().optional(),
  name: Joi.string().min(1).max(120).required(),
  title: Joi.string().min(1).max(300).required(),
  body: Joi.string().min(1).max(10000).required(),
  category: Joi.string().allow('').max(80),
});

// LIST
router.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const docs = await NoticeTemplate.find({ organizationId: orgId }).sort({ name: 1 }).limit(200);
    return res.json({ success: true, data: docs });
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
    const doc = await NoticeTemplate.create({ ...data, organizationId: orgId, createdBy: req.user!._id });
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
    const doc = await NoticeTemplate.findOneAndUpdate(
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
    const doc = await NoticeTemplate.findOneAndDelete({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, message: 'Deleted' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
