/**
 * ZIP bulk export for the makers. Collects per-row PNG data URLs and delivers
 * one .zip download (replaces N sequential <a>.click() downloads that
 * browsers throttle). jszip is lazy-loaded so it never lands in the main
 * bundle.
 */

export interface BulkProgress {
  index: number;
  total: number;
  label: string;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Render each item via `capture` (caller updates the preview per row before
 * capture) and download all results as a single ZIP.
 */
export async function exportZip<T>(options: {
  items: T[];
  zipName: string;
  /** File name (inside the zip) for one item. */
  fileName: (item: T, index: number) => string;
  /** Human label for the progress callback. */
  label: (item: T, index: number) => string;
  /** Prepare the preview for this item (state updates + paint), then capture. */
  render: (item: T, index: number) => Promise<string>;
  onProgress?: (p: BulkProgress) => void;
}): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const { items } = options;

  for (let i = 0; i < items.length; i++) {
    options.onProgress?.({ index: i + 1, total: items.length, label: options.label(items[i], i) });
    const dataUrl = await options.render(items[i], i);
    zip.file(options.fileName(items[i], i), dataUrlToBytes(dataUrl));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.download = options.zipName;
  a.href = URL.createObjectURL(blob);
  a.click();
  URL.revokeObjectURL(a.href);
}
