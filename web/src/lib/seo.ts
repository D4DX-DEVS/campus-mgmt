import { headers } from "next/headers";

/** Address of the site being visited, for metadata, sitemap, robots and structured data. */
export function getSiteUrl(): string {
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  if (!host) return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  const isLocal = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  const protocol = h.get("x-forwarded-proto")?.split(",")[0] || (isLocal ? "http" : "https");
  return `${protocol}://${host.split(",")[0].trim()}`;
}

export const DEFAULT_DESCRIPTION =
  "a future-ready school nurturing knowledge, discipline and confidence. Excellence, leadership and success for every learner.";

export const DEFAULT_KEYWORDS = ["school", "admissions", "kindergarten", "primary school", "education"];
