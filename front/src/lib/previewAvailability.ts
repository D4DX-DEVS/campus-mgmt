/**
 * Reachability check for the public-website (Next.js `web/`) server that
 * renders the theme live preview. An iframe pointed at a dead host fails
 * silently (cross-origin iframes never fire onerror), so the only reliable
 * detector is a fetch ping: with `mode: 'no-cors'` the promise resolves with
 * an opaque response whenever *something* answers on the host — and rejects
 * on connection refused/timeout. A static asset is used so successful pings
 * are 200s (non-2xx responses would spam the console as resource errors).
 */
export async function pingPreviewBase(base: string): Promise<boolean> {
  try {
    await fetch(`${base.replace(/\/$/, '')}/logo-mark.svg`, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    return true;
  } catch {
    return false;
  }
}
