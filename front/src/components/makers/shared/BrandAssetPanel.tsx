import { useCallback, useState } from 'react';
import { uploadMakerImage } from '@/lib/actions';
import { useBrandAssets, useUpdateBrandAssets, type BrandAsset, type BrandAssets } from '@/hooks/useBrandAssets';
import { useToast } from '@/hooks/use-toast';
import { MakerSection } from './MakerShell';

const ASSET_KINDS: { key: keyof BrandAssets; label: string; hint: string }[] = [
  { key: 'logo', label: 'Logo', hint: 'Primary logo on light backgrounds' },
  { key: 'whiteLogo', label: 'White logo', hint: 'For dark/colored bands' },
  { key: 'seal', label: 'Seal / stamp', hint: 'Official seal on certificates & letters' },
];

export type BrandOverrides = Partial<Record<keyof BrandAssets, BrandAsset>>;

/**
 * Logo / white-logo / seal upload + size controls, shared by every maker and
 * Website Setup. Uploads persist to the org (or branch) brand-asset library;
 * "this document only" swaps the asset locally without saving.
 */
export function BrandAssetPanel({
  overrides,
  onOverridesChange,
  kinds,
  sizeRange = [24, 200],
}: {
  /** Local, unsaved per-document overrides (merged over the library by the maker). */
  overrides?: BrandOverrides;
  onOverridesChange?: (next: BrandOverrides) => void;
  /** Which assets to show (default: all three). */
  kinds?: (keyof BrandAssets)[];
  sizeRange?: [number, number];
}) {
  const { data, isLoading } = useBrandAssets();
  const update = useUpdateBrandAssets();
  const { toast } = useToast();
  const [uploading, setUploading] = useState<string | null>(null);

  const shown = ASSET_KINDS.filter((k) => !kinds || kinds.includes(k.key));
  const resolved = data?.resolved ?? {};

  const persist = useCallback(
    async (key: keyof BrandAssets, patch: BrandAsset) => {
      try {
        const current = resolved[key] ?? {};
        await update.mutateAsync({ assets: { [key]: { ...current, ...patch } } });
      } catch (err: any) {
        toast({
          title: 'Could not save brand asset',
          description: err?.response?.data?.message || err?.message || 'Please try again.',
          variant: 'destructive',
        });
      }
    },
    [resolved, update, toast]
  );

  const onUpload = useCallback(
    async (key: keyof BrandAssets, file: File, scope: 'library' | 'document') => {
      setUploading(`${key}:${scope}`);
      try {
        if (scope === 'document') {
          // Local-only override — read as data URL, never uploaded.
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result));
            fr.onerror = reject;
            fr.readAsDataURL(file);
          });
          onOverridesChange?.({ ...(overrides ?? {}), [key]: { ...(overrides?.[key] ?? {}), url: dataUrl } });
        } else {
          const url = await uploadMakerImage(file, `${key}.png`);
          await persist(key, { url });
          toast({ title: 'Saved', description: `${key === 'whiteLogo' ? 'White logo' : key === 'seal' ? 'Seal' : 'Logo'} updated for your organization.` });
        }
      } catch (err: any) {
        toast({
          title: 'Upload failed',
          description: err?.response?.data?.message || err?.message || 'Please try again.',
          variant: 'destructive',
        });
      } finally {
        setUploading(null);
      }
    },
    [overrides, onOverridesChange, persist, toast]
  );

  return (
    <MakerSection title="Logo & seal" hint="Applies to your whole organization unless you use “this document only”.">
      {isLoading && <p className="mt-3 text-xs text-ink/50">Loading brand assets…</p>}
      <div className="mt-3 space-y-4">
        {shown.map(({ key, label, hint }) => {
          const asset = overrides?.[key] ?? resolved[key];
          const size = overrides?.[key]?.height ?? resolved[key]?.height ?? undefined;
          const isOverridden = Boolean(overrides?.[key]?.url);
          return (
            <div key={key} className="rounded-xl border border-black/10 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block text-sm font-semibold text-ink">{label}</span>
                  <span className="block text-xs text-ink/45">{hint}</span>
                </div>
                {asset?.url ? (
                  <img
                    src={asset.url}
                    alt={label}
                    className="h-10 max-w-[96px] rounded bg-white object-contain ring-1 ring-black/10"
                  />
                ) : (
                  <span className="text-xs text-ink/40">Not set</span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-700">
                  {uploading === `${key}:library` ? 'Uploading…' : asset?.url ? 'Replace' : 'Upload'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) onUpload(key, f, 'library');
                    }}
                  />
                </label>
                {onOverridesChange && (
                  <label className="cursor-pointer rounded-full border border-brand/40 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/5">
                    {uploading === `${key}:document` ? 'Loading…' : 'This document only'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) onUpload(key, f, 'document');
                      }}
                    />
                  </label>
                )}
                {isOverridden && (
                  <button
                    type="button"
                    className="text-xs font-medium text-red-600 hover:underline"
                    onClick={() => {
                      const next = { ...(overrides ?? {}) };
                      delete next[key];
                      onOverridesChange?.(next);
                    }}
                  >
                    Reset override
                  </button>
                )}
              </div>

              <label className="mt-3 block">
                <span className="mb-1 flex items-center justify-between text-xs font-medium text-ink/60">
                  <span>Size on artwork</span>
                  <span>{size ? `${size}px` : 'Auto'}</span>
                </span>
                <input
                  type="range"
                  min={sizeRange[0]}
                  max={sizeRange[1]}
                  value={size ?? Math.round((sizeRange[0] + sizeRange[1]) / 2)}
                  className="w-full accent-brand"
                  onChange={(e) => {
                    const h = Number(e.target.value);
                    if (isOverridden || onOverridesChange) {
                      onOverridesChange?.({
                        ...(overrides ?? {}),
                        [key]: { ...(overrides?.[key] ?? { url: resolved[key]?.url }), height: h },
                      });
                    }
                  }}
                  onMouseUp={(e) => {
                    // Persist the size preference to the library when the slider is released
                    // and the image itself is not a local override.
                    if (!isOverridden) persist(key, { height: Number((e.target as HTMLInputElement).value) });
                  }}
                />
              </label>
            </div>
          );
        })}
      </div>
    </MakerSection>
  );
}
