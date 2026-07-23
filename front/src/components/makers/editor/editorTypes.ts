/**
 * Canva-style on-canvas editing layer shared by every Design Studio maker.
 *
 * Card markup tags editable nodes with `data-edit="<id>"`; the maker registers
 * a matching EditableDef list. Overrides (move / resize / rotate / recolor /
 * hide) are applied through a generated stylesheet using the individual CSS
 * transform properties (`translate` / `scale` / `rotate`), which compose with
 * any `transform` the design CSS already uses — so no template breaks.
 */

export type EditableKind = 'text' | 'image' | 'block' | 'canvas';

export interface EditableDef {
  id: string;
  /** Human label shown in the floating toolbar ("Student name", "Logo"…). */
  label: string;
  kind: EditableKind;
  /** Two-way text binding — enables double-click inline editing on canvas. */
  text?: {
    value: string;
    set: (v: string) => void;
    /** Allow line breaks while inline-editing (notice body etc.). */
    multiline?: boolean;
  };
  /** Image replace binding — adds a "Replace" action to the toolbar. */
  image?: {
    set: (dataUrl: string) => void;
    clear?: () => void;
  };
  /** Element cannot be moved (background layers, the canvas itself). */
  locked?: boolean;
}

export interface ElementOverride {
  dx?: number;
  dy?: number;
  scale?: number;
  rotate?: number;
  color?: string;
  fontFamily?: string;
  hidden?: boolean;
}

export type OverrideMap = Record<string, ElementOverride>;

/** Theme colour slots editable from the canvas toolbar. */
export type ThemeColorKey = 'brand' | 'accent' | 'ink' | 'bg';

const num = (v: number) => Math.round(v * 100) / 100;

/**
 * Stylesheet applying the override map to `[data-edit]` nodes. `!important`
 * beats design-CSS rules; the individual transform properties compose with
 * (rather than clobber) any `transform` already on the element.
 */
export function overridesToCss(overrides: OverrideMap): string {
  let css = '';
  for (const [id, o] of Object.entries(overrides)) {
    const rules: string[] = [];
    if (o.dx || o.dy) rules.push(`translate: ${num(o.dx ?? 0)}px ${num(o.dy ?? 0)}px !important`);
    if (o.scale !== undefined && o.scale !== 1) rules.push(`scale: ${num(o.scale)} !important`);
    if (o.rotate) rules.push(`rotate: ${num(o.rotate)}deg !important`);
    if (o.color) rules.push(`color: ${o.color} !important`);
    if (o.fontFamily) rules.push(`font-family: ${o.fontFamily} !important`);
    if (o.hidden) rules.push('visibility: hidden !important');
    if (rules.length) css += `[data-edit="${CSS.escape(id)}"]{${rules.join(';')}}\n`;
  }
  return css;
}
