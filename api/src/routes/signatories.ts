import express from 'express';
import mongoose from 'mongoose';
import Joi from 'joi';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest } from '../types';
import { Signatory } from '../models/Signatory';

/**
 * Org-scoped signatory CRUD for the maker tools. Authenticated; writes limited
 * to platform_admin / org_admin. Signatures are uploaded via /api/upload/logo
 * and the returned URL is stored here.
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
    res.status(403).json({ success: false, message: 'Not authorized to manage signatories' });
    return false;
  }
  return true;
}

const bodySchema = Joi.object({
  organizationId: Joi.string().optional(),
  name: Joi.string().min(1).max(200).required(),
  designation: Joi.string().allow('').max(200),
  category: Joi.string().valid('teacher', 'principal', 'admin', 'manager', 'staff', 'authorised_signature').default('staff'),
  signatureUrl: Joi.string().allow('').max(1000),
  order: Joi.number().integer().default(0),
});

// LIST
router.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = getTargetOrgId(req);
    if (!orgId) return res.status(400).json({ success: false, message: 'organizationId required' });
    const filter: any = { organizationId: orgId };
    if (req.query.category) filter.category = req.query.category;
    const docs = await Signatory.find(filter).sort({ category: 1, order: 1, name: 1 }).limit(500);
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
    const doc = await Signatory.create({ ...data, organizationId: orgId });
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
    const doc = await Signatory.findOneAndUpdate(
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
    const doc = await Signatory.findOneAndDelete({ _id: req.params.id, organizationId: orgId });
    if (!doc) return res.status(404).json({ success: false, message: 'Not found' });
    return res.json({ success: true, message: 'Deleted' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
