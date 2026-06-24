import express from 'express';
import Joi from 'joi';
import { MessageLog } from '../models/MessageLog';
import { authenticate, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import {
  sendEmail,
  sendWhatsApp,
  isEmailConfigured,
  isWhatsAppConfigured
} from '../services/messaging';

const router = express.Router();
router.use(authenticate);

const emailSchema = Joi.object({
  to: Joi.string().email().required(),
  recipientName: Joi.string().optional().allow('').trim(),
  subject: Joi.string().min(1).max(200).required().trim(),
  body: Joi.string().min(1).required(),
  templateKey: Joi.string().optional().allow('').trim()
});

const whatsappSchema = Joi.object({
  to: Joi.string().min(6).required().trim(),
  recipientName: Joi.string().optional().allow('').trim(),
  body: Joi.string().min(1).required(),
  templateKey: Joi.string().optional().allow('').trim()
});

// GET /api/communication/config — which channels are available
router.get('/config', checkPermission('communication', 'read'), async (_req: AuthenticatedRequest, res) => {
  res.json({
    success: true,
    message: 'Communication config retrieved successfully',
    data: { email: isEmailConfigured(), whatsapp: isWhatsAppConfigured() }
  } as ApiResponse);
});

// GET /api/communication/log
router.get('/log', checkPermission('communication', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '25'), 10)));
    const filter: any = {};
    Object.assign(filter, getOrgBranchFilter(req));
    if (req.query.channel) filter.channel = req.query.channel;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) {
      filter.$or = [
        { to: { $regex: req.query.search, $options: 'i' } },
        { recipientName: { $regex: req.query.search, $options: 'i' } },
        { subject: { $regex: req.query.search, $options: 'i' } }
      ];
    }
    const [items, total] = await Promise.all([
      MessageLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      MessageLog.countDocuments(filter)
    ]);
    res.json({
      success: true,
      message: 'Message log retrieved successfully',
      data: items,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
    } as ApiResponse);
  } catch (error) {
    console.error('Get message log error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the message log.' } as ApiResponse);
  }
});

async function logMessage(req: AuthenticatedRequest, channel: 'email' | 'whatsapp', payload: any, result: { ok: boolean; providerMessageId?: string; error?: string }) {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    await MessageLog.create({
      channel,
      to: payload.to,
      recipientName: payload.recipientName,
      subject: payload.subject,
      body: payload.body,
      status: result.ok ? 'sent' : 'failed',
      error: result.error,
      providerMessageId: result.providerMessageId,
      templateKey: payload.templateKey,
      sentBy: req.user!._id,
      sentByName: req.user!.name,
      organizationId: orgBranch.organizationId,
      branchId: orgBranch.branchId
    });
  } catch (e) {
    console.error('Failed to write message log:', e);
  }
}

// POST /api/communication/email
router.post('/email', checkPermission('communication', 'create'), validate(emailSchema), async (req: AuthenticatedRequest, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ success: false, message: 'Email is not configured on the server. Add SMTP settings to enable it.' } as ApiResponse);
  }
  const result = await sendEmail(req.body.to, req.body.subject, req.body.body);
  await logMessage(req, 'email', req.body, result);
  if (!result.ok) {
    return res.status(502).json({ success: false, message: result.error || 'Failed to send email.' } as ApiResponse);
  }
  res.json({ success: true, message: 'Email sent successfully', data: { providerMessageId: result.providerMessageId } } as ApiResponse);
});

// POST /api/communication/whatsapp
router.post('/whatsapp', checkPermission('communication', 'create'), validate(whatsappSchema), async (req: AuthenticatedRequest, res) => {
  if (!isWhatsAppConfigured()) {
    return res.status(503).json({ success: false, message: 'WhatsApp is not configured on the server. Add WhatsApp Cloud API settings to enable it.' } as ApiResponse);
  }
  const result = await sendWhatsApp(req.body.to, req.body.body);
  await logMessage(req, 'whatsapp', req.body, result);
  if (!result.ok) {
    return res.status(502).json({ success: false, message: result.error || 'Failed to send WhatsApp message.' } as ApiResponse);
  }
  res.json({ success: true, message: 'WhatsApp message sent successfully', data: { providerMessageId: result.providerMessageId } } as ApiResponse);
});

export default router;
