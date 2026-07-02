const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

/** Storage hosts routed through our own API instead of fetched directly. */
const PROXIED_HOST_SUFFIXES = ['digitaloceanspaces.com'];

/**
 * Rewrites a storage CDN URL to go through our own API. Maker exports
 * (html-to-image) `fetch()` every rendered `<img>` to inline it into the
 * canvas, which needs CORS headers the storage bucket doesn't send — routing
 * through our own CORS-enabled API sidesteps that.
 */
export function toProxiedUrl(url?: string): string | undefined {
  if (!url) return url;
  let parsed: URL;
  try {
    parsed = new URL(url, window.location.origin);
  } catch {
    return url;
  }
  if (!PROXIED_HOST_SUFFIXES.some((suffix) => parsed.host.endsWith(suffix))) return url;
  return `${API_BASE}/media/proxy?url=${encodeURIComponent(url)}`;
}
