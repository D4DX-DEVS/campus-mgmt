/**
 * Cloudflare DNS service for automatically managing CNAME records.
 *
 * Use this when your base domain (e.g. d4dx.co) is authoritatively hosted on
 * Cloudflare — i.e. its nameservers are *.ns.cloudflare.com. In that case the
 * Netlify DNS Zones API is useless: any record created there lives in a shadow
 * zone nobody queries, because Cloudflare is the authority. This service writes
 * the CNAME into the real (Cloudflare) zone instead.
 *
 * IMPORTANT — records are created PROXIED-OFF ("DNS only", grey cloud). If the
 * record is proxied (orange cloud), Cloudflare hides the real CNAME target from
 * Netlify, so Netlify can't verify ownership or provision Let's Encrypt SSL, and
 * the domain stays stuck in "propagating…". DNS-only lets the hostname resolve
 * straight to Netlify so SSL provisions within minutes.
 *
 * Required env vars:
 *   CLOUDFLARE_API_TOKEN — API token with Zone:DNS Edit on your zone.
 *                          Create at: Cloudflare → My Profile → API Tokens →
 *                          Create Token → "Edit zone DNS" template → scope to
 *                          the d4dx.co zone.
 *   CLOUDFLARE_ZONE_ID   — Zone ID for your base domain. Found on the Cloudflare
 *                          dashboard → <your-domain> → Overview (right sidebar).
 *   DOMAIN_BASE          — Base domain for subdomains (e.g. d4dx.co).
 *   WEB_SITE_DOMAIN      — CNAME target: the public Netlify site host WITHOUT
 *                          https:// (e.g. campus-web-landing.netlify.app).
 *                          Falls back to NETLIFY_SITE_DOMAIN.
 */

const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4';

interface CfDnsRecord {
  id: string;
  name: string;
  type: string;
  content: string;
  proxied?: boolean;
  ttl: number;
}

interface CfConfig {
  token: string;
  zoneId: string;
  siteDomain: string;
  baseDomain: string;
}

function getConfig(): CfConfig | null {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const zoneId = process.env.CLOUDFLARE_ZONE_ID;
  const siteDomain = (process.env.WEB_SITE_DOMAIN || process.env.NETLIFY_SITE_DOMAIN || '')
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .trim();
  const baseDomain = process.env.DOMAIN_BASE;
  if (!token || !zoneId || !baseDomain) return null;
  return { token, zoneId, siteDomain, baseDomain };
}

async function cfFetch(token: string, path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${CLOUDFLARE_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || (body && body.success === false)) {
    const msg =
      (body?.errors && body.errors[0]?.message) ||
      body?.message ||
      `Cloudflare API request failed: ${res.status}`;
    throw new Error(msg);
  }
  return body;
}

async function findRecord(cfg: CfConfig, hostname: string): Promise<CfDnsRecord | null> {
  const body = await cfFetch(
    cfg.token,
    `/zones/${cfg.zoneId}/dns_records?type=CNAME&name=${encodeURIComponent(hostname)}`,
  );
  const records: CfDnsRecord[] = body.result || [];
  return records[0] || null;
}

export const cloudflareDnsService = {
  /**
   * Create (or repair) the CNAME for a subdomain in Cloudflare, pointing at the
   * Netlify site and forced to DNS-only so Netlify can verify + provision SSL.
   * Idempotent: if a record already exists it is reused, and if it exists but is
   * proxied it gets patched to DNS-only.
   */
  async createSubdomainRecord(
    hostname: string,
  ): Promise<{ success: boolean; message: string; recordId?: string }> {
    const cfg = getConfig();
    if (!cfg) {
      return {
        success: false,
        message:
          'Cloudflare DNS not configured. Set CLOUDFLARE_API_TOKEN, CLOUDFLARE_ZONE_ID, and DOMAIN_BASE.',
      };
    }
    if (!cfg.siteDomain) {
      return {
        success: false,
        message: 'WEB_SITE_DOMAIN is not set. Cannot determine CNAME target for DNS record.',
      };
    }

    try {
      const normalised = hostname.toLowerCase().trim();
      const existing = await findRecord(cfg, normalised);

      if (existing) {
        // Repair a proxied or mis-pointed record so Netlify can verify it.
        const needsUpdate =
          existing.proxied === true ||
          existing.content.toLowerCase().replace(/\.$/, '') !==
            cfg.siteDomain.toLowerCase().replace(/\.$/, '');
        if (needsUpdate) {
          await cfFetch(cfg.token, `/zones/${cfg.zoneId}/dns_records/${existing.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              type: 'CNAME',
              name: normalised,
              content: cfg.siteDomain,
              proxied: false,
              ttl: 1, // 1 = "Auto"
            }),
          });
          return {
            success: true,
            message: `DNS CNAME record repaired (DNS-only): ${normalised} → ${cfg.siteDomain}`,
            recordId: existing.id,
          };
        }
        return { success: true, message: 'DNS CNAME record already exists.', recordId: existing.id };
      }

      const body = await cfFetch(cfg.token, `/zones/${cfg.zoneId}/dns_records`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'CNAME',
          name: normalised,
          content: cfg.siteDomain,
          proxied: false, // DNS-only so Netlify can issue SSL
          ttl: 1, // 1 = "Auto"
        }),
      });

      return {
        success: true,
        message: `DNS CNAME record created (DNS-only): ${normalised} → ${cfg.siteDomain}`,
        recordId: body.result?.id,
      };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to create DNS record.' };
    }
  },

  /**
   * No managed-record/stray-CNAME concept on Cloudflare (Netlify aliasing does
   * not create any Cloudflare record). Kept for interface parity with
   * netlifyDnsService so the route logic is provider-agnostic.
   */
  async removeStrayCnameRecord(
    _hostname: string,
  ): Promise<{ success: boolean; message: string; removed: boolean }> {
    return { success: true, message: 'No stray CNAME concept on Cloudflare.', removed: false };
  },

  /** Remove the CNAME for a subdomain when its mapping is deleted. */
  async removeSubdomainRecord(hostname: string): Promise<{ success: boolean; message: string }> {
    const cfg = getConfig();
    if (!cfg) return { success: false, message: 'Cloudflare DNS not configured.' };

    try {
      const normalised = hostname.toLowerCase().trim();
      const existing = await findRecord(cfg, normalised);
      if (!existing) {
        return { success: true, message: 'DNS record not found (nothing to remove).' };
      }
      await cfFetch(cfg.token, `/zones/${cfg.zoneId}/dns_records/${existing.id}`, {
        method: 'DELETE',
      });
      return { success: true, message: `Removed DNS record for ${normalised}.` };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to remove DNS record.' };
    }
  },

  /** Whether the hostname has a CNAME record in Cloudflare. */
  async getRecordStatus(
    hostname: string,
  ): Promise<{ exists: boolean; value?: string; recordId?: string; managed?: boolean; type?: string }> {
    const cfg = getConfig();
    if (!cfg) return { exists: false };
    try {
      const normalised = hostname.toLowerCase().trim();
      const existing = await findRecord(cfg, normalised);
      if (existing) {
        return {
          exists: true,
          value: existing.content,
          recordId: existing.id,
          managed: false, // Cloudflare records are not Netlify-managed
          type: 'CNAME',
        };
      }
      return { exists: false };
    } catch {
      return { exists: false };
    }
  },

  isSubdomainOfBase(domain: string): boolean {
    const cfg = getConfig();
    if (!cfg) return false;
    return domain.toLowerCase().endsWith(`.${cfg.baseDomain.toLowerCase()}`);
  },

  extractSubdomainLabel(domain: string): string | null {
    const cfg = getConfig();
    if (!cfg) return null;
    const suffix = `.${cfg.baseDomain.toLowerCase()}`;
    const norm = domain.toLowerCase();
    if (!norm.endsWith(suffix)) return null;
    return norm.slice(0, norm.length - suffix.length) || null;
  },

  getCnameTarget(): string {
    const webSite = (process.env.WEB_SITE_DOMAIN || '').replace(/^https?:\/\//, '').trim();
    if (webSite) return webSite;
    return (process.env.NETLIFY_SITE_DOMAIN || '').replace(/^https?:\/\//, '').trim();
  },

  getBaseDomain(): string {
    return process.env.DOMAIN_BASE || '';
  },

  /** True when Cloudflare DNS automation is fully configured. */
  isConfigured(): boolean {
    return Boolean(
      process.env.CLOUDFLARE_API_TOKEN &&
        process.env.CLOUDFLARE_ZONE_ID &&
        process.env.DOMAIN_BASE &&
        (process.env.WEB_SITE_DOMAIN || process.env.NETLIFY_SITE_DOMAIN),
    );
  },
};
