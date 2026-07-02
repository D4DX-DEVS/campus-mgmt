/**
 * Website theme presets + global site templates.
 * Mirrors shared/src/types.ts (front/ has no dependency on the shared
 * package); keep the two lists in sync. The public site resolves the same
 * preset table at render time.
 */

export interface ThemePresetDef {
  id: number;
  name: string;
  brand: string;
  brand700: string;
  accent: string;
  bg: string;
  text: string;
}

export const THEME_PRESETS: ThemePresetDef[] = [
  { id: 1, name: 'Maroon & Gold', brand: '#6E1E3C', brand700: '#5a1831', accent: '#C6A875', bg: '#ffffff', text: '#1c1117' },
  { id: 2, name: 'Royal Blue', brand: '#1e3a8a', brand700: '#172e6e', accent: '#d4af37', bg: '#ffffff', text: '#0f172a' },
  { id: 3, name: 'Emerald', brand: '#065f46', brand700: '#054b38', accent: '#f59e0b', bg: '#ffffff', text: '#0b1f17' },
  { id: 4, name: 'Slate & Amber', brand: '#334155', brand700: '#1e293b', accent: '#f59e0b', bg: '#ffffff', text: '#0f172a' },
  { id: 5, name: 'Midnight Teal', brand: '#115e59', brand700: '#0d4844', accent: '#f97316', bg: '#ffffff', text: '#0c1a18' },
  { id: 6, name: 'Crimson Classic', brand: '#991b1b', brand700: '#7a1515', accent: '#fbbf24', bg: '#ffffff', text: '#1c1212' },
  { id: 7, name: 'Indigo Iris', brand: '#4338ca', brand700: '#352da3', accent: '#eab308', bg: '#ffffff', text: '#111133' },
  { id: 8, name: 'Forest Sage', brand: '#3f6212', brand700: '#324e0e', accent: '#d4a373', bg: '#ffffff', text: '#141a0d' },
  { id: 9, name: 'Ocean Breeze', brand: '#0369a1', brand700: '#025480', accent: '#fb923c', bg: '#ffffff', text: '#0c1a24' },
  { id: 10, name: 'Plum Royale', brand: '#6b21a8', brand700: '#551a86', accent: '#facc15', bg: '#ffffff', text: '#1a1024' },
];

export interface CustomPreset {
  id: string;
  name: string;
  brand: string;
  brand700?: string;
  accent?: string;
  bg?: string;
  text?: string;
  headingFont?: string;
  bodyFont?: string;
}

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
