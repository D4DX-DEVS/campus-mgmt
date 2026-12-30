import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  connectToDatabase,
  Organization,
  DomainMapping,
  THEME_PRESETS,
  fontFamilyById,
  type ThemePreset,
  type OrgBranding,
} from "@campus/shared";

/** Cache tag for the host→org resolution; purge via /api/revalidate. */
export const ORG_RESOLVE_TAG = "org-resolve";
/** Cross-request TTL (seconds) for cached DB reads. */
const RESOLVE_REVALIDATE = 300;

/**
 * Resolved per-request organization context for the public website.
 *
 * The site is multi-tenant: the incoming Host header is mapped to an
 * Organization (via DomainMapping), and that org's branding + theme drive
 * the entire render. When nothing resolves (e.g. localhost in dev, or an
 * unmapped host) we fall back to neutral default branding so the site
 * always renders.
 */
export interface OrgContext {
  /** true when a real organization was resolved from the DB. */
  resolved: boolean;
  branding: OrgBranding;
  /** CSS custom properties to apply at :root for this org's theme. */
  themeVars: Record<string, string>;
}

const DEFAULT_BRANDING: OrgBranding = {
  organizationId: "default",
  name: "Our School",
  pageTitle: "Our School",
  tagline: "Excellence, Leadership & Success",
  primaryColor: "#6E1E3C",
  secondaryColor: "#5a1831",
  accentColor: "#C6A875",
  bgColor: "#ffffff",
  textColor: "#1c1117",
  themePreset: 1,
  websiteEnabled: true,
};

/** Normalize a Host header into a bare hostname (no port, no leading www). */
export function normalizeHost(host: string | null): string | null {
  if (!host) return null;
  const bare = host.split(":")[0].trim().toLowerCase();
  if (!bare) return null;
  return bare.startsWith("www.") ? bare.slice(4) : bare;
}

/** Convert a hex colour (#RGB / #RRGGBB) to a Tailwind-friendly "R G B" string. */
function hexToChannels(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    h = h.split("").map((c) => c + c).join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return fallback;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

/** Build the CSS variable map (RGB channels) from a preset + per-org overrides. */
function buildThemeVars(branding: OrgBranding): Record<string, string> {
  const preset = THEME_PRESETS[(branding.themePreset as ThemePreset) ?? 1] ?? THEME_PRESETS[1];
  const vars: Record<string, string> = {
    "--brand": hexToChannels(branding.primaryColor, hexToChannels(preset.vars["--brand"], "110 30 60")),
    "--brand-700": hexToChannels(branding.secondaryColor, hexToChannels(preset.vars["--brand-700"], "90 24 49")),
    "--accent": hexToChannels(branding.accentColor, hexToChannels(preset.vars["--accent"], "198 168 117")),
    "--bg": hexToChannels(branding.bgColor, hexToChannels(preset.vars["--bg"], "255 255 255")),
    "--text": hexToChannels(branding.textColor, hexToChannels(preset.vars["--text"], "28 17 23")),
  };
  // Font overrides (family strings, not channels). Only emitted when the org
  // picked a catalog font — otherwise globals.css defaults apply.
  const headingFamily = fontFamilyById(branding.headingFont);
  const bodyFamily = fontFamilyById(branding.bodyFont);
  if (headingFamily) vars["--font-display"] = headingFamily;
  if (bodyFamily) vars["--font-sans"] = bodyFamily;
  return vars;
}

function brandingFromOrg(org: Record<string, unknown>): OrgBranding {
  const social = (org.socialLinks ?? {}) as Record<string, string>;
  return {
    organizationId: String(org._id),
    name: (org.name as string) || DEFAULT_BRANDING.name,
    logo: org.logo as string | undefined,
    favicon: org.favicon as string | undefined,
    pageTitle: (org.pageTitle as string) || (org.name as string),
    tagline: org.tagline as string | undefined,
    primaryColor: org.primaryColor as string | undefined,
    secondaryColor: org.secondaryColor as string | undefined,
    accentColor: org.accentColor as string | undefined,
    bgColor: org.bgColor as string | undefined,
    textColor: org.textColor as string | undefined,
    themePreset: (org.themePreset as ThemePreset) ?? 1,
    fontFamily: org.fontFamily as string | undefined,
    headingFont: org.headingFont as string | undefined,
    bodyFont: org.bodyFont as string | undefined,
    siteTemplate: (org.siteTemplate as string) || "classic",
    metaDescription: org.metaDescription as string | undefined,
    ogImage: org.ogImage as string | undefined,
    socialLinks: {
      facebook: social.facebook,
      instagram: social.instagram,
      youtube: social.youtube,
      twitter: social.twitter,
      linkedin: social.linkedin,
    },
    // Treat a missing flag as enabled; only an explicit false disables the site.
    websiteEnabled: org.websiteEnabled !== false,
  };
}

function defaultContext(): OrgContext {
  return {
    resolved: false,
    branding: DEFAULT_BRANDING,
    themeVars: buildThemeVars(DEFAULT_BRANDING),
  };
}

/**
 * Cross-request cached host→branding resolution. `unstable_cache` cannot read
 * dynamic request data, so the Host and dev override are passed as arguments
 * (they also key the cache). Returns the normalized branding, or null when no
 * org maps to the host. TTL + the `org-resolve` tag keep it fresh.
 */
const resolveBrandingCached = unstable_cache(
  async (host: string | null, devCode: string | null): Promise<OrgBranding | null> => {
    await connectToDatabase();

    let orgDoc: Record<string, unknown> | null = null;

    if (host) {
      // The host has no "www.", but the school may have saved its domain with it.
      const mapping =
        (await DomainMapping.findOne({ domain: host, status: "active" }).lean()) ||
        (await DomainMapping.findOne({ domain: `www.${host}`, status: "active" }).lean());
      if (mapping) {
        orgDoc = await Organization.findById(mapping.organizationId).lean();
      }
    }

    // Fall back to an explicit dev org code (localhost convenience).
    if (!orgDoc && devCode) {
      orgDoc = await Organization.findOne({ code: devCode.toUpperCase() }).lean();
    }

    return orgDoc ? brandingFromOrg(orgDoc) : null;
  },
  ["web-org-branding-resolve"],
  { revalidate: RESOLVE_REVALIDATE, tags: [ORG_RESOLVE_TAG] }
);

/**
 * Resolve the current request's organization context. Cached per request
 * (React `cache`) so layout + generateMetadata share a single DB lookup, and
 * cached across requests (`unstable_cache`) so the host→org DB round-trip is
 * not repeated on every hit.
 */
export const getOrgContext = cache(async (): Promise<OrgContext> => {
  // No DB configured (e.g. local dev without env) → default branding.
  if (!process.env.MONGODB_URI) {
    return defaultContext();
  }

  const host = normalizeHost(headers().get("host"));
  const devCode = process.env.WEB_DEFAULT_ORG_CODE ?? null;

  try {
    const branding = await resolveBrandingCached(host, devCode);
    if (!branding) {
      return defaultContext();
    }
    return {
      resolved: true,
      branding,
      themeVars: buildThemeVars(branding),
    };
  } catch (err) {
    // Never let a DB hiccup break the public site — degrade to defaults.
    console.error("[org] resolve failed, using default branding:", err);
    return defaultContext();
  }
});

/**
 * Merge draft-theme query overrides (from the admin Setup live preview) over
 * resolved theme vars. Accepts hex colours (brand/brand700/accent/bg/text),
 * catalog font ids (headingFont/bodyFont) and a preset id used as the base
 * palette when set.
 */
export function applyThemeOverrides(
  vars: Record<string, string>,
  q: Record<string, string | string[] | undefined>
): Record<string, string> {
  const one = (k: string) => {
    const v = q[k];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };

  const out = { ...vars };

  const presetRaw = Number(one("preset"));
  const preset = THEME_PRESETS[presetRaw as ThemePreset];
  if (preset) {
    out["--brand"] = hexToChannels(preset.vars["--brand"], out["--brand"]);
    out["--brand-700"] = hexToChannels(preset.vars["--brand-700"], out["--brand-700"]);
    out["--accent"] = hexToChannels(preset.vars["--accent"], out["--accent"]);
    out["--bg"] = hexToChannels(preset.vars["--bg"], out["--bg"]);
    out["--text"] = hexToChannels(preset.vars["--text"], out["--text"]);
  }

  const colorMap: [string, string][] = [
    ["brand", "--brand"],
    ["brand700", "--brand-700"],
    ["accent", "--accent"],
    ["bg", "--bg"],
    ["text", "--text"],
  ];
  for (const [param, cssVar] of colorMap) {
    const hex = one(param);
    if (hex) out[cssVar] = hexToChannels(hex, out[cssVar]);
  }

  const headingFamily = fontFamilyById(one("headingFont"));
  const bodyFamily = fontFamilyById(one("bodyFont"));
  if (headingFamily) out["--font-display"] = headingFamily;
  if (bodyFamily) out["--font-sans"] = bodyFamily;

  return out;
}

/** Serialize theme vars into a CSS string for an inline <style> on :root. */
export function themeVarsToCss(vars: Record<string, string>): string {
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(" ");
  return `:root { ${body} }`;
}

/**
 * Resolve a single org's full branding by its `code`, for the admin
 * design-preview route (which is org-by-code rather than host-based). Returns
 * null when the org is not found or the DB is unavailable.
 */
const brandingByCodeCached = unstable_cache(
  async (code: string): Promise<OrgBranding | null> => {
    await connectToDatabase();
    const org = await Organization.findOne({ code: code.toUpperCase() }).lean();
    return org ? brandingFromOrg(org as Record<string, unknown>) : null;
  },
  ["web-branding-by-code"],
  { revalidate: RESOLVE_REVALIDATE, tags: [ORG_RESOLVE_TAG] }
);

export async function getBrandingByCode(
  code: string | undefined | null
): Promise<OrgBranding | null> {
  if (!code || !process.env.MONGODB_URI) return null;
  try {
    return await brandingByCodeCached(code);
  } catch {
    return null;
  }
}

/**
 * Resolve a single org's theme CSS variables by its `code`, for the admin
 * design-preview route (which is org-by-code rather than host-based). Falls
 * back to the default theme when the org/DB is unavailable.
 */
const themeVarsByCodeCached = unstable_cache(
  async (code: string): Promise<Record<string, string>> => {
    await connectToDatabase();
    const org = await Organization.findOne({ code: code.toUpperCase() }).lean();
    if (!org) return buildThemeVars(DEFAULT_BRANDING);
    return buildThemeVars(brandingFromOrg(org as Record<string, unknown>));
  },
  ["web-theme-vars-by-code"],
  { revalidate: RESOLVE_REVALIDATE, tags: [ORG_RESOLVE_TAG] }
);

export async function getThemeVarsByCode(
  code: string | undefined | null
): Promise<Record<string, string>> {
  if (!code || !process.env.MONGODB_URI) return buildThemeVars(DEFAULT_BRANDING);
  try {
    return await themeVarsByCodeCached(code);
  } catch {
    return buildThemeVars(DEFAULT_BRANDING);
  }
}
