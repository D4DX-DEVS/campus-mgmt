import express from 'express';
import Joi from 'joi';
import { InventoryItem } from '../models/InventoryItem';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

const CONDITIONS = ['new', 'good', 'fair', 'damaged'];
const STATUSES = ['in_stock', 'in_use', 'maintenance', 'disposed'];

const createSchema = Joi.object({
  name: Joi.string().min(2).max(160).required().trim(),
  code: Joi.string().optional().allow('').trim(),
  category: Joi.string().optional().allow('').trim(),
  quantity: Joi.number().min(0).default(1),
  unit: Joi.string().optional().allow('').trim(),
  location: Joi.string().optional().allow('').trim(),
  condition: Joi.string().valid(...CONDITIONS).default('good'),
  status: Joi.string().valid(...STATUSES).default('in_stock'),
  purchaseDate: Joi.date().optional().allow(null, ''),
  purchasePrice: Joi.number().min(0).optional().allow(null),
  supplier: Joi.string().optional().allow('').trim(),
  assignedTo: Joi.string().optional().allow('').trim(),
  notes: Joi.string().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const updateSchema = createSchema.fork(['name'], (s) => s.optional());

// GET /api/inventory
router.get('/', checkPermission('inventory', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.category) filter.category = req.query.category;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      filter.$or = [
        { name: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { code: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { supplier: { $regex: escapeRegex(req.query.search), $options: 'i' } }
      ];
    }
    const items = await InventoryItem.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, message: 'Inventory retrieved successfully', data: items } as ApiResponse);
  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading inventory.' } as ApiResponse);
  }
});

// POST /api/inventory
router.post('/', checkPermission('inventory', 'create'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) return res.status(400).json({ success: false, message: 'Branch is required.' } as ApiResponse);
    const item = await InventoryItem.create({ ...req.body, organizationId: orgBranch.organizationId, branchId: orgBranch.branchId });
    res.status(201).json({ success: true, message: 'Inventory item created successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Create inventory error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the item.' } as ApiResponse);
  }
});

// PUT /api/inventory/:id
router.put('/:id', checkPermission('inventory', 'update'), validate(updateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await InventoryItem.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' } as ApiResponse);
    res.json({ success: true, message: 'Inventory item updated successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Update inventory error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the item.' } as ApiResponse);
  }
});

// DELETE /api/inventory/:id
router.delete('/:id', checkPermission('inventory', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    const item = await InventoryItem.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Item not found.' } as ApiResponse);
    res.json({ success: true, message: 'Inventory item deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete inventory error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the item.' } as ApiResponse);
  }
});

export default router;
