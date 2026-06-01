/**
 * Netlify API service for managing domain aliases.
 *
 * When a custom domain is added in the admin panel, Netlify must know about it
 * so it can serve the app on that domain and provision SSL automatically.
 *
 * Required env vars:
 *   NETLIFY_TOKEN    — Personal access token from Netlify user settings
 *   NETLIFY_SITE_ID  — The ID of the Netlify site (found in Site Settings → General)
 */

const NETLIFY_API = 'https://api.netlify.com/api/v1';

function getCredentials(): { token: string; siteId: string } | null {
  const token = process.env.NETLIFY_TOKEN;
  const siteId = process.env.NETLIFY_SITE_ID;
  if (!token || !siteId) return null;
  return { token, siteId };
}

async function getSiteAliases(token: string, siteId: string): Promise<string[]> {
  const res = await fetch(`${NETLIFY_API}/sites/${siteId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Netlify GET site failed: ${res.status}`);
  const site = await res.json() as { domain_aliases?: string[] };
  return site.domain_aliases || [];
}

async function updateSiteAliases(token: string, siteId: string, aliases: string[]): Promise<void> {
  const res = await fetch(`${NETLIFY_API}/sites/${siteId}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ domain_aliases: aliases }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as any).message || `Netlify PUT site failed: ${res.status}`);
  }
}

export const netlifyService = {
  /**
   * Register a custom domain as an alias of the Netlify site.
   * Netlify will then serve the SPA on that domain and auto-provision SSL.
   */
  async addDomainAlias(domain: string): Promise<{ success: boolean; message: string }> {
    const creds = getCredentials();
    if (!creds) {
      return {
        success: false,
        message: 'Netlify credentials (NETLIFY_TOKEN / NETLIFY_SITE_ID) are not configured on the server.',
      };
    }

    try {
      const normalised = domain.toLowerCase().trim();
      const existing = await getSiteAliases(creds.token, creds.siteId);

      if (existing.includes(normalised)) {
        return { success: true, message: 'Domain is already registered with Netlify.' };
      }

      await updateSiteAliases(creds.token, creds.siteId, [...existing, normalised]);
      return { success: true, message: 'Domain registered with Netlify. SSL will be provisioned shortly.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Failed to register domain with Netlify.' };
    }
  },

  /**
   * Remove a custom domain alias from the Netlify site.
   */
  async removeDomainAlias(domain: string): Promise<{ success: boolean; message: string }> {
    const creds = getCredentials();
    if (!creds) {
      return { success: false, message: 'Netlify credentials not configured.' };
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
      return { success: false, message: err.message || 'Failed to remove domain from Netlify.' };
    }
  },

  /**
   * Check whether Netlify has provisioned SSL for the site.
   * Returns 'active' | 'pending' | 'error'.
   */
  async getSslStatus(): Promise<'active' | 'pending' | 'error'> {
    const creds = getCredentials();
    if (!creds) return 'pending';

    try {
      const res = await fetch(`${NETLIFY_API}/sites/${creds.siteId}/ssl`, {
        headers: { Authorization: `Bearer ${creds.token}` },
      });
      if (!res.ok) return 'pending';
      const ssl = await res.json();
      if ((ssl as any).state === 'ok') return 'active';
      if ((ssl as any).state === 'error') return 'error';
      return 'pending';
    } catch {
      return 'pending';
    }
  },

  /** Returns true if Netlify credentials are configured in the environment. */
  isConfigured(): boolean {
    return Boolean(process.env.NETLIFY_TOKEN && process.env.NETLIFY_SITE_ID);
  },
};
