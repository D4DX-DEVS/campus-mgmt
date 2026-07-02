/**
 * Shared types used by web/ (and available to api/ later).
 */

/** The supported website theme presets. */
export type ThemePreset = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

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
  5: {
    id: 5,
    name: 'Midnight Teal',
    vars: {
      '--brand': '#115e59',
      '--brand-700': '#0d4844',
      '--accent': '#f97316',
      '--bg': '#ffffff',
      '--text': '#0c1a18',
    },
  },
  6: {
    id: 6,
    name: 'Crimson Classic',
    vars: {
      '--brand': '#991b1b',
      '--brand-700': '#7a1515',
      '--accent': '#fbbf24',
      '--bg': '#ffffff',
      '--text': '#1c1212',
    },
  },
  7: {
    id: 7,
    name: 'Indigo Iris',
    vars: {
      '--brand': '#4338ca',
      '--brand-700': '#352da3',
      '--accent': '#eab308',
      '--bg': '#ffffff',
      '--text': '#111133',
    },
  },
  8: {
    id: 8,
    name: 'Forest Sage',
    vars: {
      '--brand': '#3f6212',
      '--brand-700': '#324e0e',
      '--accent': '#d4a373',
      '--bg': '#ffffff',
      '--text': '#141a0d',
    },
  },
  9: {
    id: 9,
    name: 'Ocean Breeze',
    vars: {
      '--brand': '#0369a1',
      '--brand-700': '#025480',
      '--accent': '#fb923c',
      '--bg': '#ffffff',
      '--text': '#0c1a24',
    },
  },
  10: {
    id: 10,
    name: 'Plum Royale',
    vars: {
      '--brand': '#6b21a8',
      '--brand-700': '#551a86',
      '--accent': '#facc15',
      '--bg': '#ffffff',
      '--text': '#1a1024',
    },
  },
};

/** Curated self-hosted fonts available for website + maker theming. */
export interface FontDef {
  id: string;
  name: string;
  /** CSS font-family value (quoted family + fallback stack). */
  family: string;
  category: 'sans' | 'serif' | 'display' | 'script';
}

export const FONT_CATALOG: FontDef[] = [
  { id: 'inter', name: 'Inter', family: '"Inter", ui-sans-serif, system-ui, sans-serif', category: 'sans' },
  { id: 'poppins', name: 'Poppins', family: '"Poppins", ui-sans-serif, system-ui, sans-serif', category: 'sans' },
  { id: 'montserrat', name: 'Montserrat', family: '"Montserrat", ui-sans-serif, system-ui, sans-serif', category: 'sans' },
  { id: 'nunito', name: 'Nunito', family: '"Nunito", ui-sans-serif, system-ui, sans-serif', category: 'sans' },
  { id: 'playfair-display', name: 'Playfair Display', family: '"Playfair Display", Georgia, serif', category: 'display' },
  { id: 'cinzel', name: 'Cinzel', family: '"Cinzel", Georgia, serif', category: 'display' },
  { id: 'merriweather', name: 'Merriweather', family: '"Merriweather", Georgia, serif', category: 'serif' },
  { id: 'lora', name: 'Lora', family: '"Lora", Georgia, serif', category: 'serif' },
  { id: 'great-vibes', name: 'Great Vibes', family: '"Great Vibes", "Segoe Script", cursive', category: 'script' },
];

export function fontFamilyById(id?: string): string | undefined {
  if (!id) return undefined;
  return FONT_CATALOG.find((f) => f.id === id)?.family;
}

/** Global public-site skins. Applied via a data-template attribute + scoped CSS. */
export interface SiteTemplateDef {
  id: string;
  name: string;
  description: string;
}

export const SITE_TEMPLATES: SiteTemplateDef[] = [
  { id: 'classic', name: 'Classic', description: 'Traditional academic look — serif headings, generous whitespace.' },
  { id: 'modern', name: 'Modern', description: 'Clean sans-serif look — bold blocks, rounded cards, high contrast.' },
  { id: 'editorial', name: 'Editorial', description: 'Magazine-style — large display type, tight grid, understated colour.' },
];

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
  headingFont?: string;
  bodyFont?: string;
  siteTemplate?: string;
  metaDescription?: string;
  ogImage?: string;
  socialLinks?: SocialLinks;
  /** Whether the public website is turned on. Only an explicit false disables it. */
  websiteEnabled?: boolean;
}
