import { forwardRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useCallback, useState } from 'react';
import { toPng, toBlob } from 'html-to-image';
import { useAutoScale } from './useAutoScale';
import { toProxiedUrl } from '@/lib/mediaProxy';

/**
 * Fixed-size artwork surface scaled to fit the preview column. Owns the
 * design stylesheet injection and the export node ref; theme CSS variables
 * are applied on the wrapper so design CSS can consume var(--mk-*).
 */
export const MakerCanvas = forwardRef<HTMLDivElement, {
  width: number;
  height: number;
  css: string;
  themeVars?: Record<string, string>;
  children: ReactNode;
}>(function MakerCanvas({ width, height, css, themeVars, children }, ref) {
  const { containerRef, scale } = useAutoScale(width, height);

  return (
    <div className="overflow-hidden rounded-2xl border border-black/10 bg-ink/5 p-4 lg:sticky lg:top-4">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div ref={containerRef} className="relative mx-auto w-full" style={{ maxWidth: width }}>
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        >
          <div ref={ref} style={themeVars as CSSProperties}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * While capturing, `body.mk-exporting` disables the editor's hover/selection
 * CSS (outlines, cursors) so it can never leak into an exported PNG.
 */
async function withExportMode<T>(fn: () => Promise<T>): Promise<T> {
  document.body.classList.add('mk-exporting');
  try {
    return await fn();
  } finally {
    document.body.classList.remove('mk-exporting');
  }
}

async function waitForAssets(node: HTMLElement) {
  if (document.fonts?.ready) await document.fonts.ready;
  const imgs = Array.from(node.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete && img.naturalWidth > 0 ? Promise.resolve() : img.decode().catch(() => undefined)
    )
  );
}

/**
 * html-to-image `fetch()`s every rendered `<img>` to inline it into the
 * capture canvas, which fails for storage-CDN images (no CORS headers on the
 * bucket). Swap those srcs to our proxied URL just for the capture, then
 * restore them so the live preview keeps hitting the CDN directly.
 */
async function withProxiedImages<T>(node: HTMLElement, capture: () => Promise<T>): Promise<T> {
  const imgs = Array.from(node.querySelectorAll('img'));
  const swapped: { img: HTMLImageElement; original: string }[] = [];
  for (const img of imgs) {
    const proxied = toProxiedUrl(img.src);
    if (proxied && proxied !== img.src) {
      swapped.push({ img, original: img.src });
      img.src = proxied;
    }
  }
  try {
    if (swapped.length) {
      await Promise.all(
        swapped.map(({ img }) =>
          img.complete && img.naturalWidth > 0 ? Promise.resolve() : img.decode().catch(() => undefined)
        )
      );
    }
    return await capture();
  } finally {
    for (const { img, original } of swapped) img.src = original;
  }
}

/**
 * PNG capture for a maker export node. Fonts are self-hosted and awaited via
 * document.fonts.ready, so a single toPng pass is enough (replaces the old
 * double-render "warm-up" + sleep() hacks).
 */
export function useMakerExport(nodeRef: RefObject<HTMLElement>, options?: { pixelRatio?: number; background?: string }) {
  const [busy, setBusy] = useState(false);

  const capturePng = useCallback(
    async (background?: string) => {
      const node = nodeRef.current;
      if (!node) throw new Error('Nothing to render.');
      await waitForAssets(node);
      return withExportMode(() =>
        withProxiedImages(node, () =>
          toPng(node, {
            pixelRatio: options?.pixelRatio ?? 2.5,
            backgroundColor: background ?? options?.background,
          })
        )
      );
    },
    [nodeRef, options?.pixelRatio, options?.background]
  );

  const captureBlob = useCallback(
    async (background?: string) => {
      const node = nodeRef.current;
      if (!node) throw new Error('Nothing to render.');
      await waitForAssets(node);
      return withExportMode(() =>
        withProxiedImages(node, () =>
          toBlob(node, {
            pixelRatio: options?.pixelRatio ?? 2.5,
            backgroundColor: background ?? options?.background,
          })
        )
      );
    },
    [nodeRef, options?.pixelRatio, options?.background]
  );

  const downloadPng = useCallback(
    async (filename: string, background?: string) => {
      setBusy(true);
      try {
        const dataUrl = await capturePng(background);
        const a = document.createElement('a');
        a.download = filename;
        a.href = dataUrl;
        a.click();
      } finally {
        setBusy(false);
      }
    },
    [capturePng]
  );

  return { capturePng, captureBlob, downloadPng, busy, setBusy };
}
