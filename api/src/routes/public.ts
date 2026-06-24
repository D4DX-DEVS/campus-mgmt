import express, { Request, Response } from 'express';
import { Organization } from '../models/Organization';
import { WebsiteContent } from '../models/WebsiteContent';
import {
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGallery,
  WebsiteTestimonial,
} from '../models/WebsiteSections';
import { ContactMessage } from '../models/ContactMessage';
import { publicAuth, PublicRequest, resolveDomainToOrgId } from '../middleware/publicAuth';

const router = express.Router();

/**
 * READ-ONLY public website API.
 *
 * Scope (ZENITHIA_INTEGRATION_PLAN.md §3, Decision #3): exposes ONLY public
 * marketing site content + branding. There are intentionally NO student/staff/
 * class endpoints here — student & staff PII never crosses the public boundary.
 *
 * The `web/` Next.js SSR site reads Mongo directly and does not require this
 * API; it exists for non-SSR / native / third-party clients.
 */

// ─── Branding/theme payload shared by resolve endpoints ──────────────────
function brandingPayload(org: any) {
  return {
    organizationId: org._id,
    organizationName: org.name,
    organizationCode: org.code,
    logo: org.logo || null,
    sidebarLogo: org.sidebarLogo || null,
    favicon: org.favicon || null,
    pageTitle: org.pageTitle || null,
    tagline: org.tagline || org.website || '',
    // Theme
    primaryColor: org.primaryColor || null,
    secondaryColor: org.secondaryColor || null,
    accentColor: org.accentColor || null,
    bgColor: org.bgColor || null,
    textColor: org.textColor || null,
    themePreset: org.themePreset || 1,
    fontFamily: org.fontFamily || null,
    // SEO / social
    metaDescription: org.metaDescription || null,
    ogImage: org.ogImage || null,
    socialLinks: org.socialLinks || {},
    enabledFeatures: org.enabledFeatures || [],
  };
}

const BRANDING_FIELDS =
  'name code logo sidebarLogo favicon pageTitle tagline website primaryColor ' +
  'secondaryColor accentColor bgColor textColor themePreset fontFamily ' +
  'metaDescription ogImage socialLinks enabledFeatures status websiteEnabled';

// ─── PUBLIC: resolve a domain → org branding/theme (no key required) ─────
// Mirrors /api/domains/resolve but returns the full website theme payload.
router.get('/site/resolve', async (req: Request, res: Response) => {
  const domain = (req.query.domain as string) || '';
  const orgId = await resolveDomainToOrgId(domain);

  if (!orgId) {
    res.json({ success: true, data: { resolved: false } });
    return;
  }

  const org = await Organization.findById(orgId).select(BRANDING_FIELDS);
  if (!org || org.status === 'inactive' || !org.websiteEnabled) {
    res.json({ success: true, data: { resolved: false } });
    return;
  }

  res.json({ success: true, data: { resolved: true, ...brandingPayload(org) } });
});

// ─── PUBLIC: full site content (requires API key) ────────────────────────
router.get('/site/content', publicAuth, async (req: PublicRequest, res: Response) => {
  const organizationId = req.publicOrgId!;

  const [org, content, facilities, features, programs, gallery] = await Promise.all([
    Organization.findById(organizationId).select(BRANDING_FIELDS),
    WebsiteContent.findOne({ organizationId }).lean(),
    WebsiteFacility.find({ organizationId, published: true }).sort({ order: 1, createdAt: 1 }).lean(),
    WebsiteFeature.find({ organizationId, published: true }).sort({ order: 1, createdAt: 1 }).lean(),
    WebsiteProgram.find({ organizationId, published: true }).sort({ date: 1, createdAt: -1 }).lean(),
    WebsiteGallery.find({ organizationId, published: true }).sort({ order: 1, createdAt: -1 }).lean(),
  ]);

  if (!org) {
    res.status(404).json({ success: false, message: 'Organization was not found.' });
    return;
  }

  res.json({
    success: true,
    data: {
      branding: brandingPayload(org),
      content: content || null,
      facilities,
      features,
      programs,
      gallery,
    },
  });
});

// ─── PUBLIC: full landing-page bundle by org code (no key required) ─────
// Used by the admin panel's built-in landing-page renderer (/org/:code/landing).
// Returns only public marketing content — no student/staff PII.
router.get('/landing/:code', async (req: Request, res: Response) => {
  const code = (req.params.code || '').toUpperCase();
  if (!code) {
    res.status(400).json({ success: false, message: 'Org code is required.' });
    return;
  }

  const org = await Organization.findOne({ code }).select(
    BRANDING_FIELDS + ' code websiteEnabled status'
  );

  if (!org || org.status === 'inactive') {
    res.status(404).json({ success: false, message: 'Organization not found.' });
    return;
  }

  const organizationId = org._id;

  const [content, facilities, features, programs, gallery, testimonials] = await Promise.all([
    WebsiteContent.findOne({ organizationId }).lean(),
    WebsiteFacility.find({ organizationId, published: true }).sort({ order: 1, createdAt: 1 }).lean(),
    WebsiteFeature.find({ organizationId, published: true }).sort({ order: 1, createdAt: 1 }).lean(),
    WebsiteProgram.find({ organizationId, published: true }).sort({ date: 1, createdAt: -1 }).lean(),
    WebsiteGallery.find({ organizationId, published: true }).sort({ order: 1, createdAt: -1 }).lean(),
    WebsiteTestimonial.find({ organizationId, published: true }).sort({ order: 1, createdAt: -1 }).lean(),
  ]);

  res.json({
    success: true,
    data: {
      websiteEnabled: org.websiteEnabled !== false,
      branding: brandingPayload(org),
      content: content || null,
      facilities,
      features,
      programs,
      gallery,
      testimonials,
    },
  });
});

// ─── PUBLIC: contact form submission (requires API key) ──────────────────
router.post('/contact', publicAuth, async (req: PublicRequest, res: Response) => {
  const organizationId = req.publicOrgId!;
  const { name, email, phone, subject, message } = req.body || {};

  if (!name || !message) {
    res.status(400).json({ success: false, message: 'Name and message are required.' });
    return;
  }

  await ContactMessage.create({
    organizationId,
    name: String(name).trim(),
    email: String(email || '').trim().toLowerCase(),
    phone: String(phone || '').trim(),
    subject: String(subject || '').trim(),
    message: String(message).trim(),
  });

  res.status(201).json({ success: true, message: 'Thank you — your message has been received.' });
});

export default router;
