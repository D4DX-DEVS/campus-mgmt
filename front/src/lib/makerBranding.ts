/**
 * Maker-tools branding holder.
 *
 * The ported maker components reference module-level logo/school constants that
 * are evaluated at import time. To make them organization-aware we seed this
 * holder synchronously from localStorage (written by MakerThemeSync after the
 * current org resolves) and expose getters the makers read.
 *
 * Colours are applied live via CSS channel variables (--maker-brand*), so the
 * theme adapts immediately even before a reload; the logo/name use the cached
 * value and refresh on the next load.
 */

export interface MakerBranding {
  schoolName: string;
  tagline: string;
  website: string;
  logo: string;
  whiteLogo: string;
  seal: string;
  address: string;
  phone: string;
  email: string;
  primaryColor: string;
}

const ZGS_FALLBACK: MakerBranding = {
  schoolName: 'Zenithia Global School',
  tagline: 'Knowledge · Character · Excellence',
  website: 'zenithiaglobalschool.com',
  logo: '/brand/logo-full.png',
  whiteLogo: '/brand/logo-full-white.png',
  seal: '/brand/logo-mark.png',
  address: '',
  phone: '',
  email: '',
  primaryColor: '#6E1E3C',
};

const STORAGE_KEY = 'maker_branding';

function seed(): MakerBranding {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) return { ...ZGS_FALLBACK, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...ZGS_FALLBACK };
}

let current: MakerBranding = seed();

export function getMakerBranding(): MakerBranding {
  return current;
}

/** Slugify the org name for download filenames (e.g. "zenithia-global-school"). */
export function brandSlug(): string {
  const s = (current.schoolName || 'school')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'school';
}

/** Convert "#rrggbb" to a Tailwind-friendly "R G B" channel string. */
export function hexToChannels(hex: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/** Darken a hex colour by a 0..1 factor (default 18%). */
function darken(hex: string, factor = 0.18): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const r = Math.round(((n >> 16) & 255) * (1 - factor));
  const g = Math.round(((n >> 8) & 255) * (1 - factor));
  const b = Math.round((n & 255) * (1 - factor));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Apply the brand colour to the live CSS channel variables. */
function applyThemeVars(primaryColor: string) {
  if (typeof document === 'undefined') return;
  const brand = hexToChannels(primaryColor);
  const brand700 = hexToChannels(darken(primaryColor, 0.2));
  const root = document.documentElement;
  if (brand) root.style.setProperty('--maker-brand', brand);
  if (brand700) root.style.setProperty('--maker-brand-700', brand700);
}

export function setMakerBranding(b: Partial<MakerBranding>) {
  current = { ...current, ...b };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
  if (b.primaryColor) applyThemeVars(b.primaryColor);
}

// Apply cached colour on first import so the theme is correct before sync.
applyThemeVars(current.primaryColor);
