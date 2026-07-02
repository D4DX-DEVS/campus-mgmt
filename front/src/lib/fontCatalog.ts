/**
 * Curated self-hosted fonts available for website + maker theming.
 * Mirrors shared/src/types.ts FONT_CATALOG (front/ has no dependency on the
 * shared package); keep the two lists in sync. All families are loaded via
 * @fontsource imports in src/styles/maker-fonts.ts.
 */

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

export function fontFamilyById(id?: string | null): string | undefined {
  if (!id) return undefined;
  return FONT_CATALOG.find((f) => f.id === id)?.family;
}
