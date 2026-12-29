import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Save, Upload, X, Check, Palette, Trash2 } from 'lucide-react';
import { uploadMakerImage } from '@/lib/actions';
import { FONT_CATALOG } from '@/lib/fontCatalog';
import { THEME_PRESETS, SITE_TEMPLATES, type CustomPreset } from '@/lib/themePresets';
import { useOrgSettings, useUpdateOrgSettings } from '@/hooks/useWebsite';
import { usePreviewAvailability } from '@/hooks/usePreviewAvailability';
import { BrandAssetPanel } from '@/components/makers/shared/BrandAssetPanel';

/**
 * Website → Setup Settings. Modernized theme editor: preset gallery (built-in
 * + org-saved custom presets), full colour palette, heading/body font picker,
 * global site template, logo/favicon & brand-asset library, visibility — with
 * a live draft preview of the public site alongside.
 */

interface DraftTheme {
  themePreset: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  siteTemplate: string;
  logo: string;
  favicon: string;
  websiteEnabled: boolean;
}

const EMPTY_DRAFT: DraftTheme = {
  themePreset: 1,
  primaryColor: '',
  secondaryColor: '',
  accentColor: '',
  bgColor: '',
  textColor: '',
  headingFont: '',
  bodyFont: '',
  siteTemplate: 'classic',
  logo: '',
  favicon: '',
  websiteEnabled: true,
};

const PALETTE_FIELDS: { key: keyof DraftTheme; label: string; hint: string; fallback: string }[] = [
  { key: 'primaryColor', label: 'Primary', hint: 'Buttons, headers, accents', fallback: '#6E1E3C' },
  { key: 'secondaryColor', label: 'Primary dark', hint: 'Gradients, footer', fallback: '#5a1831' },
  { key: 'accentColor', label: 'Accent', hint: 'Highlights, dividers', fallback: '#C6A875' },
  { key: 'bgColor', label: 'Background', hint: 'Page background', fallback: '#ffffff' },
  { key: 'textColor', label: 'Text', hint: 'Body text (ink)', fallback: '#1c1117' },
];

function useWebPreviewBase(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const env = import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined;
    if (env) {
      setUrl(env.replace(/\/$/, ''));
      return;
    }
    const isLocal = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    if (isLocal) {
      setUrl('http://localhost:3000');
      return;
    }
    const webUrl = (import.meta.env.VITE_WEB_URL as string | undefined) || '';
    if (webUrl) setUrl(webUrl.replace(/\/$/, ''));
  }, []);
  return url;
}

/** Debounce the draft so the preview iframe doesn't reload per keystroke. */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function ThemePreviewFrame({ orgCode, draft }: { orgCode: string | null; draft: DraftTheme }) {
  const base = useWebPreviewBase();
  const { status, retry } = usePreviewAvailability(base);
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.28);
  const BASE_W = 1280;
  const BASE_H = 1400;
  const debounced = useDebounced(draft, 700);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / BASE_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!base || !orgCode || status === 'checking') {
    return (
      <div className="flex h-40 items-center justify-center rounded-md border bg-muted/30 text-xs text-muted-foreground">
        Preview loading…
      </div>
    );
  }

  if (status === 'unavailable') {
    const isLocal = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed bg-muted/30 px-4 py-8 text-center">
        <p className="text-sm font-medium">Live preview isn't reachable</p>
        {isLocal ? (
          <>
            <p className="text-xs text-muted-foreground">
              Start the public website locally to see your changes live:
            </p>
            <code className="rounded bg-muted px-2 py-1 text-xs">cd web &amp;&amp; npm run dev</code>
            <p className="text-[11px] text-muted-foreground">It should be running on {base}.</p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            Set <code>VITE_WEB_PREVIEW_URL</code> (or <code>VITE_WEB_URL</code>) to your deployed
            public website URL to enable the live preview.
          </p>
        )}
        <Button type="button" variant="outline" size="sm" className="mt-1" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }

  const q = new URLSearchParams();
  if (debounced.primaryColor) q.set('brand', debounced.primaryColor);
  if (debounced.secondaryColor) q.set('brand700', debounced.secondaryColor);
  if (debounced.accentColor) q.set('accent', debounced.accentColor);
  if (debounced.bgColor) q.set('bg', debounced.bgColor);
  if (debounced.textColor) q.set('text', debounced.textColor);
  if (debounced.headingFont) q.set('headingFont', debounced.headingFont);
  if (debounced.bodyFont) q.set('bodyFont', debounced.bodyFont);
  if (debounced.siteTemplate) q.set('template', debounced.siteTemplate);
  q.set('preset', String(debounced.themePreset));
  const src = `${base}/preview/site/${encodeURIComponent(orgCode)}?${q.toString()}`;

  return (
    <div
      ref={ref}
      className="relative w-full overflow-hidden rounded-md border bg-white"
      style={{ height: BASE_H * scale }}
    >
      <iframe
        src={src}
        title="Theme preview"
        loading="lazy"
        scrolling="no"
        className="pointer-events-none absolute left-0 top-0 border-0"
        style={{ width: BASE_W, height: BASE_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}
      />
    </div>
  );
}

export function SetupTab() {
  const { toast } = useToast();
  const { data: org, isLoading } = useOrgSettings();
  const updateOrg = useUpdateOrgSettings();

  const [draft, setDraft] = useState<DraftTheme>(EMPTY_DRAFT);
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [uploading, setUploading] = useState<'logo' | 'favicon' | null>(null);
  // Palette snapshot taken when a preset card is clicked; a card only shows
  // "selected" while the draft palette still matches it exactly.
  const [appliedPresetSnapshot, setAppliedPresetSnapshot] = useState<Pick<
    DraftTheme,
    'primaryColor' | 'secondaryColor' | 'accentColor' | 'bgColor' | 'textColor'
  > | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!org || hydrated.current) return;
    hydrated.current = true;
    setDraft({
      themePreset: org.themePreset || 1,
      primaryColor: org.primaryColor || '',
      secondaryColor: org.secondaryColor || '',
      accentColor: org.accentColor || '',
      bgColor: org.bgColor || '',
      textColor: org.textColor || '',
      headingFont: org.headingFont || '',
      bodyFont: org.bodyFont || '',
      siteTemplate: org.siteTemplate || 'classic',
      logo: org.logo || '',
      favicon: org.favicon || '',
      websiteEnabled: org.websiteEnabled !== false,
    });
    setCustomPresets(org.customPresets ?? []);
    // Restore the selected ring when the saved palette still matches its preset.
    const saved = THEME_PRESETS.find((p) => p.id === (org.themePreset || 1));
    if (saved && (org.primaryColor || '') === saved.brand) {
      setAppliedPresetSnapshot({
        primaryColor: org.primaryColor || '',
        secondaryColor: org.secondaryColor || '',
        accentColor: org.accentColor || '',
        bgColor: org.bgColor || '',
        textColor: org.textColor || '',
      });
    }
  }, [org]);

  const orgId = org?._id || org?.id || null;
  const orgCode = (org?.code as string) || null;

  const set = (patch: Partial<DraftTheme>) => setDraft((d) => ({ ...d, ...patch }));

  const applyPreset = (p: { id?: number | string; brand: string; brand700?: string; accent?: string; bg?: string; text?: string; headingFont?: string; bodyFont?: string }) => {
    const palette = {
      primaryColor: p.brand,
      secondaryColor: p.brand700 ?? '',
      accentColor: p.accent ?? '',
      bgColor: p.bg ?? '',
      textColor: p.text ?? '',
    };
    set({
      // Saved presets have text ids; only the built-in ones are theme numbers
      themePreset: typeof p.id === 'number' ? p.id : draft.themePreset,
      ...palette,
      ...(p.headingFont !== undefined ? { headingFont: p.headingFont } : {}),
      ...(p.bodyFont !== undefined ? { bodyFont: p.bodyFont } : {}),
    });
    setAppliedPresetSnapshot(palette);
  };

  const paletteMatchesSnapshot =
    appliedPresetSnapshot !== null &&
    PALETTE_FIELDS.every((f) => (draft[f.key] as string) === appliedPresetSnapshot[f.key as keyof typeof appliedPresetSnapshot]);

  const save = async (extra?: Partial<Record<string, unknown>>) => {
    if (!orgId) return;
    try {
      await updateOrg.mutateAsync({
        orgId,
        data: {
          themePreset: draft.themePreset,
          primaryColor: draft.primaryColor || undefined,
          secondaryColor: draft.secondaryColor || undefined,
          accentColor: draft.accentColor || undefined,
          bgColor: draft.bgColor || undefined,
          textColor: draft.textColor || undefined,
          headingFont: draft.headingFont || undefined,
          bodyFont: draft.bodyFont || undefined,
          siteTemplate: draft.siteTemplate || undefined,
          logo: draft.logo || undefined,
          favicon: draft.favicon || undefined,
          websiteEnabled: draft.websiteEnabled,
          customPresets,
          ...(extra ?? {}),
        },
      });
      toast({ title: 'Saved', description: 'Theme updated. Changes appear on the public site within a few minutes.' });
    } catch (err: any) {
      toast({
        title: 'Failed to save theme',
        description: err?.response?.data?.message || err?.message || 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const saveCustomPreset = async () => {
    const name = presetName.trim();
    if (!name) {
      toast({ title: 'Give the preset a name first', variant: 'destructive' });
      return;
    }
    const preset: CustomPreset = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      name,
      brand: draft.primaryColor || '#6E1E3C',
      brand700: draft.secondaryColor || undefined,
      accent: draft.accentColor || undefined,
      bg: draft.bgColor || undefined,
      text: draft.textColor || undefined,
      headingFont: draft.headingFont || undefined,
      bodyFont: draft.bodyFont || undefined,
    };
    const next = [...customPresets, preset];
    setCustomPresets(next);
    setPresetName('');
    if (orgId) {
      try {
        await updateOrg.mutateAsync({ orgId, data: { customPresets: next } });
        toast({ title: 'Preset saved', description: `“${name}” added to your presets.` });
      } catch (err: any) {
        toast({ title: 'Could not save preset', description: err?.response?.data?.message, variant: 'destructive' });
      }
    }
  };

  const deleteCustomPreset = async (id: string) => {
    const next = customPresets.filter((p) => p.id !== id);
    setCustomPresets(next);
    if (orgId) {
      try {
        await updateOrg.mutateAsync({ orgId, data: { customPresets: next } });
      } catch {
        /* keep local state; next full save persists */
      }
    }
  };

  const upload = async (file: File, field: 'logo' | 'favicon') => {
    setUploading(field);
    try {
      const url = await uploadMakerImage(file, `${field}.png`);
      set({ [field]: url } as Partial<DraftTheme>);
      toast({ title: 'Uploaded', description: `${field === 'logo' ? 'Logo' : 'Favicon'} uploaded — remember to save.` });
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err?.message, variant: 'destructive' });
    } finally {
      setUploading(null);
    }
  };

  const fontsByCategory = useMemo(
    () => ({
      heading: FONT_CATALOG.filter((f) => f.category !== 'script'),
      body: FONT_CATALOG.filter((f) => f.category === 'sans' || f.category === 'serif'),
    }),
    []
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const imageField = (label: string, field: 'logo' | 'favicon', hint: string) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
          {draft[field] ? (
            <img src={draft[field]} alt={label} className="max-h-full max-w-full object-contain" />
          ) : (
            <Palette className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            {uploading === field ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f, field);
                e.target.value = '';
              }}
            />
          </label>
          {draft[field] && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"
              onClick={() => set({ [field]: '' } as Partial<DraftTheme>)}
            >
              <X className="h-3 w-3" /> Remove
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );

  const presetSwatch = (colors: string[]) => (
    <div className="flex gap-1.5">
      {colors.map((c, i) => (
        <span key={i} className="h-7 w-7 rounded ring-1 ring-black/10" style={{ backgroundColor: c }} />
      ))}
    </div>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
      <div className="space-y-6">
        {/* Theme presets */}
        <Card>
          <CardHeader>
            <CardTitle>Theme Presets</CardTitle>
            <p className="text-sm text-muted-foreground">
              Professionally paired palettes for your public website. Pick one, then fine-tune the colours below.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {THEME_PRESETS.map((p) => {
                const selected =
                  draft.themePreset === p.id &&
                  paletteMatchesSnapshot &&
                  appliedPresetSnapshot!.primaryColor.toLowerCase() === p.brand.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`relative flex flex-col gap-2 rounded-lg border p-3 text-left transition ${
                      selected ? 'border-primary ring-2 ring-primary/40' : 'hover:border-primary/50'
                    }`}
                  >
                    {selected && <Check className="absolute right-2 top-2 h-4 w-4 text-primary" />}
                    {presetSwatch([p.brand, p.accent, p.text])}
                    <span className="text-xs font-medium">{p.name}</span>
                  </button>
                );
              })}
            </div>

            {customPresets.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your presets</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {customPresets.map((p) => (
                    <div key={p.id} className="relative">
                      <button
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="flex w-full flex-col gap-2 rounded-lg border p-3 text-left transition hover:border-primary/50"
                      >
                        {presetSwatch([p.brand, p.accent || '#cccccc', p.text || '#1c1117'])}
                        <span className="truncate text-xs font-medium">{p.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCustomPreset(p.id)}
                        className="absolute right-1.5 top-1.5 rounded p-0.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Delete preset ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 border-t pt-4">
              <Input
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Save current colours as… e.g. Sports Meet"
                className="max-w-xs"
              />
              <Button type="button" variant="outline" size="sm" onClick={saveCustomPreset}>
                Save preset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Colour palette */}
        <Card>
          <CardHeader>
            <CardTitle>Colour Palette</CardTitle>
            <p className="text-sm text-muted-foreground">
              Every colour of the public site. Leave a field empty to use the preset's value.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PALETTE_FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <Label className="text-xs">{f.label}</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={(draft[f.key] as string) || f.fallback}
                      onChange={(e) => set({ [f.key]: e.target.value } as Partial<DraftTheme>)}
                      className="h-9 w-12 cursor-pointer rounded border"
                      aria-label={f.label}
                    />
                    <Input
                      value={draft[f.key] as string}
                      onChange={(e) => set({ [f.key]: e.target.value } as Partial<DraftTheme>)}
                      placeholder={f.fallback}
                      className="max-w-[130px] text-xs"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{f.hint}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Typography */}
        <Card>
          <CardHeader>
            <CardTitle>Typography</CardTitle>
            <p className="text-sm text-muted-foreground">Heading and body fonts used across the public site.</p>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Heading font</Label>
              <select
                value={draft.headingFont}
                onChange={(e) => set({ headingFont: e.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="">Default (Playfair Display)</option>
                {fontsByCategory.heading.map((f) => (
                  <option key={f.id} value={f.id} style={{ fontFamily: f.family }}>
                    {f.name}
                  </option>
                ))}
              </select>
              <p
                className="rounded-md border bg-muted/30 px-3 py-2 text-lg"
                style={{ fontFamily: FONT_CATALOG.find((f) => f.id === draft.headingFont)?.family || '"Playfair Display", Georgia, serif' }}
              >
                Excellence in Education
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Body font</Label>
              <select
                value={draft.bodyFont}
                onChange={(e) => set({ bodyFont: e.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="">Default (Inter)</option>
                {fontsByCategory.body.map((f) => (
                  <option key={f.id} value={f.id} style={{ fontFamily: f.family }}>
                    {f.name}
                  </option>
                ))}
              </select>
              <p
                className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground"
                style={{ fontFamily: FONT_CATALOG.find((f) => f.id === draft.bodyFont)?.family || '"Inter", system-ui, sans-serif' }}
              >
                Our campus provides a nurturing environment where every student can grow and thrive.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Site template */}
        <Card>
          <CardHeader>
            <CardTitle>Site Template</CardTitle>
            <p className="text-sm text-muted-foreground">
              The overall style of the public website. Section layouts stay configurable per section under Layout.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              {SITE_TEMPLATES.map((t) => {
                const selected = draft.siteTemplate === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => set({ siteTemplate: t.id })}
                    className={`relative rounded-lg border p-4 text-left transition ${
                      selected ? 'border-primary ring-2 ring-primary/40' : 'hover:border-primary/50'
                    }`}
                  >
                    {selected && <Check className="absolute right-2 top-2 h-4 w-4 text-primary" />}
                    <span className="block text-sm font-semibold">{t.name}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{t.description}</span>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Logo & favicon */}
        <Card>
          <CardHeader>
            <CardTitle>Logo & Favicon</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            {imageField('Logo', 'logo', 'Shown in the website header. PNG/SVG, transparent background.')}
            {imageField('Favicon', 'favicon', 'Browser tab icon. 32x32 or 64x64 PNG/ICO.')}
          </CardContent>
        </Card>

        {/* Brand asset library (white logo / seal for Design Studio + site) */}
        <BrandAssetPanel kinds={['whiteLogo', 'seal']} />

        {/* Visibility */}
        <Card>
          <CardHeader>
            <CardTitle>Visibility</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="font-medium">Website enabled</p>
              <p className="text-sm text-muted-foreground">
                When off, visitors see a “coming soon” placeholder instead of the public site.
              </p>
            </div>
            <Switch checked={draft.websiteEnabled} onCheckedChange={(v) => set({ websiteEnabled: v })} />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button onClick={() => save()} disabled={updateOrg.isPending}>
            {updateOrg.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save Theme
          </Button>
        </div>
      </div>

      {/* Live preview */}
      <div className="space-y-2 xl:sticky xl:top-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Live Preview</CardTitle>
            <p className="text-xs text-muted-foreground">
              Your public site with the draft theme applied — updates as you edit, before saving.
            </p>
          </CardHeader>
          <CardContent>
            <ThemePreviewFrame orgCode={orgCode} draft={draft} />
            <p className="mt-2 text-[11px] text-muted-foreground">
              After saving, changes go live on the real site within about 5 minutes.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default SetupTab;
