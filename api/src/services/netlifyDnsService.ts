/**
 * Netlify DNS Zones API service for automatically managing CNAME records.
 *
 * Use this for subdomains under your controlled base domain (e.g., school.d4dx.co).
 * When an org is assigned a subdomain, this service creates the CNAME automatically
 * pointing to your Netlify site so no manual DNS setup is needed.
 *
 * Required env vars:
 *   NETLIFY_TOKEN        — Same personal access token used by netlifyService
 *   NETLIFY_DNS_ZONE_ID  — DNS Zone ID for your base domain (Netlify → Domains → <your-domain>)
 *   NETLIFY_SITE_DOMAIN  — Your Netlify app domain (e.g. campus-management-app.netlify.app)
 *   DOMAIN_BASE          — Your base domain (e.g. d4dx.co)
 *
 * Prerequisites (one-time setup):
 *   1. Go to Netlify → Domains → Add domain (enter your base domain, e.g. d4dx.co)
 *   2. Netlify will show you nameservers (e.g. dns1.p01.nsone.net)
 *   3. At your domain registrar, update nameservers to Netlify's nameservers
 *   4. Wait for propagation (~24–48 h)
 *   5. Copy the Zone ID from Netlify → Domains → <domain> → DNS settings
 *   6. Set NETLIFY_DNS_ZONE_ID=<zone-id> in your .env
 */

const NETLIFY_API = 'https://api.netlify.com/api/v1';

interface DnsRecord {
  id: string;
  hostname: string;
  type: string;
  value: string;
  ttl: number;
}

interface DnsConfig {
  token: string;
  zoneId: string;
  siteDomain: string;
  baseDomain: string;
}

function getConfig(): DnsConfig | null {
  const token = process.env.NETLIFY_TOKEN;
  const zoneId = process.env.NETLIFY_DNS_ZONE_ID;
  // The CNAME value must point at the PUBLIC WEBSITE host (Next.js), falling
  // back to the legacy admin-site domain only if WEB_SITE_DOMAIN is unset.
  const siteDomain = (process.env.WEB_SITE_DOMAIN || process.env.NETLIFY_SITE_DOMAIN || '')
    .replace(/^https?:\/\//, '')
    .trim();
  const baseDomain = process.env.DOMAIN_BASE;
  if (!token || !zoneId || !baseDomain) return null;
  return { token, zoneId, siteDomain, baseDomain };
}

async function listDnsRecords(token: string, zoneId: string): Promise<DnsRecord[]> {
  const res = await fetch(`${NETLIFY_API}/dns_zones/${zoneId}/dns_records`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).message || `Netlify DNS list records failed: ${res.status}`);
  }
  return res.json() as Promise<DnsRecord[]>;
}

export const netlifyDnsService = {
  /**
   * Reserve a subdomain inside the Netlify DNS zone.
   *
   * When the zone is hosted on Netlify DNS and the parent site already aliases
   * to the same Netlify site, adding the site alias auto-creates a managed
   * NETLIFY-type record. Creating a manual CNAME at the same hostname
   * conflicts with that and leaves the domain stuck in "Netlify DNS
   * propagating…". So we only create a CNAME if neither a NETLIFY record nor
   * an unmanaged CNAME already exists — the alias-add step in
   * `netlifyService.addDomainAlias` is the preferred way to wire DNS.
   *
   * This call is now idempotent and safe: it returns success whether DNS is
   * set up via the managed NETLIFY record, an existing CNAME, or a freshly
   * created CNAME.
   */
  async createSubdomainRecord(
    hostname: string,
  ): Promise<{ success: boolean; message: string; recordId?: string }> {
    const cfg = getConfig();
    if (!cfg) {
      return {
        success: false,
        message: 'Netlify DNS not configured. Set NETLIFY_TOKEN, NETLIFY_DNS_ZONE_ID, and DOMAIN_BASE.',
      };
    }
    if (!cfg.siteDomain) {
      return {
        success: false,
        message: 'NETLIFY_SITE_DOMAIN is not set. Cannot determine CNAME target for DNS record.',
      };
    }

    try {
      const normalised = hostname.toLowerCase().trim();
      const records = await listDnsRecords(cfg.token, cfg.zoneId);

      // If Netlify already manages this hostname (NETLIFY record from a site
      // alias), DO NOT create a CNAME — the two records conflict.
      const managed = records.find(
        (r) => (r.type === 'NETLIFY' || r.type === 'NETLIFYv6') && r.hostname === normalised,
      );
      if (managed) {
        return {
          success: true,
          message: 'DNS managed by Netlify site alias (NETLIFY record present).',
          recordId: managed.id,
        };
      }

      // A previous run may have left a manual CNAME — that's fine on its own.
      const existingCname = records.find((r) => r.type === 'CNAME' && r.hostname === normalised);
      if (existingCname) {
        return { success: true, message: 'DNS CNAME record already exists.', recordId: existingCname.id };
      }

      // Nothing exists yet — create a CNAME as a safety net. The subsequent
      // `addDomainAlias` call will replace this with a managed NETLIFY record;
      // we remove our CNAME via `removeStrayCnameRecord` to avoid conflict.
      const res = await fetch(`${NETLIFY_API}/dns_zones/${cfg.zoneId}/dns_records`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'CNAME',
          hostname: normalised,
          value: cfg.siteDomain,
          ttl: 3600,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as any).message || `Netlify DNS create record failed: ${res.status}`);
      }

      const record = await res.json() as DnsRecord;
      return { success: true, message: `DNS CNAME record created: ${normalised} → ${cfg.siteDomain}`, recordId: record.id };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to create DNS record.' };
    }
  },

  /**
   * Delete any stray unmanaged CNAME for a hostname so that the Netlify-
   * managed NETLIFY record (created by the site-alias addition) is the only
   * authoritative record. Call this AFTER `netlifyService.addDomainAlias`
   * succeeds for a subdomain under the Netlify DNS zone.
   */
  async removeStrayCnameRecord(
    hostname: string,
  ): Promise<{ success: boolean; message: string; removed: boolean }> {
    const cfg = getConfig();
    if (!cfg) {
      return { success: false, message: 'Netlify DNS not configured.', removed: false };
    }

    try {
      const normalised = hostname.toLowerCase().trim();
      const records = await listDnsRecords(cfg.token, cfg.zoneId);
      const managed = records.find(
        (r) => (r.type === 'NETLIFY' || r.type === 'NETLIFYv6') && r.hostname === normalised,
      );
      // Only delete the manual CNAME when the managed NETLIFY record is in
      // place — otherwise we'd leave the host with no DNS at all.
      if (!managed) {
        return { success: true, message: 'No managed NETLIFY record yet; keeping CNAME.', removed: false };
      }
      const stray = records.find(
        (r) => r.type === 'CNAME' && r.hostname === normalised && !(r as any).managed,
      );
      if (!stray) {
        return { success: true, message: 'No stray CNAME to remove.', removed: false };
      }
      const res = await fetch(`${NETLIFY_API}/dns_zones/${cfg.zoneId}/dns_records/${stray.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${cfg.token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as any).message || `Netlify DNS delete record failed: ${res.status}`);
      }
      return { success: true, message: 'Stray CNAME removed; NETLIFY record is now authoritative.', removed: true };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to remove stray CNAME.', removed: false };
    }
  },

  /**
   * Remove every record (managed NETLIFY + unmanaged CNAME) we may have left
   * for a subdomain. Used when a domain mapping is deleted.
   */
  async removeSubdomainRecord(hostname: string): Promise<{ success: boolean; message: string }> {
    const cfg = getConfig();
    if (!cfg) {
      return { success: false, message: 'Netlify DNS not configured.' };
    }

    try {
      const normalised = hostname.toLowerCase().trim();
      const records = await listDnsRecords(cfg.token, cfg.zoneId);
      const matching = records.filter(
        (r) =>
          r.hostname === normalised &&
          (r.type === 'CNAME' || r.type === 'NETLIFY' || r.type === 'NETLIFYv6'),
      );
      if (matching.length === 0) {
        return { success: true, message: 'DNS record not found (nothing to remove).' };
      }

      // NETLIFY records are managed by Netlify and get auto-removed when the
      // site alias is removed — we delete only the unmanaged ones here so we
      // don't fight Netlify's own cleanup.
      const removable = matching.filter((r) => !(r as any).managed);
      for (const record of removable) {
        const res = await fetch(`${NETLIFY_API}/dns_zones/${cfg.zoneId}/dns_records/${record.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${cfg.token}` },
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error((body as any).message || `Netlify DNS delete record failed: ${res.status}`);
        }
      }

      return {
        success: true,
        message: removable.length
          ? `Removed ${removable.length} DNS record(s); managed records will be cleaned up by Netlify.`
          : 'Only managed Netlify records present; they will be removed when the alias is removed.',
      };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to remove DNS record.' };
    }
  },

  /**
   * Check whether a hostname has any usable record (managed NETLIFY or a
   * CNAME pointing at the Netlify site). Used by `/verify` and `/status`.
   */
  async getRecordStatus(
    hostname: string,
  ): Promise<{ exists: boolean; value?: string; recordId?: string; managed?: boolean; type?: string }> {
    const cfg = getConfig();
    if (!cfg) return { exists: false };

    try {
      const normalised = hostname.toLowerCase().trim();
      const records = await listDnsRecords(cfg.token, cfg.zoneId);
      // Prefer the Netlify-managed record over an unmanaged CNAME.
      const managed = records.find(
        (r) => (r.type === 'NETLIFY' || r.type === 'NETLIFYv6') && r.hostname === normalised,
      );
      if (managed) {
        return {
          exists: true,
          value: managed.value,
          recordId: managed.id,
          managed: true,
          type: managed.type,
        };
      }
      const cname = records.find((r) => r.type === 'CNAME' && r.hostname === normalised);
      if (cname) {
        return {
          exists: true,
          value: cname.value,
          recordId: cname.id,
          managed: false,
          type: 'CNAME',
        };
      }
      return { exists: false };
    } catch {
      return { exists: false };
    }
  },

  /**
   * Returns true if the given domain is a subdomain under the configured base domain.
   * e.g. "school.d4dx.co" is a subdomain of "d4dx.co".
   */
  isSubdomainOfBase(domain: string): boolean {
    const cfg = getConfig();
    if (!cfg) return false;
    return domain.toLowerCase().endsWith(`.${cfg.baseDomain.toLowerCase()}`);
  },

  /**
   * Extract the subdomain label from a full domain.
   * e.g. "school.d4dx.co" → "school" (when base is "d4dx.co").
   * Returns null if the domain is not under the base domain.
   */
  extractSubdomainLabel(domain: string): string | null {
    const cfg = getConfig();
    if (!cfg) return null;
    const suffix = `.${cfg.baseDomain.toLowerCase()}`;
    const norm = domain.toLowerCase();
    if (!norm.endsWith(suffix)) return null;
    return norm.slice(0, norm.length - suffix.length) || null;
  },

  /** The CNAME target value admins/users should point their domains to.
   * Prefers WEB_SITE_DOMAIN (public Next.js site) over the legacy
   * NETLIFY_SITE_DOMAIN (admin panel) so connected domains land on the
   * organization's public landing page, not the admin login page. */
  getCnameTarget(): string {
    const webSite = (process.env.WEB_SITE_DOMAIN || '').replace(/^https?:\/\//, '').trim();
    if (webSite) return webSite;
    return (process.env.NETLIFY_SITE_DOMAIN || '').replace(/^https?:\/\//, '').trim();
  },

  /** The configured base domain for subdomains. */
  getBaseDomain(): string {
    return process.env.DOMAIN_BASE || '';
  },

  /** Returns true if Netlify DNS Zone integration is fully configured. */
  isConfigured(): boolean {
    return Boolean(
      process.env.NETLIFY_TOKEN &&
        process.env.NETLIFY_DNS_ZONE_ID &&
        process.env.DOMAIN_BASE &&
        (process.env.WEB_SITE_DOMAIN || process.env.NETLIFY_SITE_DOMAIN),
    );
  },
};
