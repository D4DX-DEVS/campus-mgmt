/**
 * Best-effort cache purge for the public website (`web/` Next.js app).
 *
 * The public site reads marketing content from MongoDB through a short-TTL
 * `unstable_cache`. When an admin edits content/branding here in the API, we
 * notify `web/` to purge its cache immediately instead of waiting for the TTL.
 *
 * Fully optional and side-effect-safe:
 *  - No-op unless BOTH `WEB_REVALIDATE_URL` and `REVALIDATE_SECRET` are set, so
 *    existing deployments are unaffected until explicitly configured.
 *  - Fire-and-forget with a short timeout; never throws into the request path.
 *
 * `WEB_REVALIDATE_URL` should point at the website's revalidate endpoint, e.g.
 * `https://zenithiaglobalschool.com/api/revalidate`. `REVALIDATE_SECRET` must
 * match the value configured on the website.
 */
export type RevalidateTag = 'website-content' | 'org-resolve';

export function revalidateWebsite(tag?: RevalidateTag): void {
  const url = process.env.WEB_REVALIDATE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!url || !secret) return; // disabled unless explicitly configured

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  void fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-revalidate-secret': secret,
    },
    body: JSON.stringify(tag ? { tag } : {}),
    signal: controller.signal,
  })
    .catch((err) => {
      // Best-effort only — the public site self-heals on its TTL.
      console.warn('[revalidateWebsite] purge failed:', err?.message ?? err);
    })
    .finally(() => clearTimeout(timer));
}
