import express from 'express';
import Joi from 'joi';
import mongoose from 'mongoose';
import { Form } from '../models/Form';
import { FormResponse } from '../models/FormResponse';
import { Admission } from '../models/Admission';
import { DomainMapping } from '../models/DomainMapping';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate, validateQuery } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse, QueryParams } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();
router.use(authenticate);

const FIELD_TYPES = ['text', 'textarea', 'email', 'phone', 'number', 'date', 'select', 'radio', 'checkbox', 'heading', 'paragraph'];
const PURPOSES = ['admission', 'enquiry', 'vacancy', 'event', 'general'];
const FORM_STATUSES = ['draft', 'published', 'closed'];
const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'converted', 'rejected', 'spam'];

const optionSchema = Joi.object({
  label: Joi.string().required().trim(),
  value: Joi.string().required().trim()
});

const fieldSchema = Joi.object({
  key: Joi.string().optional().allow('').trim(),
  label: Joi.string().required().trim(),
  type: Joi.string().valid(...FIELD_TYPES).default('text'),
  required: Joi.boolean().default(false),
  placeholder: Joi.string().optional().allow('').trim(),
  helpText: Joi.string().optional().allow('').trim(),
  options: Joi.array().items(optionSchema).default([]),
  order: Joi.number().default(0)
});

const createSchema = Joi.object({
  title: Joi.string().min(2).max(160).required().trim(),
  slug: Joi.string().optional().allow('').trim(),
  description: Joi.string().optional().allow('').trim(),
  purpose: Joi.string().valid(...PURPOSES).default('enquiry'),
  fields: Joi.array().items(fieldSchema).default([]),
  status: Joi.string().valid(...FORM_STATUSES).default('draft'),
  submitButtonText: Joi.string().optional().allow('').trim(),
  successMessage: Joi.string().optional().allow('').trim(),
  notifyEmail: Joi.string().email().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const updateSchema = Joi.object({
  title: Joi.string().min(2).max(160).optional().trim(),
  slug: Joi.string().optional().allow('').trim(),
  description: Joi.string().optional().allow('').trim(),
  purpose: Joi.string().valid(...PURPOSES).optional(),
  fields: Joi.array().items(fieldSchema).optional(),
  status: Joi.string().valid(...FORM_STATUSES).optional(),
  submitButtonText: Joi.string().optional().allow('').trim(),
  successMessage: Joi.string().optional().allow('').trim(),
  notifyEmail: Joi.string().email().optional().allow('').trim(),
  branchId: Joi.string().optional().allow('').trim()
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(50),
  search: Joi.string().optional().allow(''),
  status: Joi.string().valid(...FORM_STATUSES).optional(),
  purpose: Joi.string().valid(...PURPOSES).optional()
});

const responseQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(0).default(50),
  search: Joi.string().optional().allow(''),
  status: Joi.string().valid(...LEAD_STATUSES).optional()
});

const responseUpdateSchema = Joi.object({
  status: Joi.string().valid(...LEAD_STATUSES).optional(),
  assignedTo: Joi.string().optional().allow('').trim(),
  notes: Joi.string().optional().allow('').trim()
});

/** Slugify a title into a url-safe handle. */
function slugify(input: string): string {
  return (input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Ensure each field has a stable key; derive from label when missing. */
function normaliseFields(fields: any[]): any[] {
  const seen = new Set<string>();
  return (fields || []).map((f, idx) => {
    let key = (f.key || slugify(f.label) || `field_${idx + 1}`).replace(/-/g, '_');
    if (!key) key = `field_${idx + 1}`;
    let unique = key;
    let n = 2;
    while (seen.has(unique)) { unique = `${key}_${n++}`; }
    seen.add(unique);
    const isLayout = f.type === 'heading' || f.type === 'paragraph';
    return {
      key: unique,
      label: f.label,
      type: f.type || 'text',
      required: isLayout ? false : !!f.required,
      placeholder: f.placeholder || '',
      helpText: f.helpText || '',
      options: ['select', 'radio', 'checkbox'].includes(f.type) ? (f.options || []) : [],
      order: typeof f.order === 'number' ? f.order : idx
    };
  });
}

/** Resolve the org's primary public domain to build a shareable form URL. */
async function publicUrlFor(organizationId: any, slug: string): Promise<string> {
  try {
    const mapping = await DomainMapping.findOne({ organizationId, status: 'active' })
      .sort({ isPrimary: -1, createdAt: 1 })
      .select('domain')
      .lean();
    if (mapping?.domain) return `https://${mapping.domain}/forms/${slug}`;
  } catch { /* ignore */ }
  return `/forms/${slug}`;
}

// ─── Forms CRUD ──────────────────────────────────────────────────────────────

// GET /api/forms
router.get('/', checkPermission('admissions', 'read'), validateQuery(querySchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { page = 1, limit = 50, search = '', status = '', purpose = '' } = req.query as QueryParams & { purpose?: string };
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    delete filter.branchId; // forms are organisation-level
    if (search) {
      filter.$or = [
        { title: { $regex: escapeRegex(search), $options: 'i' } },
        { slug: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }
    if (status) filter.status = status;
    if (purpose) filter.purpose = purpose;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Form.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Form.countDocuments(filter)
    ]);

    res.json({
      success: true,
      message: 'Forms retrieved successfully',
      data: items,
      pagination: { page, limit, total, pages: limit > 0 ? Math.ceil(total / limit) : 1 }
    } as ApiResponse);
  } catch (error) {
    console.error('Get forms error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading forms.' } as ApiResponse);
  }
});

// GET /api/forms/:id
router.get('/:id', checkPermission('admissions', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    delete filter.branchId;
    const item = await Form.findOne(filter).lean();
    if (!item) return res.status(404).json({ success: false, message: 'Form not found.' } as ApiResponse);
    const publicUrl = await publicUrlFor(item.organizationId, item.slug);
    res.json({ success: true, message: 'Form retrieved successfully', data: { ...item, publicUrl } } as ApiResponse);
  } catch (error) {
    console.error('Get form error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the form.' } as ApiResponse);
  }
});

// POST /api/forms
router.post('/', checkPermission('admissions', 'create'), validate(createSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.organizationId) {
      return res.status(400).json({ success: false, message: 'An organization is required to create a form.' } as ApiResponse);
    }

    // Resolve a unique slug within the organisation.
    let base = slugify(req.body.slug || req.body.title) || 'form';
    let slug = base;
    let n = 2;
    while (await Form.findOne({ organizationId: orgBranch.organizationId, slug })) {
      slug = `${base}-${n++}`;
    }

    const item = await Form.create({
      ...req.body,
      slug,
      fields: normaliseFields(req.body.fields),
      submitButtonText: req.body.submitButtonText || 'Submit',
      successMessage: req.body.successMessage || 'Thank you! Your response has been recorded.',
      createdBy: req.user!.name,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId || null
    });
    const publicUrl = await publicUrlFor(item.organizationId, item.slug);
    res.status(201).json({ success: true, message: 'Form created successfully', data: { ...item.toObject(), publicUrl } } as ApiResponse);
  } catch (error) {
    console.error('Create form error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while creating the form.' } as ApiResponse);
  }
});

// PUT /api/forms/:id
router.put('/:id', checkPermission('admissions', 'update'), validate(updateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    delete filter.branchId;
    const form = await Form.findOne(filter);
    if (!form) return res.status(404).json({ success: false, message: 'Form not found.' } as ApiResponse);

    const update: any = { ...req.body };
    if (req.body.fields) update.fields = normaliseFields(req.body.fields);

    // If slug changed, keep it unique within the org.
    if (req.body.slug && slugify(req.body.slug) !== form.slug) {
      let base = slugify(req.body.slug) || form.slug;
      let slug = base;
      let n = 2;
      while (await Form.findOne({ organizationId: form.organizationId, slug, _id: { $ne: form._id } })) {
        slug = `${base}-${n++}`;
      }
      update.slug = slug;
    } else {
      delete update.slug;
    }

    Object.assign(form, update);
    await form.save();
    const publicUrl = await publicUrlFor(form.organizationId, form.slug);
    res.json({ success: true, message: 'Form updated successfully', data: { ...form.toObject(), publicUrl } } as ApiResponse);
  } catch (error) {
    console.error('Update form error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the form.' } as ApiResponse);
  }
});

// DELETE /api/forms/:id  (also removes its responses)
router.delete('/:id', checkPermission('admissions', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const filter: any = { _id: req.params.id };
    Object.assign(filter, getOrgBranchFilter(req));
    delete filter.branchId;
    const item = await Form.findOneAndDelete(filter);
    if (!item) return res.status(404).json({ success: false, message: 'Form not found.' } as ApiResponse);
    await FormResponse.deleteMany({ formId: item._id });
    res.json({ success: true, message: 'Form deleted successfully', data: { _id: item._id } } as ApiResponse);
  } catch (error) {
    console.error('Delete form error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the form.' } as ApiResponse);
  }
});

// ─── Responses (lead pipeline) ───────────────────────────────────────────────

// GET /api/forms/:id/responses
router.get('/:id/responses', checkPermission('admissions', 'read'), validateQuery(responseQuerySchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgFilter = getOrgBranchFilter(req);
    delete (orgFilter as any).branchId;
    const formFilter: any = { _id: req.params.id, ...orgFilter };
    const form = await Form.findOne(formFilter).lean();
    if (!form) return res.status(404).json({ success: false, message: 'Form not found.' } as ApiResponse);

    const { page = 1, limit = 50, search = '', status = '' } = req.query as QueryParams;
    const filter: any = { formId: form._id, ...orgFilter };
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: escapeRegex(search), $options: 'i' } },
        { email: { $regex: escapeRegex(search), $options: 'i' } },
        { phone: { $regex: escapeRegex(search), $options: 'i' } }
      ];
    }
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      FormResponse.find(filter).sort({ submittedAt: -1 }).skip(skip).limit(limit).lean(),
      FormResponse.countDocuments(filter)
    ]);

    const statusAgg = await FormResponse.aggregate([
      { $match: { formId: new mongoose.Types.ObjectId(String(form._id)), ...orgFilter } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    const counts: Record<string, number> = {};
    statusAgg.forEach((s: any) => { counts[s._id] = s.count; });

    res.json({
      success: true,
      message: 'Responses retrieved successfully',
      data: items,
      meta: { counts, form: { _id: form._id, title: form.title, fields: form.fields, slug: form.slug, purpose: form.purpose } },
      pagination: { page, limit, total, pages: limit > 0 ? Math.ceil(total / limit) : 1 }
    } as ApiResponse);
  } catch (error) {
    console.error('Get responses error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading responses.' } as ApiResponse);
  }
});

// PATCH /api/forms/:id/responses/:rid  (update lead status / assignment / notes)
router.patch('/:id/responses/:rid', checkPermission('admissions', 'update'), validate(responseUpdateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const orgFilter = getOrgBranchFilter(req);
    delete (orgFilter as any).branchId;
    const filter: any = { _id: req.params.rid, formId: req.params.id, ...orgFilter };
    const item = await FormResponse.findOneAndUpdate(filter, { $set: req.body }, { new: true });
    if (!item) return res.status(404).json({ success: false, message: 'Response not found.' } as ApiResponse);
    res.json({ success: true, message: 'Response updated successfully', data: item } as ApiResponse);
  } catch (error) {
    console.error('Update response error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the response.' } as ApiResponse);
  }
});

// POST /api/forms/:id/responses/:rid/convert  → create an Admission from a response
router.post('/:id/responses/:rid/convert', checkPermission('admissions', 'create'), async (req: AuthenticatedRequest, res) => {
  try {
    const orgFilter = getOrgBranchFilter(req);
    delete (orgFilter as any).branchId;
    const item = await FormResponse.findOne({ _id: req.params.rid, formId: req.params.id, ...orgFilter });
    if (!item) return res.status(404).json({ success: false, message: 'Response not found.' } as ApiResponse);
    if (item.convertedAdmissionId) {
      return res.status(400).json({ success: false, message: 'This response has already been converted to an admission.' } as ApiResponse);
    }

    const orgBranch = getOrgBranchForCreate(req);
    if (!orgBranch.branchId) {
      return res.status(400).json({ success: false, message: 'A branch is required to create the admission. Select a branch and try again.' } as ApiResponse);
    }

    const data = (item.data || {}) as Record<string, any>;
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const hit = Object.keys(data).find((dk) => dk.toLowerCase().includes(k));
        if (hit && data[hit]) return String(data[hit]);
      }
      return '';
    };
    const applicantName = req.body.applicantName || item.name || pick('name', 'student', 'applicant') || 'Unnamed applicant';

    const year = new Date().getFullYear();
    const count = await Admission.countDocuments({ branchId: orgBranch.branchId });
    const applicationNo = `ADM-${year}-${String(count + 1).padStart(4, '0')}`;

    const admission = await Admission.create({
      applicationNo,
      applicantName,
      classApplyingFor: req.body.classApplyingFor || pick('class', 'grade', 'standard'),
      parentName: pick('parent', 'guardian', 'father', 'mother'),
      parentMobile: item.phone || pick('mobile', 'phone', 'contact', 'whatsapp'),
      parentEmail: item.email || pick('email'),
      address: pick('address', 'location', 'city'),
      previousSchool: pick('previous', 'school'),
      source: 'website',
      status: 'application',
      notes: `Converted from form: ${item.formTitle || ''}`.trim(),
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });

    item.status = 'converted';
    item.convertedAdmissionId = admission._id as any;
    await item.save();

    res.json({ success: true, message: 'Response converted to an admission enquiry', data: { response: item, admission } } as ApiResponse);
  } catch (error) {
    console.error('Convert response error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while converting the response.' } as ApiResponse);
  }
});

// DELETE /api/forms/:id/responses/:rid
router.delete('/:id/responses/:rid', checkPermission('admissions', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const orgFilter = getOrgBranchFilter(req);
    delete (orgFilter as any).branchId;
    const item = await FormResponse.findOneAndDelete({ _id: req.params.rid, formId: req.params.id, ...orgFilter });
    if (!item) return res.status(404).json({ success: false, message: 'Response not found.' } as ApiResponse);
    await Form.updateOne({ _id: req.params.id }, { $inc: { responseCount: -1 } });
    res.json({ success: true, message: 'Response deleted successfully', data: { _id: item._id } } as ApiResponse);
  } catch (error) {
    console.error('Delete response error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the response.' } as ApiResponse);
  }
});

export default router;
