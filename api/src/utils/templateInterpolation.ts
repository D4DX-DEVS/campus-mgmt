/**
 * {{variable}} interpolation for communication templates (email + WhatsApp).
 * HTML mode entity-escapes values so student/parent names can never inject
 * markup into email bodies; text mode inserts values verbatim.
 */

export interface InterpolationContext {
  studentName?: string;
  parentName?: string;
  className?: string;
  divisionName?: string;
  admissionNo?: string;
  orgName?: string;
  branchName?: string;
  date?: string;
  [key: string]: string | undefined;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function interpolate(template: string, ctx: InterpolationContext, mode: 'html' | 'text'): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => {
    const raw = ctx[key] ?? '';
    return mode === 'html' ? escapeHtml(raw) : raw;
  });
}

/** True when the template still contains unresolved-at-send {{variables}}. */
export function hasVariables(template: string): boolean {
  return /\{\{\s*\w+\s*\}\}/.test(template);
}
