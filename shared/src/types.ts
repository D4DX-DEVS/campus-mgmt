/**
 * Shared types used by web/ (and available to api/ later).
 */

/** The four supported website theme presets (Decision #5). */
export type ThemePreset = 1 | 2 | 3 | 4;

export interface ThemePresetDef {
  id: ThemePreset;
  name: string;
  /** CSS custom properties applied at :root for this preset. */
  vars: {
    '--brand': string;
    '--brand-700': string;
    '--accent': string;
    '--bg': string;
    '--text': string;
  };
}

/**
 * Default preset palettes. An organization's stored branding colours
 * (primaryColor / secondaryColor / accentColor / bgColor / textColor)
 * override these at render time when present.
 */
export const THEME_PRESETS: Record<ThemePreset, ThemePresetDef> = {
  1: {
    id: 1,
    name: 'Maroon & Gold',
    vars: {
      '--brand': '#6E1E3C',
      '--brand-700': '#5a1831',
      '--accent': '#C6A875',
      '--bg': '#ffffff',
      '--text': '#1c1117',
    },
  },
  2: {
    id: 2,
    name: 'Royal Blue',
    vars: {
      '--brand': '#1e3a8a',
      '--brand-700': '#172e6e',
      '--accent': '#d4af37',
      '--bg': '#ffffff',
      '--text': '#0f172a',
    },
  },
  3: {
    id: 3,
    name: 'Emerald',
    vars: {
      '--brand': '#065f46',
      '--brand-700': '#054b38',
      '--accent': '#f59e0b',
      '--bg': '#ffffff',
      '--text': '#0b1f17',
    },
  },
  4: {
    id: 4,
    name: 'Slate & Amber',
    vars: {
      '--brand': '#334155',
      '--brand-700': '#1e293b',
      '--accent': '#f59e0b',
      '--bg': '#ffffff',
      '--text': '#0f172a',
    },
  },
};

export interface SocialLinks {
  facebook?: string;
  instagram?: string;
  youtube?: string;
  twitter?: string;
  linkedin?: string;
}

/** Branding/theme payload resolved for a host (no PII). */
export interface OrgBranding {
  organizationId: string;
  name: string;
  logo?: string;
  favicon?: string;
  pageTitle?: string;
  tagline?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  bgColor?: string;
  textColor?: string;
  themePreset?: ThemePreset;
  fontFamily?: string;
  metaDescription?: string;
  ogImage?: string;
  socialLinks?: SocialLinks;
  /** Whether the public website is turned on. Only an explicit false disables it. */
  websiteEnabled?: boolean;
}
