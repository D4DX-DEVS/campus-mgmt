import { fontFamilyById } from './fontCatalog';

/**
 * Parameterized theme applied on top of a built-in maker design template.
 * Saved org-wide via /api/maker-themes; applied to the artwork through CSS
 * custom properties (--mk-*) so the professionally-designed layouts stay
 * intact while colours/fonts/sizes adapt.
 */
export interface MakerThemeParams {
  /** Primary brand colour (frames, titles). */
  brand?: string;
  /** Darker brand shade (gradients, accents). */
  brand700?: string;
  /** Accent / gold colour (borders, dividers, medals). */
  accent?: string;
  /** Ink / body text colour. */
  ink?: string;
  /** Paper / background colour (design default when unset). */
  bg?: string;
  /** FONT_CATALOG ids. */
  headingFont?: string;
  bodyFont?: string;
  scriptFont?: string;
  /** Element size overrides (px). */
  logoSize?: number;
  sealSize?: number;
  /** Per-maker field visibility map (e.g. idcard: { bloodGroup: false }). */
  visibility?: Record<string, boolean>;
  /** Per-maker extras (e.g. idcard field order). */
  [key: string]: unknown;
}

/** Zenithia-derived defaults — match the constants baked into the design CSS. */
export const MAKER_THEME_DEFAULTS = {
  brand: '#6E1E3C',
  brand700: '#5a1831',
  accent: '#C6A875',
  ink: '#1c1117',
} as const;

/**
 * Normalize to 6-digit "#rrggbb" (design CSS appends alpha suffixes like
 * `${brand}80`, which need the long form). Invalid input falls back.
 */
export function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h.toLowerCase()}`;
}

/** Darken a hex colour by a 0..1 factor. */
export function darkenHex(hex: string, factor = 0.2): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = Math.round(((n >> 16) & 255) * (1 - factor));
  const g = Math.round(((n >> 8) & 255) * (1 - factor));
  const b = Math.round((n & 255) * (1 - factor));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export interface ResolvedMakerTheme {
  brand: string;
  brand700: string;
  accent: string;
  ink: string;
  bg?: string;
  headingFamily: string;
  bodyFamily: string;
  scriptFamily: string;
  logoSize?: number;
  sealSize?: number;
  visibility: Record<string, boolean>;
  params: MakerThemeParams;
}

/**
 * Resolve theme params against the org's primary colour and the design
 * defaults. `orgBrand` (the org primary colour) beats the Zenithia default
 * but loses to an explicit per-theme brand override.
 */
export function resolveMakerTheme(params: MakerThemeParams | undefined, orgBrand?: string): ResolvedMakerTheme {
  const p = params ?? {};
  const brand = normalizeHex(p.brand || orgBrand, MAKER_THEME_DEFAULTS.brand);
  const brand700 = normalizeHex(p.brand700, darkenHex(brand, 0.2));
  return {
    brand,
    brand700,
    accent: normalizeHex(p.accent, MAKER_THEME_DEFAULTS.accent),
    ink: normalizeHex(p.ink, MAKER_THEME_DEFAULTS.ink),
    bg: p.bg ? normalizeHex(p.bg, '#ffffff') : undefined,
    headingFamily: fontFamilyById(p.headingFont) || 'var(--font-cinzel), Georgia, serif',
    bodyFamily: fontFamilyById(p.bodyFont) || 'var(--font-inter), ui-sans-serif, system-ui, sans-serif',
    scriptFamily: fontFamilyById(p.scriptFont) || 'var(--font-signature), cursive',
    logoSize: typeof p.logoSize === 'number' ? p.logoSize : undefined,
    sealSize: typeof p.sealSize === 'number' ? p.sealSize : undefined,
    visibility: p.visibility ?? {},
    params: p,
  };
}

/** CSS custom properties consumed by the maker design stylesheets. */
export function makerThemeCssVars(t: ResolvedMakerTheme): Record<string, string> {
  const vars: Record<string, string> = {
    '--mk-brand': t.brand,
    '--mk-brand-700': t.brand700,
    '--mk-accent': t.accent,
    '--mk-ink': t.ink,
    '--mk-heading-font': t.headingFamily,
    '--mk-body-font': t.bodyFamily,
    '--mk-script-font': t.scriptFamily,
  };
  if (t.bg) vars['--mk-bg'] = t.bg;
  if (t.logoSize) vars['--mk-logo-size'] = `${t.logoSize}px`;
  if (t.sealSize) vars['--mk-seal-size'] = `${t.sealSize}px`;
  return vars;
}
