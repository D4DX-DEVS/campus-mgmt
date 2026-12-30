import express, { Response } from 'express';
import crypto from 'crypto';
import Joi from 'joi';
import { Organization } from '../models/Organization';
import { Branch } from '../models/Branch';
import { authenticate, authorize } from '../middleware/auth';
import { AuthenticatedRequest, IBrandAssets } from '../types';
import { ActivityLog } from '../models/ActivityLog';
import { revalidateWebsite } from '../utils/revalidateWebsite';
import { encryptSecret } from '../utils/secretVault';
import { setupGatewayWebhook } from '../services/paymentGateway';
import { escapeRegex } from '../utils/escapeRegex';

const router = express.Router();

// PUBLIC: Get organization branding by code (no auth required)
router.get('/by-code/:code/branding', async (req: any, res: Response) => {
  try {
    const organization = await Organization.findOne({
      code: req.params.code.toUpperCase(),
      status: 'active'
    }).select('name code logo favicon pageTitle tagline sidebarLogo primaryColor website');

    if (!organization) {
      res.json({
        success: true,
        data: {
          resolved: false,
          organizationId: null,
          organizationName: 'CampusWise',
          organizationLogo: null,
          organizationCode: null,
          tagline: 'Institution Management System',
          favicon: null,
          pageTitle: null,
          sidebarLogo: null,
          primaryColor: null
        }
      });
      return;
    }

    res.json({
      success: true,
      data: {
        resolved: true,
        organizationId: organization._id,
        organizationName: organization.name,
        organizationLogo: (organization as any).logo || null,
        organizationCode: organization.code,
        tagline: (organization as any).tagline || (organization as any).website || 'Institution Management System',
        favicon: (organization as any).favicon || null,
        pageTitle: (organization as any).pageTitle || null,
        sidebarLogo: (organization as any).sidebarLogo || null,
        primaryColor: (organization as any).primaryColor || null
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to resolve organization' });
  }
});

// PUBLIC: List all active organizations (minimal info for org selector)
router.get('/public/list', async (req: any, res: Response) => {
  try {
    const organizations = await Organization.find({ status: 'active' })
      .select('name code logo')
      .sort({ name: 1 });

    res.json({
      success: true,
      data: organizations.map(org => ({
        id: org._id,
        name: org.name,
        code: org.code,
        logo: (org as any).logo || null
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch organizations' });
  }
});

// Get all organizations (platform_admin only)
router.get('/', authenticate, authorize('platform_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const { page = 1, limit = 10, search, status } = req.query;
  const query: any = {};

  if (search) {
    query.$or = [
      { name: { $regex: escapeRegex(search), $options: 'i' } },
      { code: { $regex: escapeRegex(search), $options: 'i' } },
      { email: { $regex: escapeRegex(search), $options: 'i' } }
    ];
  }

  if (status) {
    query.status = status;
  }

  const skip = (Number(page) - 1) * Number(limit);
  const [organizations, total] = await Promise.all([
    Organization.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit)),
    Organization.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: organizations,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      pages: (Number(limit) > 0 ? Math.ceil(total / Number(limit)) : 1)
    }
  });
});

// Get single organization
// Get current user's organization (any authenticated user)
router.get('/my-organization', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user!.organizationId) {
    res.status(404).json({ success: false, message: 'No organization associated with this user' });
    return;
  }
  const organization = await Organization.findById(req.user!.organizationId).select(
    'name code address phone email website logo status currency currencySymbol tagline primaryColor brandAssets'
  );
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  res.json({ success: true, data: organization });
});

// Get single organization
router.get('/:id', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }

  // org_admin can only see their own organization
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  res.json({ success: true, data: organization });
});

// Create organization (platform_admin only)
router.post('/', authenticate, authorize('platform_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const { name, code, address, phone, email, website, logo, subscriptionPlan, maxBranches,
    taxId, taxLabel, currency, currencySymbol, country, state, city, pincode,
    registrationNumber, footerText } = req.body;

  // Check for duplicate code or email
  const existingOrg = await Organization.findOne({
    $or: [
      { code: code?.toUpperCase() },
      { email: email?.toLowerCase() }
    ]
  });

  if (existingOrg) {
    const field = existingOrg.code === code?.toUpperCase() ? 'code' : 'email';
    res.status(400).json({
      success: false,
      message: `Organization with this ${field} already exists`
    });
    return;
  }

  const organization = await Organization.create({
    name,
    code,
    address,
    phone,
    email,
    website,
    logo,
    subscriptionPlan,
    maxBranches,
    taxId, taxLabel, currency, currencySymbol, country, state, city, pincode,
    registrationNumber, footerText,
    createdBy: req.user!._id
  });

  // Log activity
  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'create',
    module: 'organizations',
    details: `Created organization: ${name} (${code})`,
    ipAddress: req.ip
  });

  res.status(201).json({ success: true, data: organization, message: 'Organization created successfully' });
});

// ── Brand assets (Design Studio + website logo/whiteLogo/seal library) ──────

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const brandAssetSchema = Joi.object({
  url: Joi.string().uri({ allowRelative: true }).allow('', null).max(1000),
  width: Joi.number().integer().min(16).max(2000).allow(null),
  height: Joi.number().integer().min(16).max(2000).allow(null),
});

const brandAssetsSchema = Joi.object({
  logo: brandAssetSchema,
  whiteLogo: brandAssetSchema,
  seal: brandAssetSchema,
});

/**
 * Branding/theme fields accepted on the organization update. Other org fields
 * (name/contact/business settings) keep their existing handling; unknown keys
 * are allowed so this schema only guards the theming surface.
 */
const orgBrandingSchema = Joi.object({
  primaryColor: Joi.string().pattern(HEX_COLOR).allow('', null),
  secondaryColor: Joi.string().pattern(HEX_COLOR).allow('', null),
  accentColor: Joi.string().pattern(HEX_COLOR).allow('', null),
  bgColor: Joi.string().pattern(HEX_COLOR).allow('', null),
  textColor: Joi.string().pattern(HEX_COLOR).allow('', null),
  themePreset: Joi.number().integer().min(1).max(12),
  fontFamily: Joi.string().max(200).allow('', null),
  headingFont: Joi.string().max(80).allow('', null),
  bodyFont: Joi.string().max(80).allow('', null),
  siteTemplate: Joi.string().max(40).allow('', null),
  customPresets: Joi.array().max(20).items(
    Joi.object({
      id: Joi.string().min(1).max(60).required(),
      name: Joi.string().min(1).max(80).required(),
      brand: Joi.string().pattern(HEX_COLOR).required(),
      brand700: Joi.string().pattern(HEX_COLOR).allow('', null),
      accent: Joi.string().pattern(HEX_COLOR).allow('', null),
      bg: Joi.string().pattern(HEX_COLOR).allow('', null),
      text: Joi.string().pattern(HEX_COLOR).allow('', null),
      headingFont: Joi.string().max(80).allow('', null),
      bodyFont: Joi.string().max(80).allow('', null),
    })
  ),
  brandAssets: brandAssetsSchema,
  metaDescription: Joi.string().max(300).allow('', null),
  ogImage: Joi.string().max(1000).allow('', null),
  mapEmbed: Joi.string().max(4000).allow('', null),
  websiteEnabled: Joi.boolean(),
}).unknown(true);

/** Merge branch brand-asset overrides over org defaults (legacy `logo` as base fallback). */
function resolveBrandAssets(org: any, branch: any | null): IBrandAssets {
  const orgAssets: IBrandAssets = org?.brandAssets || {};
  const branchAssets: IBrandAssets = branch?.brandAssets || {};
  const fallbackLogo = branch?.logo || org?.logo || undefined;
  const pick = (key: keyof IBrandAssets) => {
    const fromBranch = branchAssets[key];
    const fromOrg = orgAssets[key];
    const chosen = fromBranch?.url ? fromBranch : fromOrg;
    if (key === 'logo' && !chosen?.url && fallbackLogo) return { url: fallbackLogo };
    return chosen && chosen.url ? { url: chosen.url, width: chosen.width, height: chosen.height } : undefined;
  };
  return { logo: pick('logo'), whiteLogo: pick('whiteLogo'), seal: pick('seal') };
}

function canAccessOrg(req: AuthenticatedRequest, orgId: string): boolean {
  if (req.user!.role === 'platform_admin') return true;
  return req.user!.organizationId?.toString() === orgId;
}

/**
 * Resolved brand assets for the current org (+ optional branch overrides via
 * ?branchId=). Any authenticated member can read; makers use this.
 */
router.get('/:id/brand-assets', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id).select('logo brandAssets');
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  if (!canAccessOrg(req, (organization._id as any).toString())) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  let branch: any = null;
  const branchId = (req.query.branchId as string) || undefined;
  if (branchId) {
    branch = await Branch.findOne({ _id: branchId, organizationId: organization._id }).select('logo brandAssets');
  }

  res.json({
    success: true,
    data: {
      resolved: resolveBrandAssets(organization, branch),
      organization: (organization as any).brandAssets || {},
      branch: branch ? branch.brandAssets || {} : null,
    },
  });
});

/** Update the org-level brand asset library. */
router.put('/:id/brand-assets', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  if (!canAccessOrg(req, (organization._id as any).toString())) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  const { error, value } = brandAssetsSchema.validate(req.body, { stripUnknown: true });
  if (error) {
    res.status(400).json({ success: false, message: error.details[0].message });
    return;
  }

  const existingBrandAssets = organization.brandAssets ? (organization.brandAssets as any).toObject() : {};
  organization.brandAssets = { ...existingBrandAssets, ...value };
  organization.markModified('brandAssets');
  // Keep the legacy logo in sync so older consumers keep working.
  if (value.logo?.url) organization.logo = value.logo.url;
  await organization.save();

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'update',
    module: 'organizations',
    details: `Updated brand assets for: ${organization.name}`,
    ipAddress: req.ip,
    organizationId: organization._id
  });

  revalidateWebsite('org-resolve');

  res.json({ success: true, data: organization.brandAssets, message: 'Brand assets updated successfully' });
});

// Update organization
router.put('/:id', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }

  // org_admin can only update their own organization
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  // Validate the branding/theme surface of the payload (unknown keys pass through).
  const brandingCheck = orgBrandingSchema.validate(req.body);
  if (brandingCheck.error) {
    res.status(400).json({ success: false, message: brandingCheck.error.details[0].message });
    return;
  }

  const { name, code, address, phone, email, website, logo, status, subscriptionPlan, maxBranches,
    taxId, taxLabel, currency, currencySymbol, country, state, city, pincode,
    registrationNumber, footerText,
    favicon, pageTitle, tagline, sidebarLogo, receiptLogo, primaryColor,
    secondaryColor, accentColor, bgColor, textColor, themePreset, fontFamily,
    headingFont, bodyFont, siteTemplate, customPresets, brandAssets,
    metaDescription, ogImage, mapEmbed, socialLinks, websiteEnabled } = req.body;

  // Check for duplicate code or email (exclude current)
  if (code || email) {
    const duplicateQuery: any[] = [];
    if (code) duplicateQuery.push({ code: code.toUpperCase() });
    if (email) duplicateQuery.push({ email: email.toLowerCase() });

    const existing = await Organization.findOne({
      _id: { $ne: req.params.id },
      $or: duplicateQuery
    });

    if (existing) {
      const field = existing.code === code?.toUpperCase() ? 'code' : 'email';
      res.status(400).json({
        success: false,
        message: `Organization with this ${field} already exists`
      });
      return;
    }
  }

  // org_admin cannot change status or subscription
  const updateData: any = { name, code, address, phone, email, website, logo,
    taxId, taxLabel, currency, currencySymbol, country, state, city, pincode,
    registrationNumber, footerText,
    favicon, pageTitle, tagline, sidebarLogo, receiptLogo, primaryColor,
    secondaryColor, accentColor, bgColor, textColor, themePreset, fontFamily,
    headingFont, bodyFont, siteTemplate, customPresets, brandAssets,
    metaDescription, ogImage, mapEmbed, socialLinks, websiteEnabled };
  if (req.user!.role === 'platform_admin') {
    updateData.status = status;
    updateData.subscriptionPlan = subscriptionPlan;
    updateData.maxBranches = maxBranches;
  }

  // Remove undefined fields
  Object.keys(updateData).forEach(key => updateData[key] === undefined && delete updateData[key]);

  const updated = await Organization.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true });

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'update',
    module: 'organizations',
    details: `Updated organization: ${updated!.name}`,
    ipAddress: req.ip,
    organizationId: organization._id
  });

  // Branding/theme changes affect the public site's cached org resolution.
  revalidateWebsite('org-resolve');

  res.json({ success: true, data: updated, message: 'Organization updated successfully' });
});

// Generate (or rotate) the public website API key for an organization.
// Used by non-SSR / third-party clients of the public website API.
router.post('/:id/public-api-key', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }

  // org_admin can only rotate their own organization's key
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  const publicApiKey = `pk_${crypto.randomBytes(24).toString('hex')}`;
  organization.publicApiKey = publicApiKey;
  await organization.save();

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'update',
    module: 'organizations',
    details: `Generated public website API key for: ${organization.name}`,
    ipAddress: req.ip,
    organizationId: organization._id
  });

  res.json({ success: true, data: { publicApiKey }, message: 'Public API key generated successfully' });
});

// ── Payment gateway (Razorpay / Stripe) settings ─────────────────────────

/** Returns gateway settings with secrets masked (never exposed). */
router.get('/:id/payment-gateway', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id).select('+paymentGateway.keySecret +paymentGateway.webhookSecret');
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  const pg: any = organization.paymentGateway || {};
  res.json({
    success: true,
    data: {
      provider: pg.provider === 'stripe' ? 'stripe' : 'razorpay',
      enabled: Boolean(pg.enabled),
      publicPaymentsEnabled: Boolean(pg.publicPaymentsEnabled),
      keyId: pg.keyId || '',
      hasKeySecret: Boolean(pg.keySecret),
      webhookConfigured: Boolean(pg.webhookConfigured),
      receiptNotifyEmail: pg.receiptNotifyEmail !== false,
      receiptNotifyWhatsApp: pg.receiptNotifyWhatsApp !== false,
      platformKeysAvailable: Boolean(
        (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) || process.env.STRIPE_SECRET_KEY
      ),
      webhookAutoSetupAvailable: Boolean(process.env.PUBLIC_API_URL),
    },
  });
});

/**
 * Updates gateway settings. Secrets are encrypted at rest and only changed when
 * a new value is sent. When keys change, the gateway webhook is re-registered
 * automatically so admins only ever have to paste API keys.
 */
router.put('/:id/payment-gateway', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id).select('+paymentGateway.keySecret +paymentGateway.webhookSecret');
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  const { provider, enabled, publicPaymentsEnabled, keyId, keySecret, receiptNotifyEmail, receiptNotifyWhatsApp } = req.body;
  const pg: any = organization.paymentGateway || {};
  const previousProvider = pg.provider === 'stripe' ? 'stripe' : 'razorpay';

  let credentialsChanged = false;
  let providerChanged = false;
  if (provider === 'razorpay' || provider === 'stripe') {
    if (previousProvider !== provider) {
      credentialsChanged = true;
      providerChanged = true;
    }
    pg.provider = provider;
  }
  if (typeof enabled === 'boolean') pg.enabled = enabled;
  if (typeof publicPaymentsEnabled === 'boolean') pg.publicPaymentsEnabled = publicPaymentsEnabled;
  if (typeof receiptNotifyEmail === 'boolean') pg.receiptNotifyEmail = receiptNotifyEmail;
  if (typeof receiptNotifyWhatsApp === 'boolean') pg.receiptNotifyWhatsApp = receiptNotifyWhatsApp;
  if (typeof keyId === 'string' && keyId.trim() !== (pg.keyId || '')) {
    pg.keyId = keyId.trim();
    credentialsChanged = true;
  }
  // Empty string clears the stored secret; undefined leaves it untouched.
  if (typeof keySecret === 'string') {
    pg.keySecret = keySecret.trim() ? encryptSecret(keySecret.trim()) : '';
    credentialsChanged = true;
  }
  if (credentialsChanged) {
    // Old webhook belongs to the previous keys/provider — force re-registration.
    pg.webhookConfigured = false;
    if (providerChanged) pg.webhookId = '';
  }

  organization.paymentGateway = pg;
  organization.markModified('paymentGateway');
  await organization.save();

  // Auto-register the webhook whenever payments are enabled but the hook isn't live yet.
  let webhook: { configured: boolean; message: string } | undefined;
  if (pg.enabled && !pg.webhookConfigured) {
    webhook = await setupGatewayWebhook((organization._id as any).toString());
  }

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'update',
    module: 'organizations',
    details: `Updated payment gateway settings (${pg.provider}) for: ${organization.name}`,
    ipAddress: req.ip,
    organizationId: organization._id
  });

  const fresh: any = (await Organization.findById(organization._id).select('+paymentGateway.keySecret').lean())?.paymentGateway || {};
  res.json({
    success: true,
    data: {
      provider: fresh.provider === 'stripe' ? 'stripe' : 'razorpay',
      enabled: Boolean(fresh.enabled),
      publicPaymentsEnabled: Boolean(fresh.publicPaymentsEnabled),
      keyId: fresh.keyId || '',
      hasKeySecret: Boolean(fresh.keySecret),
      webhookConfigured: Boolean(fresh.webhookConfigured),
      receiptNotifyEmail: fresh.receiptNotifyEmail !== false,
      receiptNotifyWhatsApp: fresh.receiptNotifyWhatsApp !== false,
      webhook,
    },
    message: 'Payment gateway settings updated successfully',
  });
});

/** Manually (re)register the gateway webhook. */
router.post('/:id/payment-gateway/setup-webhook', authenticate, authorize('platform_admin', 'org_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id).select('_id name');
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }
  if (req.user!.role === 'org_admin' && req.user!.organizationId?.toString() !== (organization._id as any).toString()) {
    res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
    return;
  }

  const result = await setupGatewayWebhook((organization._id as any).toString());
  res.status(result.configured ? 200 : 422).json({
    success: result.configured,
    message: result.message,
    data: { webhookConfigured: result.configured },
  });
});

// Delete organization (platform_admin only)
router.delete('/:id', authenticate, authorize('platform_admin'), async (req: AuthenticatedRequest, res: Response) => {
  const organization = await Organization.findById(req.params.id);
  if (!organization) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }

  await Organization.findByIdAndDelete(req.params.id);

  await ActivityLog.create({
    userId: req.user!._id,
    userName: req.user!.name,
    userRole: req.user!.role,
    action: 'delete',
    module: 'organizations',
    details: `Deleted organization: ${organization.name} (${organization.code})`,
    ipAddress: req.ip
  });

  res.json({ success: true, message: 'Organization deleted successfully' });
});

export default router;
