import express, { Response } from 'express';
import Joi from 'joi';
import { DomainMapping } from '../models/DomainMapping';
import { Organization } from '../models/Organization';
import { authenticate, authorize } from '../middleware/auth';
import { AuthenticatedRequest } from '../types';
import { ActivityLog } from '../models/ActivityLog';
import { netlifyService } from '../services/netlifyService';
import { netlifyDnsService } from '../services/netlifyDnsService';

const router = express.Router();

// ─── VALIDATION ──────────────────────────────────────────────────────
const domainRegex = /^(?!-)[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

const createDomainSchema = Joi.object({
  domain: Joi.string().required().trim().lowercase().pattern(domainRegex).message('Invalid domain format'),
  domainType: Joi.string().valid('subdomain', 'custom').required(),
  organizationId: Joi.string().required(),
  isPrimary: Joi.boolean().default(false),
});

const updateDomainSchema = Joi.object({
  isPrimary: Joi.boolean(),
  status: Joi.string().valid('active', 'inactive'),
});

// ─── PUBLIC: Resolve domain → organization branding ──────────────────
// This does NOT require authentication – the login page calls it
router.get('/resolve', async (req: express.Request, res: Response) => {
  const { domain } = req.query;
  if (!domain || typeof domain !== 'string') {
    res.status(400).json({ success: false, message: 'Please provide a domain to look up.' });
    return;
  }

  const mapping = await DomainMapping.findOne({
    domain: domain.toLowerCase().trim(),
    status: 'active',
  });

  if (!mapping) {
    res.json({
      success: true,
      data: {
        resolved: false,
        organizationId: null,
        organizationName: 'CampusWise',
        organizationLogo: null,
        tagline: 'Institution Management System',
        favicon: null,
        pageTitle: null,
        sidebarLogo: null,
        primaryColor: null,
      },
    });
    return;
  }

  const org = await Organization.findById(mapping.organizationId).select(
    'name logo code address phone email website favicon pageTitle tagline sidebarLogo primaryColor'
  );

  if (!org || org.status === 'inactive') {
    res.json({
      success: true,
      data: {
        resolved: false,
        organizationId: null,
        organizationName: 'CampusWise',
        organizationLogo: null,
        tagline: 'Institution Management System',
        favicon: null,
        pageTitle: null,
        sidebarLogo: null,
        primaryColor: null,
      },
    });
    return;
  }

  res.json({
    success: true,
    data: {
      resolved: true,
      organizationId: org._id,
      organizationName: org.name,
      organizationLogo: org.logo || null,
      organizationCode: org.code,
      tagline: (org as any).tagline || org.website || '',
      favicon: (org as any).favicon || null,
      pageTitle: (org as any).pageTitle || null,
      sidebarLogo: (org as any).sidebarLogo || null,
      primaryColor: (org as any).primaryColor || null,
    },
  });
});

// ─── PUBLIC: Get CNAME target info ───────────────────────────────────
// Frontend uses this to show the correct CNAME value in the setup guide
router.get('/config', (_req: express.Request, res: Response) => {
  res.json({
    success: true,
    data: {
      cnameTarget: netlifyDnsService.getCnameTarget(),
      baseDomain: netlifyDnsService.getBaseDomain(),
      dnsAutoConfigured: netlifyDnsService.isConfigured(),
    },
  });
});

// ─── GET domains for an organization ────────────────────────────────
router.get(
  '/',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const query: any = {};

    if (req.user!.role === 'org_admin') {
      query.organizationId = req.user!.organizationId;
    } else if (req.query.organizationId) {
      query.organizationId = req.query.organizationId;
    }

    const domains = await DomainMapping.find(query)
      .populate('organizationId', 'name code logo')
      .sort({ isPrimary: -1, createdAt: -1 });

    res.json({ success: true, data: domains });
  }
);

// ─── CREATE domain mapping ──────────────────────────────────────────
router.post(
  '/',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { error, value } = createDomainSchema.validate(req.body);
    if (error) {
      res.status(400).json({ success: false, message: error.details[0].message });
      return;
    }

    // org_admin can only create for their own org
    if (req.user!.role === 'org_admin') {
      value.organizationId = req.user!.organizationId;
    }

    // Verify organization exists
    const org = await Organization.findById(value.organizationId);
    if (!org) {
      res.status(404).json({ success: false, message: 'Organization was not found.' });
      return;
    }

    // Check duplicate domain
    const existing = await DomainMapping.findOne({ domain: value.domain });
    if (existing) {
      res.status(400).json({ success: false, message: 'This domain is already mapped to an organization.' });
      return;
    }

    // If isPrimary, unset other primaries for this org
    if (value.isPrimary) {
      await DomainMapping.updateMany(
        { organizationId: value.organizationId, isPrimary: true },
        { isPrimary: false }
      );
    }

    const domainDoc = await DomainMapping.create({
      ...value,
      createdBy: req.user!._id,
    });

    const steps: Array<{ step: string; success: boolean; message: string }> = [];

    const isAutoSubdomain =
      value.domainType === 'subdomain' &&
      netlifyDnsService.isSubdomainOfBase(value.domain) &&
      netlifyDnsService.isConfigured();

    // Register domain alias in Netlify FIRST. When the parent zone is on
    // Netlify DNS, this also auto-creates a managed NETLIFY-type DNS record
    // for the hostname — that's the canonical wiring and avoids the CNAME-vs-
    // NETLIFY-record conflict that leaves domains stuck in "propagating…".
    const netlifyResult = await netlifyService.addDomainAlias(value.domain);
    steps.push({ step: 'netlify_alias', ...netlifyResult });
    if (!netlifyResult.success) {
      console.warn(`[Netlify] Could not register domain alias "${value.domain}": ${netlifyResult.message}`);
    }

    if (isAutoSubdomain) {
      // The alias-add above will (almost always) be enough — Netlify creates
      // the managed NETLIFY record. We confirm it landed; if for some reason
      // it hasn't shown up yet, we fall back to a manual CNAME as a safety
      // net so the hostname resolves while Netlify catches up.
      const status = await netlifyDnsService.getRecordStatus(value.domain);
      if (status.exists && status.managed) {
        steps.push({
          step: 'dns_record',
          success: true,
          message: `Netlify-managed DNS record present → ${status.value}`,
        });
        // Remove any stray manual CNAME from earlier runs so it can't shadow
        // the managed record.
        const cleanup = await netlifyDnsService.removeStrayCnameRecord(value.domain);
        if (cleanup.removed) {
          steps.push({ step: 'dns_cleanup', success: true, message: cleanup.message });
        }
      } else {
        // No managed record yet — create a CNAME as a safety net. The
        // CNAME will be cleaned up next time the user verifies once Netlify
        // promotes it to a managed NETLIFY record.
        const dnsResult = await netlifyDnsService.createSubdomainRecord(value.domain);
        steps.push({ step: 'dns_record', ...dnsResult });
        if (!dnsResult.success) {
          console.warn(`[NetlifyDNS] Could not provision DNS for "${value.domain}": ${dnsResult.message}`);
        }
      }
    }

    // If everything is wired (alias added + DNS record exists), mark active.
    // SSL still takes a few minutes to provision — that's tracked separately.
    if (isAutoSubdomain && steps.every((s) => s.success)) {
      domainDoc.status = 'active';
      domainDoc.sslStatus = 'pending';
      domainDoc.verifiedAt = new Date();
      await domainDoc.save();
    }

    await ActivityLog.create({
      action: 'create',
      module: 'domain-mapping',
      details: `Domain "${value.domain}" mapped to organization "${org.name}"`,
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      organizationId: value.organizationId,
    });

    res.status(201).json({
      success: true,
      data: domainDoc,
      netlify: netlifyResult,
      steps,
    });
  }
);

// ─── UPDATE domain mapping ──────────────────────────────────────────
router.put(
  '/:id',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { error, value } = updateDomainSchema.validate(req.body);
    if (error) {
      res.status(400).json({ success: false, message: error.details[0].message });
      return;
    }

    const domainDoc = await DomainMapping.findById(req.params.id);
    if (!domainDoc) {
      res.status(404).json({ success: false, message: 'Domain mapping was not found.' });
      return;
    }

    // org_admin can only update their own org's domains
    if (
      req.user!.role === 'org_admin' &&
      domainDoc.organizationId.toString() !== req.user!.organizationId?.toString()
    ) {
      res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
      return;
    }

    // If setting as primary, unset others
    if (value.isPrimary) {
      await DomainMapping.updateMany(
        { organizationId: domainDoc.organizationId, isPrimary: true, _id: { $ne: domainDoc._id } },
        { isPrimary: false }
      );
    }

    Object.assign(domainDoc, value);
    await domainDoc.save();

    await ActivityLog.create({
      action: 'update',
      module: 'domain-mapping',
      details: `Domain mapping "${domainDoc.domain}" updated`,
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      organizationId: domainDoc.organizationId,
    });

    res.json({ success: true, data: domainDoc });
  }
);

// ─── DELETE domain mapping ──────────────────────────────────────────
router.delete(
  '/:id',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const domainDoc = await DomainMapping.findById(req.params.id);
    if (!domainDoc) {
      res.status(404).json({ success: false, message: 'Domain mapping was not found.' });
      return;
    }

    if (
      req.user!.role === 'org_admin' &&
      domainDoc.organizationId.toString() !== req.user!.organizationId?.toString()
    ) {
      res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
      return;
    }

    await DomainMapping.findByIdAndDelete(req.params.id);

    // Remove DNS record if this is an auto-managed subdomain
    if (
      domainDoc.domainType === 'subdomain' &&
      netlifyDnsService.isSubdomainOfBase(domainDoc.domain) &&
      netlifyDnsService.isConfigured()
    ) {
      await netlifyDnsService.removeSubdomainRecord(domainDoc.domain).catch((err: any) =>
        console.warn(`[NetlifyDNS] Could not remove CNAME for "${domainDoc.domain}": ${err.message}`)
      );
    }

    // Remove domain alias from Netlify
    await netlifyService.removeDomainAlias(domainDoc.domain).catch((err: any) =>
      console.warn(`[Netlify] Could not remove domain alias "${domainDoc.domain}": ${err.message}`)
    );

    await ActivityLog.create({
      action: 'delete',
      module: 'domain-mapping',
      details: `Domain mapping "${domainDoc.domain}" removed`,
      userId: req.user!._id,
      userName: req.user!.name,
      userRole: req.user!.role,
      organizationId: domainDoc.organizationId,
    });

    res.json({ success: true, message: 'Domain mapping deleted.' });
  }
);

// ─── VERIFY domain (DNS check + Netlify registration) ───────────────
router.post(
  '/:id/verify',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const domainDoc = await DomainMapping.findById(req.params.id);
    if (!domainDoc) {
      res.status(404).json({ success: false, message: 'Domain mapping was not found.' });
      return;
    }

    if (
      req.user!.role === 'org_admin' &&
      domainDoc.organizationId.toString() !== req.user!.organizationId?.toString()
    ) {
      res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
      return;
    }

    const domainName = domainDoc.domain;
    const cnameTarget = netlifyDnsService.getCnameTarget();
    const isAutoSubdomain =
      domainDoc.domainType === 'subdomain' &&
      netlifyDnsService.isSubdomainOfBase(domainName) &&
      netlifyDnsService.isConfigured();

    try {
      const dns = await import('dns');
      const { promisify } = await import('util');

      let dnsVerified = false;
      let dnsMessage = '';

      if (isAutoSubdomain) {
        // For auto-managed subdomains, check the Netlify DNS record directly
        const recordStatus = await netlifyDnsService.getRecordStatus(domainName);
        dnsVerified = recordStatus.exists;
        dnsMessage = recordStatus.exists
          ? `DNS record found: ${domainName} → ${recordStatus.value}`
          : `DNS record not found in Netlify DNS. It may still be propagating.`;
      } else {
        // For custom domains, verify the CNAME points to the correct Netlify target
        try {
          const resolveCname = promisify(dns.resolveCname);
          const cnameRecords = await resolveCname(domainName);
          const normalTarget = cnameTarget.toLowerCase().replace(/\.$/, '');
          const matched = cnameRecords.some(
            (r) => r.toLowerCase().replace(/\.$/, '') === normalTarget
          );
          if (matched) {
            dnsVerified = true;
            dnsMessage = `CNAME verified: ${domainName} → ${cnameRecords[0]}`;
          } else {
            dnsVerified = false;
            dnsMessage = cnameTarget
              ? `CNAME points to "${cnameRecords[0]}" but should point to "${cnameTarget}". Update your DNS record.`
              : `CNAME found (${cnameRecords[0]}) but NETLIFY_SITE_DOMAIN is not configured on the server.`;
          }
        } catch {
          // CNAME lookup failed; try A-record as fallback for apex domains
          try {
            const resolve4 = promisify(dns.resolve4);
            await resolve4(domainName);
            dnsVerified = true;
            dnsMessage = `Domain resolves via A record. Note: CNAME is preferred for Netlify domains.`;
          } catch {
            dnsVerified = false;
            dnsMessage = cnameTarget
              ? `DNS not resolving. Create a CNAME record: ${domainName} → ${cnameTarget}`
              : `DNS not resolving. Ensure the domain points to your Netlify site.`;
          }
        }
      }

      if (!dnsVerified) {
        domainDoc.status = 'pending_verification';
        domainDoc.sslStatus = 'pending';
        await domainDoc.save();

        res.json({
          success: false,
          message: dnsMessage,
          data: domainDoc,
          details: {
            dnsVerified: false,
            netlifyRegistered: false,
            sslStatus: 'pending',
            cnameTarget,
          },
        });
        return;
      }

      // DNS verified — ensure domain is registered with Netlify as a site alias
      const netlifyResult = await netlifyService.addDomainAlias(domainName);
      if (!netlifyResult.success) {
        console.warn(`[Netlify] Could not register domain alias on verify "${domainName}": ${netlifyResult.message}`);
      }

      // For auto-subdomains, the alias-add auto-creates a managed NETLIFY
      // record. Any stray manual CNAME from earlier runs must be removed —
      // otherwise the two records fight and the domain stays "propagating".
      if (isAutoSubdomain) {
        await netlifyDnsService
          .removeStrayCnameRecord(domainName)
          .catch((err: any) =>
            console.warn(`[NetlifyDNS] Stray CNAME cleanup failed for "${domainName}": ${err.message}`),
          );
      }

      // Check SSL status for this specific domain
      const sslStatus = await netlifyService.getDomainSslStatus(domainName);

      domainDoc.status = 'active';
      domainDoc.sslStatus = sslStatus;
      domainDoc.verifiedAt = new Date();
      await domainDoc.save();

      const netlifyRegistered = netlifyResult.success || netlifyResult.code === 'ALREADY_EXISTS';

      res.json({
        success: true,
        message: netlifyRegistered
          ? 'Domain verified and registered with Netlify. SSL will be active within a few minutes.'
          : `DNS verified but Netlify registration failed: ${netlifyResult.message}`,
        data: domainDoc,
        details: {
          dnsVerified: true,
          dnsMessage,
          netlifyRegistered,
          netlifyMessage: netlifyResult.message,
          sslStatus,
          cnameTarget,
        },
      });
    } catch (err: any) {
      domainDoc.status = 'pending_verification';
      domainDoc.sslStatus = 'pending';
      await domainDoc.save();

      res.json({
        success: false,
        message: 'Domain verification failed. Please check your DNS configuration.',
        data: domainDoc,
        details: {
          dnsVerified: false,
          cnameTarget,
          error: err.message,
        },
      });
    }
  }
);

// ─── GET real-time domain status ─────────────────────────────────────
router.get(
  '/:id/status',
  authenticate,
  authorize('platform_admin', 'org_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const domainDoc = await DomainMapping.findById(req.params.id);
    if (!domainDoc) {
      res.status(404).json({ success: false, message: 'Domain mapping was not found.' });
      return;
    }

    if (
      req.user!.role === 'org_admin' &&
      domainDoc.organizationId.toString() !== req.user!.organizationId?.toString()
    ) {
      res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
      return;
    }

    const domainName = domainDoc.domain;
    const cnameTarget = netlifyDnsService.getCnameTarget();
    const isAutoSubdomain =
      domainDoc.domainType === 'subdomain' &&
      netlifyDnsService.isSubdomainOfBase(domainName) &&
      netlifyDnsService.isConfigured();

    // Check DNS
    let dnsConfigured = false;
    let dnsMessage = '';
    try {
      if (isAutoSubdomain) {
        const recordStatus = await netlifyDnsService.getRecordStatus(domainName);
        dnsConfigured = recordStatus.exists;
        dnsMessage = recordStatus.exists
          ? `CNAME → ${recordStatus.value}`
          : 'DNS record not found in Netlify DNS';
      } else {
        const dns = await import('dns');
        const { promisify } = await import('util');
        const resolveCname = promisify(dns.resolveCname);
        try {
          const records = await resolveCname(domainName);
          const normalTarget = cnameTarget.toLowerCase().replace(/\.$/, '');
          dnsConfigured = records.some((r) => r.toLowerCase().replace(/\.$/, '') === normalTarget);
          dnsMessage = dnsConfigured
            ? `CNAME → ${records[0]}`
            : `CNAME points to ${records[0]}, expected ${cnameTarget}`;
        } catch {
          const resolve4 = promisify(dns.resolve4);
          try {
            await resolve4(domainName);
            dnsConfigured = true;
            dnsMessage = 'Resolves via A record';
          } catch {
            dnsConfigured = false;
            dnsMessage = 'Domain not resolving';
          }
        }
      }
    } catch {
      dnsConfigured = false;
      dnsMessage = 'DNS check failed';
    }

    // Check Netlify alias registration
    const netlifyRegistered = await netlifyService.isDomainRegistered(domainName);

    // If this is an auto-subdomain and the alias is registered, the managed
    // NETLIFY record is authoritative — opportunistically remove any stray
    // manual CNAME we may have left from earlier code so the two records
    // don't fight. Failing silently is fine, it's just a heal.
    if (isAutoSubdomain && netlifyRegistered) {
      await netlifyDnsService.removeStrayCnameRecord(domainName).catch(() => {});
    }

    // Check SSL
    const sslStatus = await netlifyService.getDomainSslStatus(domainName);

    // Auto-update domain record if everything is now configured
    if (dnsConfigured && netlifyRegistered && domainDoc.status !== 'active') {
      domainDoc.status = 'active';
      domainDoc.sslStatus = sslStatus;
      domainDoc.verifiedAt = new Date();
      await domainDoc.save();
    } else if (sslStatus !== domainDoc.sslStatus) {
      domainDoc.sslStatus = sslStatus;
      await domainDoc.save();
    }

    res.json({
      success: true,
      data: {
        domain: domainName,
        domainType: domainDoc.domainType,
        status: domainDoc.status,
        dnsConfigured,
        dnsMessage,
        netlifyRegistered,
        sslStatus,
        cnameTarget,
        isAutoManaged: isAutoSubdomain,
        verifiedAt: domainDoc.verifiedAt,
      },
    });
  }
);

export default router;
