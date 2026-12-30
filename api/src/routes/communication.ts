import express from 'express';
import Joi from 'joi';
import { MessageLog } from '../models/MessageLog';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { Student } from '../models/Student';
import { Division } from '../models/Division';
import { CommunicationTemplate, STANDARD_PURPOSES, TemplatePurpose } from '../models/CommunicationTemplate';
import { authenticate, authorize, checkPermission } from '../middleware/auth';
import { validate } from '../middleware/validation';
import { AuthenticatedRequest, ApiResponse } from '../types';
import { getOrgBranchFilter, getOrgBranchForCreate } from '../utils/orgFilter';
import { encryptSecret, decryptSecret } from '../utils/secretVault';
import { interpolate, InterpolationContext } from '../utils/templateInterpolation';
import { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES } from '../config/defaultCommunicationTemplates';
import * as msgHex from '../services/msgHex';
import {
  sendEmail,
  sendWhatsApp,
  isEmailConfigured,
  isWhatsAppConfigured,
  isEmailConfiguredFor,
  isWhatsAppConfiguredFor
} from '../services/messaging';
import { escapeRegex } from '../utils/escapeRegex';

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

/** Org/branch context (string ids) for the current request. */
function messagingCtx(req: AuthenticatedRequest): { organizationId: string; branchId?: string } | null {
  const orgBranch = getOrgBranchForCreate(req);
  if (!orgBranch.organizationId) return null;
  return {
    organizationId: orgBranch.organizationId.toString(),
    branchId: orgBranch.branchId ? orgBranch.branchId.toString() : undefined
  };
}

// GET /api/communication/config — which channels are available for this org/branch
router.get('/config', checkPermission('communication', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const ctx = messagingCtx(req);
    const [email, whatsapp] = ctx
      ? await Promise.all([isEmailConfiguredFor(ctx), isWhatsAppConfiguredFor(ctx)])
      : [isEmailConfigured(), isWhatsAppConfigured()];
    res.json({
      success: true,
      message: 'Communication config retrieved successfully',
      data: { email, whatsapp }
    } as ApiResponse);
  } catch (error) {
    console.error('Get communication config error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading the communication config.' } as ApiResponse);
  }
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
        { to: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { recipientName: { $regex: escapeRegex(req.query.search), $options: 'i' } },
        { subject: { $regex: escapeRegex(req.query.search), $options: 'i' } }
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

async function logMessage(req: AuthenticatedRequest, channel: 'email' | 'whatsapp', payload: any, result: { ok: boolean; providerMessageId?: string; error?: string }, extra?: { studentId?: any; status?: 'queued' | 'sent' | 'failed' }) {
  try {
    const orgBranch = getOrgBranchForCreate(req);
    await MessageLog.create({
      channel,
      to: payload.to,
      recipientName: payload.recipientName,
      subject: payload.subject,
      body: payload.body,
      status: extra?.status || (result.ok ? 'sent' : 'failed'),
      error: result.error,
      providerMessageId: result.providerMessageId,
      templateKey: payload.templateKey,
      studentId: extra?.studentId,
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
  const ctx = messagingCtx(req);
  if (!(ctx ? await isEmailConfiguredFor(ctx) : isEmailConfigured())) {
    return res.status(503).json({ success: false, message: 'Email is not configured. Add SMTP settings in Communication → Settings to enable it.' } as ApiResponse);
  }
  const result = await sendEmail(req.body.to, req.body.subject, req.body.body, ctx || undefined);
  await logMessage(req, 'email', req.body, result);
  if (!result.ok) {
    return res.status(502).json({ success: false, message: result.error || 'Failed to send email.' } as ApiResponse);
  }
  res.json({ success: true, message: 'Email sent successfully', data: { providerMessageId: result.providerMessageId } } as ApiResponse);
});

// POST /api/communication/whatsapp
router.post('/whatsapp', checkPermission('communication', 'create'), validate(whatsappSchema), async (req: AuthenticatedRequest, res) => {
  const ctx = messagingCtx(req);
  if (!(ctx ? await isWhatsAppConfiguredFor(ctx) : isWhatsAppConfigured())) {
    return res.status(503).json({ success: false, message: 'WhatsApp is not configured. Connect a device in Communication → Settings to enable it.' } as ApiResponse);
  }
  const result = await sendWhatsApp(req.body.to, req.body.body, ctx || undefined);
  await logMessage(req, 'whatsapp', req.body, result);
  if (!result.ok) {
    return res.status(502).json({ success: false, message: result.error || 'Failed to send WhatsApp message.' } as ApiResponse);
  }
  res.json({ success: true, message: 'WhatsApp message sent successfully', data: { providerMessageId: result.providerMessageId } } as ApiResponse);
});

// ── Channel settings (org defaults / branch overrides) ─────────────────────

const SETTINGS_ADMINS = authorize('platform_admin', 'org_admin', 'branch_admin');

const SECRET_SELECT = '+communication.whatsapp.apiSecret +communication.email.smtpPass';

/**
 * Resolve the document (Organization or Branch) holding the communication
 * config for the requested scope, enforcing role boundaries:
 * branch_admin → only their own branch; org_admin → only their own org.
 */
async function getScopedConfigDoc(req: AuthenticatedRequest, scope: 'org' | 'branch', branchId?: string): Promise<{ doc: any; error?: string; status?: number }> {
  const role = req.user!.role;
  const orgId = req.user!.organizationId?.toString() || (req.query.organizationId as string) || undefined;
  if (!orgId) return { doc: null, error: 'These settings belong to a school. Sign in as that school\'s admin to change them.', status: 400 };

  if (scope === 'branch') {
    const targetBranch = role === 'branch_admin' ? req.user!.branchId?.toString() : branchId;
    if (!targetBranch) return { doc: null, error: 'branchId is required for branch scope.', status: 400 };
    if (role === 'branch_admin' && branchId && branchId !== req.user!.branchId?.toString()) {
      return { doc: null, error: 'You can only manage your own branch settings.', status: 403 };
    }
    const branch = await Branch.findOne({ _id: targetBranch, organizationId: orgId }).select(SECRET_SELECT);
    if (!branch) return { doc: null, error: 'Branch was not found.', status: 404 };
    return { doc: branch };
  }

  if (role === 'branch_admin') {
    return { doc: null, error: 'Branch admins can only manage branch-level settings.', status: 403 };
  }
  const org = await Organization.findById(orgId).select(SECRET_SELECT);
  if (!org) return { doc: null, error: 'Organization was not found.', status: 404 };
  return { doc: org };
}

/** Communication config with secrets masked (never exposed). */
function maskedConfig(doc: any) {
  const c: any = doc?.communication || {};
  const wa: any = c.whatsapp || {};
  const em: any = c.email || {};
  return {
    whatsapp: {
      provider: 'msghex',
      enabled: Boolean(wa.enabled),
      hasApiSecret: Boolean(wa.apiSecret),
      deviceSessionId: wa.deviceSessionId || '',
      deviceName: wa.deviceName || '',
      connectedPhone: wa.connectedPhone || '',
      connectionStatus: wa.connectionStatus || 'disconnected'
    },
    email: {
      enabled: Boolean(em.enabled),
      smtpHost: em.smtpHost || '',
      smtpPort: em.smtpPort || 587,
      smtpSecure: Boolean(em.smtpSecure),
      smtpUser: em.smtpUser || '',
      hasSmtpPass: Boolean(em.smtpPass),
      fromName: em.fromName || '',
      fromAddress: em.fromAddress || ''
    },
    platformEmailAvailable: isEmailConfigured()
  };
}

// GET /api/communication/settings?scope=org|branch&branchId=
router.get('/settings', SETTINGS_ADMINS, async (req: AuthenticatedRequest, res) => {
  try {
    const scope = req.query.scope === 'branch' ? 'branch' : 'org';
    const { doc, error, status } = await getScopedConfigDoc(req, scope, req.query.branchId as string | undefined);
    if (!doc) return res.status(status || 400).json({ success: false, message: error } as ApiResponse);
    res.json({ success: true, message: 'Communication settings retrieved successfully', data: { scope, ...maskedConfig(doc) } } as ApiResponse);
  } catch (error) {
    console.error('Get communication settings error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading communication settings.' } as ApiResponse);
  }
});

const settingsSchema = Joi.object({
  scope: Joi.string().valid('org', 'branch').required(),
  branchId: Joi.string().allow('', null),
  whatsapp: Joi.object({
    enabled: Joi.boolean(),
    apiSecret: Joi.string().allow('').max(300),
    deviceName: Joi.string().allow('').max(120)
  }),
  email: Joi.object({
    enabled: Joi.boolean(),
    smtpHost: Joi.string().allow('').max(200),
    smtpPort: Joi.number().integer().min(1).max(65535),
    smtpSecure: Joi.boolean(),
    smtpUser: Joi.string().allow('').max(200),
    smtpPass: Joi.string().allow('').max(300),
    fromName: Joi.string().allow('').max(120),
    fromAddress: Joi.string().allow('').max(200)
  })
});

// PUT /api/communication/settings
router.put('/settings', SETTINGS_ADMINS, validate(settingsSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { scope, branchId, whatsapp, email } = req.body;
    const { doc, error, status } = await getScopedConfigDoc(req, scope, branchId || undefined);
    if (!doc) return res.status(status || 400).json({ success: false, message: error } as ApiResponse);

    const c: any = doc.communication || {};
    if (whatsapp) {
      const wa: any = c.whatsapp || {};
      if (typeof whatsapp.enabled === 'boolean') wa.enabled = whatsapp.enabled;
      if (typeof whatsapp.deviceName === 'string') wa.deviceName = whatsapp.deviceName.trim();
      // Empty string clears the stored secret; undefined leaves it untouched.
      if (typeof whatsapp.apiSecret === 'string') {
        wa.apiSecret = whatsapp.apiSecret.trim() ? encryptSecret(whatsapp.apiSecret.trim()) : '';
        if (!wa.apiSecret) {
          wa.deviceSessionId = '';
          wa.connectedPhone = '';
          wa.connectionStatus = 'disconnected';
        }
      }
      wa.provider = 'msghex';
      c.whatsapp = wa;
    }
    if (email) {
      const em: any = c.email || {};
      if (typeof email.enabled === 'boolean') em.enabled = email.enabled;
      if (typeof email.smtpHost === 'string') em.smtpHost = email.smtpHost.trim();
      if (typeof email.smtpPort === 'number') em.smtpPort = email.smtpPort;
      if (typeof email.smtpSecure === 'boolean') em.smtpSecure = email.smtpSecure;
      if (typeof email.smtpUser === 'string') em.smtpUser = email.smtpUser.trim();
      if (typeof email.smtpPass === 'string') em.smtpPass = email.smtpPass.trim() ? encryptSecret(email.smtpPass.trim()) : '';
      if (typeof email.fromName === 'string') em.fromName = email.fromName.trim();
      if (typeof email.fromAddress === 'string') em.fromAddress = email.fromAddress.trim();
      c.email = em;
    }

    doc.communication = c;
    doc.markModified('communication');
    await doc.save();

    res.json({ success: true, message: 'Communication settings updated successfully', data: { scope, ...maskedConfig(doc) } } as ApiResponse);
  } catch (error) {
    console.error('Update communication settings error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while saving communication settings.' } as ApiResponse);
  }
});

// ── WhatsApp device pairing (MsgHex proxied — the secret stays server-side) ─

const deviceCreateSchema = Joi.object({
  scope: Joi.string().valid('org', 'branch').required(),
  branchId: Joi.string().allow('', null),
  deviceName: Joi.string().allow('').max(120),
  apiSecret: Joi.string().allow('').max(300)
});

// POST /api/communication/whatsapp/device/create
router.post('/whatsapp/device/create', SETTINGS_ADMINS, validate(deviceCreateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const { scope, branchId, deviceName, apiSecret } = req.body;
    const { doc, error, status } = await getScopedConfigDoc(req, scope, branchId || undefined);
    if (!doc) return res.status(status || 400).json({ success: false, message: error } as ApiResponse);

    const c: any = doc.communication || {};
    const wa: any = c.whatsapp || {};

    // Accept the secret in the same call so "Connect" is a single step.
    if (typeof apiSecret === 'string' && apiSecret.trim()) {
      wa.apiSecret = encryptSecret(apiSecret.trim());
    }
    const secret = apiSecret?.trim() || decryptSecret(wa.apiSecret || '');
    if (!secret) {
      return res.status(400).json({ success: false, message: 'Enter your MsgHex API secret first.' } as ApiResponse);
    }

    const device = await msgHex.createDevice(secret, deviceName?.trim() || `${doc.name || 'Campus'} WhatsApp`);
    wa.provider = 'msghex';
    wa.enabled = true;
    wa.deviceSessionId = device.sessionId;
    wa.deviceName = deviceName?.trim() || wa.deviceName || '';
    wa.connectedPhone = '';
    wa.connectionStatus = 'pending';
    c.whatsapp = wa;
    doc.communication = c;
    doc.markModified('communication');
    await doc.save();

    res.json({ success: true, message: 'Device session created. Scan the QR code with WhatsApp.', data: { sessionId: device.sessionId } } as ApiResponse);
  } catch (error: any) {
    console.error('Create WhatsApp device error:', error?.response?.data || error);
    res.status(502).json({ success: false, message: error?.response?.data?.message || error?.message || 'Could not create the WhatsApp device with MsgHex.' } as ApiResponse);
  }
});

// GET /api/communication/whatsapp/device/status?scope=&branchId=
router.get('/whatsapp/device/status', SETTINGS_ADMINS, async (req: AuthenticatedRequest, res) => {
  try {
    const scope = req.query.scope === 'branch' ? 'branch' : 'org';
    const { doc, error, status } = await getScopedConfigDoc(req, scope, req.query.branchId as string | undefined);
    if (!doc) return res.status(status || 400).json({ success: false, message: error } as ApiResponse);

    const wa: any = doc.communication?.whatsapp || {};
    const secret = decryptSecret(wa.apiSecret || '');
    if (!secret || !wa.deviceSessionId) {
      return res.status(400).json({ success: false, message: 'No device session. Connect a device first.' } as ApiResponse);
    }

    const qrStatus = await msgHex.pollDeviceQr(secret, wa.deviceSessionId);
    if (qrStatus.connectionStatus === 'connected' && wa.connectionStatus !== 'connected') {
      wa.connectionStatus = 'connected';
      wa.connectedPhone = qrStatus.phone || '';
      doc.communication.whatsapp = wa;
      doc.markModified('communication');
      await doc.save();
    }

    res.json({
      success: true,
      message: 'Device status retrieved successfully',
      data: { qr: qrStatus.qr || '', connectionStatus: qrStatus.connectionStatus || wa.connectionStatus || 'pending', phone: qrStatus.phone || wa.connectedPhone || '' }
    } as ApiResponse);
  } catch (error: any) {
    console.error('WhatsApp device status error:', error?.response?.data || error);
    res.status(502).json({ success: false, message: error?.response?.data?.message || error?.message || 'Could not fetch the device status from MsgHex.' } as ApiResponse);
  }
});

// POST /api/communication/whatsapp/device/disconnect — local reset only
router.post('/whatsapp/device/disconnect', SETTINGS_ADMINS, async (req: AuthenticatedRequest, res) => {
  try {
    const scope = req.body.scope === 'branch' ? 'branch' : 'org';
    const { doc, error, status } = await getScopedConfigDoc(req, scope, req.body.branchId || undefined);
    if (!doc) return res.status(status || 400).json({ success: false, message: error } as ApiResponse);

    const c: any = doc.communication || {};
    const wa: any = c.whatsapp || {};
    wa.deviceSessionId = '';
    wa.connectedPhone = '';
    wa.connectionStatus = 'disconnected';
    wa.enabled = false;
    c.whatsapp = wa;
    doc.communication = c;
    doc.markModified('communication');
    await doc.save();

    res.json({ success: true, message: 'Device disconnected. You can pair a new device anytime.', data: maskedConfig(doc) } as ApiResponse);
  } catch (error) {
    console.error('Disconnect WhatsApp device error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while disconnecting the device.' } as ApiResponse);
  }
});

// ── Test sends ──────────────────────────────────────────────────────────────

// POST /api/communication/test/email { to }
router.post('/test/email', SETTINGS_ADMINS, async (req: AuthenticatedRequest, res) => {
  const to = String(req.body.to || '').trim();
  if (!to) return res.status(400).json({ success: false, message: 'Recipient email is required.' } as ApiResponse);
  const ctx = messagingCtx(req);
  const result = await sendEmail(
    to,
    'Test email — communication settings',
    '<p>This is a test email from your campus management system. Your email channel is working correctly.</p>',
    ctx || undefined
  );
  if (!result.ok) return res.status(502).json({ success: false, message: result.error || 'Test email failed.' } as ApiResponse);
  res.json({ success: true, message: `Test email sent to ${to}` } as ApiResponse);
});

// POST /api/communication/test/whatsapp { to }
router.post('/test/whatsapp', SETTINGS_ADMINS, async (req: AuthenticatedRequest, res) => {
  const to = String(req.body.to || '').trim();
  if (!to) return res.status(400).json({ success: false, message: 'Recipient phone is required.' } as ApiResponse);
  const ctx = messagingCtx(req);
  const result = await sendWhatsApp(to, 'Test message from your campus management system — WhatsApp is working correctly. ✅', ctx || undefined);
  if (!result.ok) return res.status(502).json({ success: false, message: result.error || 'Test WhatsApp message failed.' } as ApiResponse);
  res.json({ success: true, message: `Test WhatsApp message sent to ${to}` } as ApiResponse);
});

// ── Message templates ───────────────────────────────────────────────────────

function templateOrgId(req: AuthenticatedRequest): any {
  const orgBranch = getOrgBranchForCreate(req);
  return orgBranch.organizationId;
}

// GET /api/communication/templates?purpose=
router.get('/templates', checkPermission('communication', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = templateOrgId(req);
    const filter: any = { organizationId };
    if (req.query.purpose) filter.purpose = req.query.purpose;
    // A platform admin has no school of their own, so only the standard templates are shown
    const saved = organizationId
      ? await CommunicationTemplate.find(filter).sort({ purpose: 1, updatedAt: -1 }).lean()
      : [];

    // Synthesize defaults for standard purposes the org hasn't customized yet.
    const covered = new Set(saved.map((t) => t.purpose));
    const synthesized = STANDARD_PURPOSES
      .filter((p) => !covered.has(p) && (!req.query.purpose || req.query.purpose === p))
      .map((p) => {
        const d = DEFAULT_TEMPLATES[p as keyof typeof DEFAULT_TEMPLATES];
        return { _id: null, purpose: p, name: d.name, subject: d.subject, bodyHtml: d.bodyHtml, bodyText: d.bodyText, isDefault: true };
      });

    const items = [
      ...saved.map((t) => ({ ...t, isDefault: false })),
      ...synthesized
    ];
    res.json({ success: true, message: 'Templates retrieved successfully', data: { items, variables: TEMPLATE_VARIABLES } } as ApiResponse);
  } catch (error) {
    console.error('Get templates error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while loading templates.' } as ApiResponse);
  }
});

const templateSchema = Joi.object({
  purpose: Joi.string().valid('appreciation', 'warning', 'fee_reminder', 'absence', 'general', 'custom').required(),
  name: Joi.string().min(1).max(120).required().trim(),
  subject: Joi.string().min(1).max(250).required().trim(),
  bodyHtml: Joi.string().min(1).max(20000).required(),
  bodyText: Joi.string().min(1).max(10000).required()
});

// POST /api/communication/templates — create (standard purposes upsert their single doc)
router.post('/templates', checkPermission('communication', 'create'), validate(templateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = templateOrgId(req);
    if (!organizationId) return res.status(400).json({ success: false, message: 'Organization context is required.' } as ApiResponse);
    const { purpose, name, subject, bodyHtml, bodyText } = req.body;

    let template;
    if (purpose !== 'custom') {
      // One customized copy per standard purpose per org.
      template = await CommunicationTemplate.findOneAndUpdate(
        { organizationId, purpose },
        { organizationId, purpose, name, subject, bodyHtml, bodyText, createdBy: req.user!._id },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    } else {
      template = await CommunicationTemplate.create({ organizationId, purpose, name, subject, bodyHtml, bodyText, createdBy: req.user!._id });
    }
    res.status(201).json({ success: true, message: 'Template saved successfully', data: template } as ApiResponse);
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while saving the template.' } as ApiResponse);
  }
});

// PUT /api/communication/templates/:id
router.put('/templates/:id', checkPermission('communication', 'update'), validate(templateSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = templateOrgId(req);
    const { purpose, name, subject, bodyHtml, bodyText } = req.body;
    const template = await CommunicationTemplate.findOneAndUpdate(
      { _id: req.params.id, organizationId },
      { purpose, name, subject, bodyHtml, bodyText },
      { new: true }
    );
    if (!template) return res.status(404).json({ success: false, message: 'Template was not found.' } as ApiResponse);
    res.json({ success: true, message: 'Template updated successfully', data: template } as ApiResponse);
  } catch (error) {
    console.error('Update template error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while updating the template.' } as ApiResponse);
  }
});

// DELETE /api/communication/templates/:id — for standard purposes this resets to the default
router.delete('/templates/:id', checkPermission('communication', 'delete'), async (req: AuthenticatedRequest, res) => {
  try {
    const organizationId = templateOrgId(req);
    const template = await CommunicationTemplate.findOneAndDelete({ _id: req.params.id, organizationId });
    if (!template) return res.status(404).json({ success: false, message: 'Template was not found.' } as ApiResponse);
    const isStandard = template.purpose !== 'custom';
    res.json({ success: true, message: isStandard ? 'Template reset to the default.' : 'Template deleted successfully' } as ApiResponse);
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while deleting the template.' } as ApiResponse);
  }
});

const SAMPLE_CONTEXT: InterpolationContext = {
  studentName: 'Aisha Rahman',
  parentName: 'Mr. Abdul Rahman',
  className: 'Grade 5',
  divisionName: 'A',
  admissionNo: 'ADM1024',
  orgName: 'Your Organization',
  branchName: 'Main Campus',
  date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
};

// POST /api/communication/templates/preview
router.post('/templates/preview', checkPermission('communication', 'read'), async (req: AuthenticatedRequest, res) => {
  try {
    let { subject, bodyHtml, bodyText } = req.body;
    if (req.body.templateId) {
      const t = await CommunicationTemplate.findOne({ _id: req.body.templateId, organizationId: templateOrgId(req) }).lean();
      if (!t) return res.status(404).json({ success: false, message: 'Template was not found.' } as ApiResponse);
      subject = t.subject; bodyHtml = t.bodyHtml; bodyText = t.bodyText;
    } else if (req.body.purpose && DEFAULT_TEMPLATES[req.body.purpose as keyof typeof DEFAULT_TEMPLATES] && !subject) {
      const d = DEFAULT_TEMPLATES[req.body.purpose as keyof typeof DEFAULT_TEMPLATES];
      subject = d.subject; bodyHtml = d.bodyHtml; bodyText = d.bodyText;
    }
    if (!subject && !bodyHtml && !bodyText) {
      return res.status(400).json({ success: false, message: 'Provide a templateId or template content to preview.' } as ApiResponse);
    }
    const ctx: InterpolationContext = { ...SAMPLE_CONTEXT, ...(req.body.sampleContext || {}) };
    res.json({
      success: true,
      message: 'Preview generated successfully',
      data: {
        subject: interpolate(String(subject || ''), ctx, 'text'),
        bodyHtml: interpolate(String(bodyHtml || ''), ctx, 'html'),
        bodyText: interpolate(String(bodyText || ''), ctx, 'text')
      }
    } as ApiResponse);
  } catch (error) {
    console.error('Preview template error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while generating the preview.' } as ApiResponse);
  }
});

// ── Bulk template send ──────────────────────────────────────────────────────

const sendSchema = Joi.object({
  templateId: Joi.string().allow('', null),
  purpose: Joi.string().valid('appreciation', 'warning', 'fee_reminder', 'absence', 'general', 'custom').allow('', null),
  subject: Joi.string().max(250).allow('', null),
  bodyHtml: Joi.string().max(20000).allow('', null),
  bodyText: Joi.string().max(10000).allow('', null),
  channels: Joi.object({ email: Joi.boolean().default(false), whatsapp: Joi.boolean().default(false) }).required(),
  recipients: Joi.object({
    scope: Joi.string().valid('student', 'class', 'division', 'branch').required(),
    studentIds: Joi.array().items(Joi.string()).max(2000),
    classId: Joi.string().allow('', null),
    divisionId: Joi.string().allow('', null),
    branchId: Joi.string().allow('', null)
  }).required(),
  variableOverrides: Joi.object().pattern(Joi.string(), Joi.string().max(500)).max(20)
});

/** Threshold above which identical WhatsApp texts go through the MsgHex bulk API. */
const WHATSAPP_BULK_THRESHOLD = 20;

// POST /api/communication/send
router.post('/send', checkPermission('communication', 'create'), validate(sendSchema), async (req: AuthenticatedRequest, res) => {
  try {
    const ctx = messagingCtx(req);
    if (!ctx) return res.status(400).json({ success: false, message: 'Organization context is required.' } as ApiResponse);
    const { channels, recipients, variableOverrides } = req.body;
    if (!channels.email && !channels.whatsapp) {
      return res.status(400).json({ success: false, message: 'Pick at least one channel (email or WhatsApp).' } as ApiResponse);
    }

    // 1. Resolve template content
    let subject = String(req.body.subject || '');
    let bodyHtml = String(req.body.bodyHtml || '');
    let bodyText = String(req.body.bodyText || '');
    let templateKey = 'custom';
    if (req.body.templateId) {
      const t = await CommunicationTemplate.findOne({ _id: req.body.templateId, organizationId: templateOrgId(req) }).lean();
      if (!t) return res.status(404).json({ success: false, message: 'Template was not found.' } as ApiResponse);
      subject = t.subject; bodyHtml = t.bodyHtml; bodyText = t.bodyText; templateKey = t.purpose;
    } else if (req.body.purpose && req.body.purpose !== 'custom' && !bodyHtml && !bodyText) {
      const saved = await CommunicationTemplate.findOne({ organizationId: templateOrgId(req), purpose: req.body.purpose }).lean();
      const d = saved || DEFAULT_TEMPLATES[req.body.purpose as keyof typeof DEFAULT_TEMPLATES];
      if (d) { subject = d.subject; bodyHtml = d.bodyHtml; bodyText = d.bodyText; templateKey = req.body.purpose; }
    }
    if (channels.email && !(subject && bodyHtml)) {
      return res.status(400).json({ success: false, message: 'Email sends need a subject and body.' } as ApiResponse);
    }
    if (channels.whatsapp && !bodyText) {
      return res.status(400).json({ success: false, message: 'WhatsApp sends need a text body.' } as ApiResponse);
    }

    // 2. Resolve target students within the caller's org/branch boundary
    const baseFilter: any = { ...getOrgBranchFilter(req), status: 'active' };
    let studentFilter: any = null;
    if (recipients.scope === 'student') {
      if (!recipients.studentIds?.length) return res.status(400).json({ success: false, message: 'Select at least one student.' } as ApiResponse);
      studentFilter = { ...baseFilter, _id: { $in: recipients.studentIds } };
    } else if (recipients.scope === 'class') {
      if (!recipients.classId) return res.status(400).json({ success: false, message: 'Select a class.' } as ApiResponse);
      studentFilter = { ...baseFilter, classId: recipients.classId };
    } else if (recipients.scope === 'division') {
      if (!recipients.divisionId) return res.status(400).json({ success: false, message: 'Select a division.' } as ApiResponse);
      const division: any = await Division.findOne({ _id: recipients.divisionId, ...getOrgBranchFilter(req) }).lean();
      if (!division) return res.status(404).json({ success: false, message: 'Division was not found.' } as ApiResponse);
      studentFilter = { ...baseFilter, classId: division.classId, section: division.name };
    } else {
      // branch scope
      const branchId = recipients.branchId || ctx.branchId;
      if (!branchId) return res.status(400).json({ success: false, message: 'Select a branch.' } as ApiResponse);
      studentFilter = { ...baseFilter, branchId };
    }

    const students: any[] = await Student.find(studentFilter)
      .select('name admissionNo class section classId branchId fatherName fatherEmail fatherPhone motherName motherEmail motherPhone guardianName guardianEmail guardianPhone')
      .limit(2000)
      .lean();
    if (!students.length) return res.status(404).json({ success: false, message: 'No active students matched the selected recipients.' } as ApiResponse);

    // 3. Org/branch display names for interpolation
    const [orgDoc, branchDoc] = await Promise.all([
      Organization.findById(ctx.organizationId).select('name').lean(),
      ctx.branchId ? Branch.findById(ctx.branchId).select('name').lean() : Promise.resolve(null)
    ]);
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    // 4. Per-student interpolation + contact resolution (primary contact per channel)
    type Prepared = {
      student: any;
      parentName: string;
      email?: string;
      phone?: string;
      subject: string;
      bodyHtml: string;
      bodyText: string;
    };
    const prepared: Prepared[] = students.map((s) => {
      const parentName = s.fatherName || s.motherName || s.guardianName || 'Parent';
      const ictx: InterpolationContext = {
        studentName: s.name,
        parentName,
        className: s.class || '',
        divisionName: s.section || '',
        admissionNo: s.admissionNo || '',
        orgName: (orgDoc as any)?.name || '',
        branchName: (branchDoc as any)?.name || '',
        date: today,
        ...(variableOverrides || {})
      };
      return {
        student: s,
        parentName,
        email: s.fatherEmail || s.motherEmail || s.guardianEmail || undefined,
        phone: s.fatherPhone || s.motherPhone || s.guardianPhone || undefined,
        subject: interpolate(subject, ictx, 'text'),
        bodyHtml: interpolate(bodyHtml, ictx, 'html'),
        bodyText: interpolate(bodyText, ictx, 'text')
      };
    });

    const summary = {
      total: students.length,
      byChannel: {
        email: { sent: 0, failed: 0, skipped: 0 },
        whatsapp: { sent: 0, failed: 0, skipped: 0 }
      }
    };

    // 5. Email — capped concurrency batches
    if (channels.email) {
      const BATCH = 5;
      for (let i = 0; i < prepared.length; i += BATCH) {
        await Promise.all(prepared.slice(i, i + BATCH).map(async (p) => {
          if (!p.email) {
            summary.byChannel.email.skipped++;
            await logMessage(req, 'email', { to: '—', recipientName: p.parentName, subject: p.subject, body: p.bodyHtml, templateKey }, { ok: false, error: 'No parent email on file' }, { studentId: p.student._id });
            return;
          }
          const result = await sendEmail(p.email, p.subject, p.bodyHtml, ctx);
          summary.byChannel.email[result.ok ? 'sent' : 'failed']++;
          await logMessage(req, 'email', { to: p.email, recipientName: p.parentName, subject: p.subject, body: p.bodyHtml, templateKey }, result, { studentId: p.student._id });
        }));
      }
    }

    // 6. WhatsApp — bulk API only when texts are identical (no per-recipient vars)
    if (channels.whatsapp) {
      const withPhone = prepared.filter((p) => p.phone);
      for (const p of prepared.filter((x) => !x.phone)) {
        summary.byChannel.whatsapp.skipped++;
        await logMessage(req, 'whatsapp', { to: '—', recipientName: p.parentName, body: p.bodyText, templateKey }, { ok: false, error: 'No parent phone on file' }, { studentId: p.student._id });
      }

      const allIdentical = withPhone.length > 1 && withPhone.every((p) => p.bodyText === withPhone[0].bodyText);
      const creds = await msgHex.resolveWhatsAppCredentials(ctx.organizationId, ctx.branchId);

      if (creds && allIdentical && withPhone.length > WHATSAPP_BULK_THRESHOLD) {
        const bulk = await msgHex.sendBulk(creds, withPhone.map((p) => p.phone!), withPhone[0].bodyText, { campaign: `${templateKey}-${Date.now()}` });
        for (const p of withPhone) {
          summary.byChannel.whatsapp[bulk.ok ? 'sent' : 'failed']++;
          await logMessage(
            req,
            'whatsapp',
            { to: p.phone, recipientName: p.parentName, body: p.bodyText, templateKey },
            { ok: bulk.ok, providerMessageId: bulk.campaignId, error: bulk.error },
            { studentId: p.student._id, status: bulk.ok ? 'queued' : 'failed' }
          );
        }
      } else {
        for (const p of withPhone) {
          const result = await sendWhatsApp(p.phone!, p.bodyText, ctx);
          summary.byChannel.whatsapp[result.ok ? 'sent' : 'failed']++;
          await logMessage(req, 'whatsapp', { to: p.phone, recipientName: p.parentName, body: p.bodyText, templateKey }, result, { studentId: p.student._id });
        }
      }
    }

    const sent = summary.byChannel.email.sent + summary.byChannel.whatsapp.sent;
    const failed = summary.byChannel.email.failed + summary.byChannel.whatsapp.failed;
    res.json({
      success: true,
      message: `Send complete: ${sent} sent, ${failed} failed.`,
      data: { ...summary, sent, failed }
    } as ApiResponse);
  } catch (error) {
    console.error('Bulk send error:', error);
    res.status(500).json({ success: false, message: 'Something went wrong while sending messages.' } as ApiResponse);
  }
});

export default router;
