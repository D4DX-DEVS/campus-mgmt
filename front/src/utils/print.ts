/**
 * Shared print-report rendering.
 *
 * Owns the print window lifecycle (open → write → close) and the base
 * stylesheet so report pages only provide their body markup. Keeps the
 * look of every printed report consistent (header rule, table style,
 * footer, hidden-on-print controls).
 */

/** Escape a value for safe interpolation into print HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BASE_CSS = `
  body { font-family: Arial, sans-serif; padding: 20px; color: #111; }
  .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
  .header h1 { margin: 0; font-size: 24px; }
  .header p { margin: 5px 0; color: #666; }
  .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0; }
  .summary-card { padding: 15px; background: #f5f5f5; border-radius: 8px; }
  .summary-card label { display: block; font-size: 12px; color: #666; margin-bottom: 5px; }
  .summary-card value { display: block; font-size: 18px; font-weight: bold; color: #16a34a; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 12px; }
  th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
  th { background-color: #333; color: white; }
  tr:nth-child(even) { background-color: #f9f9f9; }
  .income { color: #16a34a; font-weight: bold; }
  .expense { color: #dc2626; font-weight: bold; }
  .footer { margin-top: 30px; text-align: center; font-size: 11px; color: #666; border-top: 1px solid #ddd; padding-top: 10px; }
  .no-print { text-align: center; margin-top: 20px; }
  .no-print button { padding: 10px 20px; font-size: 14px; cursor: pointer; }
  @media print { body { padding: 10px; } .no-print { display: none; } }
`;

export interface PrintReportOptions {
  /** Document/window title and the report H1. */
  title: string;
  /** Muted lines rendered under the title inside the standard header. */
  subtitleLines?: string[];
  /** Optional organization logo URL for the print header. */
  logoUrl?: string;
  /** Optional organization name shown under the logo. */
  organizationName?: string;
  /** Report-specific markup rendered between header and footer. */
  bodyHtml: string;
  /** Muted lines in the standard footer. "Generated on …" is always included. */
  footerLines?: string[];
  /** Report-specific CSS appended after the shared base stylesheet. */
  extraCss?: string;
}

/**
 * Open a print preview window with the shared report chrome
 * (header, footer, base styles, print button).
 */
export function openPrintWindow({ title, subtitleLines = [], logoUrl, organizationName, bodyHtml, footerLines = [], extraCss = '' }: PrintReportOptions): void {
  const printWindow = window.open('', '_blank', 'width=800,height=600');
  if (!printWindow) return;

  const generatedOn = new Date().toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <style>${BASE_CSS}${extraCss}</style>
      </head>
      <body>
        <div class="header">
          ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="Organization logo" style="max-height:72px;max-width:220px;object-fit:contain;margin:0 auto 10px;display:block;" />` : ''}
          <h1>${escapeHtml(organizationName || title)}</h1>
          ${organizationName && organizationName !== title ? `<p>${escapeHtml(title)}</p>` : ''}
          ${subtitleLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
        </div>
        ${bodyHtml}
        <div class="footer">
          <p>Generated on ${escapeHtml(generatedOn)}</p>
          ${footerLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
        </div>
        <div class="no-print">
          <button onclick="window.print()">Print Report</button>
        </div>
      </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
}
