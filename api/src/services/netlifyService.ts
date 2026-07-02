/**
 * Netlify API service for managing domain aliases and SSL.
 *
 * When a custom domain is added in the admin panel, Netlify must know about it
 * so it can serve the app on that domain and provision SSL automatically.
 *
 * Required env vars:
 *   NETLIFY_TOKEN        — Personal access token from Netlify user settings
 *   WEB_NETLIFY_SITE_ID  — The ID of the PUBLIC WEBSITE Netlify site (Next.js).
 *                          Custom domains must alias to the website host, NOT
 *                          the admin panel, so visitors land on the org's
 *                          public site. Falls back to the legacy
 *                          NETLIFY_SITE_ID for backward compatibility.
 */

const NETLIFY_API = 'https://api.netlify.com/api/v1';

export interface NetlifyResult {
  success: boolean;
  message: string;
  code?: string; // 'NO_CREDS' | 'ALREADY_EXISTS' | 'API_ERROR'
}

function getCredentials(): { token: string; siteId: string } | null {
  const token = process.env.NETLIFY_TOKEN;
  // Prefer the public website site so connected domains resolve to the org's
  // public landing page. Fall back to the legacy single-site variable.
  const siteId = process.env.WEB_NETLIFY_SITE_ID || process.env.NETLIFY_SITE_ID;
  if (!token || !siteId) return null;
  return { token, siteId };
}

async function getSiteAliases(token: string, siteId: string): Promise<string[]> {
  const res = await fetch(`${NETLIFY_API}/sites/${siteId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).message || `Netlify GET site failed with status ${res.status}`);
  }
  const site = await res.json() as { domain_aliases?: string[] };
  return site.domain_aliases || [];
}

// Statuses Netlify returns transiently while a site/domain is mid-operation
// (e.g. SSL cert provisioning, or a domain just released by a delete). These
// are safe to retry — the same PUT usually succeeds moments later.
const TRANSIENT_STATUSES = new Set([409, 422, 429, 500, 502, 503, 504]);

class NetlifyApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'NetlifyApiError';
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function updateSiteAliasesOnce(token: string, siteId: string, aliases: string[]): Promise<void> {
  const res = await fetch(`${NETLIFY_API}/sites/${siteId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ domain_aliases: aliases }),
  });
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    let detail = '';
    try {
      const parsed = JSON.parse(raw);
      detail = parsed.message || parsed.error || (parsed.errors ? JSON.stringify(parsed.errors) : '');
    } catch {
      detail = raw.slice(0, 200);
    }
    throw new NetlifyApiError(
      res.status,
      detail
        ? `Netlify PUT site failed (${res.status}): ${detail}`
        : `Netlify PUT site failed with status ${res.status}`,
    );
  }
}

// Retry the alias PUT a few times on transient Netlify errors with backoff.
async function updateSiteAliases(token: string, siteId: string, aliases: string[]): Promise<void> {
  const maxAttempts = 4;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await updateSiteAliasesOnce(token, siteId, aliases);
      return;
    } catch (err) {
      lastErr = err;
      const status = err instanceof NetlifyApiError ? err.status : 0;
      if (!TRANSIENT_STATUSES.has(status) || attempt === maxAttempts) throw err;
      const backoff = 500 * 2 ** (attempt - 1); // 0.5s, 1s, 2s
      console.warn(`[Netlify] PUT aliases attempt ${attempt} failed (${status}); retrying in ${backoff}ms`);
      await sleep(backoff);
    }
  }
  throw lastErr;
}

export const netlifyService = {
  /**
   * Register a custom domain as an alias of the Netlify site.
   * Netlify will then serve the SPA on that domain and auto-provision SSL.
   */
  async addDomainAlias(domain: string): Promise<NetlifyResult> {
    const creds = getCredentials();
    if (!creds) {
      return {
        success: false,
        code: 'NO_CREDS',
        message: 'Netlify credentials (NETLIFY_TOKEN / NETLIFY_SITE_ID) are not configured on the server.',
      };
    }

    try {
      const normalised = domain.toLowerCase().trim();
      const existing = await getSiteAliases(creds.token, creds.siteId);

      if (existing.includes(normalised)) {
        return { success: true, code: 'ALREADY_EXISTS', message: 'Domain is already registered with Netlify.' };
      }

      await updateSiteAliases(creds.token, creds.siteId, [...existing, normalised]);
      return { success: true, message: 'Domain registered with Netlify. SSL will be provisioned shortly.' };
    } catch (err: any) {
      return { success: false, code: 'API_ERROR', message: err.message || 'Failed to register domain with Netlify.' };
    }
  },

  /**
   * Remove a custom domain alias from the Netlify site.
   */
  async removeDomainAlias(domain: string): Promise<NetlifyResult> {
    const creds = getCredentials();
    if (!creds) {
      return { success: false, code: 'NO_CREDS', message: 'Netlify credentials not configured.' };
    }

    try {
      const normalised = domain.toLowerCase().trim();
      const existing = await getSiteAliases(creds.token, creds.siteId);
      const updated = existing.filter((a) => a !== normalised);

      if (updated.length === existing.length) {
        return { success: true, message: 'Domain was not found in Netlify aliases (nothing to remove).' };
      }

      await updateSiteAliases(creds.token, creds.siteId, updated);
      return { success: true, message: 'Domain alias removed from Netlify.' };
    } catch (err: any) {
      return { success: false, code: 'API_ERROR', message: err.message || 'Failed to remove domain from Netlify.' };
    }
  },

  /**
   * Check if a specific domain has SSL provisioned by Netlify.
   * Inspects the site certificate's covered domains list.
   */
  async getDomainSslStatus(domain: string): Promise<'active' | 'pending' | 'error'> {
    const creds = getCredentials();
    if (!creds) return 'pending';

    try {
      const res = await fetch(`${NETLIFY_API}/sites/${creds.siteId}/ssl`, {
        headers: { Authorization: `Bearer ${creds.token}` },
      });
      if (!res.ok) return 'pending';
      const ssl = await res.json() as any;
      if (ssl.state === 'error') return 'error';
      if (ssl.state === 'ok') {
        const certDomains: string[] = ssl.domains || [];
        const normalised = domain.toLowerCase().trim();
        // Check exact match or wildcard match (e.g. *.d4dx.co covers school.d4dx.co)
        const covered = certDomains.some((d) => {
          if (d === normalised) return true;
          if (d.startsWith('*.')) {
            const base = d.slice(2);
            return normalised.endsWith(`.${base}`);
          }
          return false;
        });
        return covered ? 'active' : 'pending';
      }
      return 'pending';
    } catch {
      return 'pending';
    }
  },

  /**
   * Check if the domain is currently registered as a Netlify site alias.
   */
  async isDomainRegistered(domain: string): Promise<boolean> {
    const creds = getCredentials();
    if (!creds) return false;
    try {
      const aliases = await getSiteAliases(creds.token, creds.siteId);
      return aliases.includes(domain.toLowerCase().trim());
    } catch {
      return false;
    }
  },

  /**
   * Validate Netlify credentials by making a test API call.
   * Returns { valid: true } or { valid: false, reason: '...' }.
   */
  async validateCredentials(): Promise<{ valid: boolean; reason?: string }> {
    const creds = getCredentials();
    if (!creds) {
      return { valid: false, reason: 'NETLIFY_TOKEN or NETLIFY_SITE_ID is not set in environment variables.' };
    }
    try {
      const res = await fetch(`${NETLIFY_API}/sites/${creds.siteId}`, {
        headers: { Authorization: `Bearer ${creds.token}` },
      });
      if (res.status === 401) return { valid: false, reason: 'NETLIFY_TOKEN is invalid or expired.' };
      if (res.status === 404) return { valid: false, reason: 'NETLIFY_SITE_ID not found. Check site ID in Netlify settings.' };
      if (!res.ok) return { valid: false, reason: `Netlify API returned status ${res.status}.` };
      return { valid: true };
    } catch (err: any) {
      return { valid: false, reason: err.message || 'Could not reach Netlify API.' };
    }
  },

  /** Returns true if Netlify credentials are configured in the environment. */
  isConfigured(): boolean {
    return Boolean(
      process.env.NETLIFY_TOKEN &&
        (process.env.WEB_NETLIFY_SITE_ID || process.env.NETLIFY_SITE_ID),
    );
  },
};
