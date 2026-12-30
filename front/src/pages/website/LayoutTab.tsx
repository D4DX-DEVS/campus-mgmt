import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Save, GripVertical, ArrowUp, ArrowDown, Eye, EyeOff, Palette } from 'lucide-react';
import { DesignPicker } from '@/components/website/DesignThumb';
import { useWebsiteContent, useUpdateWebsiteContent } from '@/hooks/useWebsite';
import { showError, type Toast } from './shared';

// ─── Layout tab (homepage section order + visibility) ───────────────────────
const SECTION_CATALOG: { key: string; label: string }[] = [
  { key: 'hero', label: 'Hero Banner' },
  { key: 'stats', label: 'Stats' },
  { key: 'about', label: 'About / Vision / Mission' },
  { key: 'features', label: 'Why Choose Us (Features)' },
  { key: 'facilities', label: 'Facilities' },
  { key: 'programs', label: 'Programs & Events' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'testimonials', label: 'Testimonials' },
  { key: 'cta', label: 'Admission Call-to-Action' },
];

interface SectionRow {
  key: string;
  label: string;
  visible: boolean;
}

function buildRows(sectionOrder?: string[]): SectionRow[] {
  const labelOf = (k: string) =>
    SECTION_CATALOG.find((s) => s.key === k)?.label ?? k;
  if (!sectionOrder || sectionOrder.length === 0) {
    return SECTION_CATALOG.map((s) => ({ ...s, visible: true }));
  }
  const known = new Set(SECTION_CATALOG.map((s) => s.key));
  const rows: SectionRow[] = sectionOrder
    .filter((k) => known.has(k))
    .map((k) => ({ key: k, label: labelOf(k), visible: true }));
  // Append any catalog sections not present (hidden), so they can be re-enabled.
  for (const s of SECTION_CATALOG) {
    if (!rows.some((r) => r.key === s.key)) {
      rows.push({ key: s.key, label: s.label, visible: false });
    }
  }
  return rows;
}

// ─── Designs catalog (used by the Layout tab's per-section design picker) ───
const DESIGN_CATALOG: { section: string; title: string; options: { id: string; label: string }[] }[] = [
  {
    section: 'about',
    title: 'About Section',
    options: [
      { id: 'design1', label: 'Image Left' },
      { id: 'design2', label: 'Image Right' },
      { id: 'design3', label: 'Centered' },
      { id: 'design4', label: 'Banner Top' },
    ],
  },
  {
    section: 'facilities',
    title: 'Facilities Section',
    options: [
      { id: 'design1', label: 'Cards' },
      { id: 'design2', label: 'Showcase' },
      { id: 'design3', label: 'Compact List' },
      { id: 'design4', label: 'Image Overlay' },
    ],
  },
  {
    section: 'programs',
    title: 'Programs & Events Section',
    options: [
      { id: 'design1', label: 'Dark Cards' },
      { id: 'design2', label: 'Timeline' },
      { id: 'design3', label: 'Side Image' },
      { id: 'design4', label: 'Minimal List' },
    ],
  },
  {
    section: 'gallery',
    title: 'Gallery Section',
    options: [
      { id: 'design1', label: 'Grid' },
      { id: 'design2', label: 'Masonry' },
      { id: 'design3', label: 'Two Column' },
      { id: 'design4', label: 'Tight Strip' },
    ],
  },
  {
    section: 'testimonials',
    title: 'Testimonials Section',
    options: [
      { id: 'design1', label: 'Cards' },
      { id: 'design2', label: 'Spotlight' },
      { id: 'design3', label: 'Two Column' },
      { id: 'design4', label: 'Minimal List' },
    ],
  },
];

// Sections that also have a dedicated (paginated) public page with its own design.
export const PAGE_SECTIONS = new Set(['facilities', 'programs', 'gallery']);

export function LayoutTab({ toast }: { toast: Toast }) {
  const { data, isLoading, isError, error } = useWebsiteContent();
  const updateContent = useUpdateWebsiteContent();
  const [rows, setRows] = useState<SectionRow[]>(buildRows());
  const [designs, setDesigns] = useState<Record<string, string>>({});
  const [pageDesigns, setPageDesigns] = useState<Record<string, string>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!data || hydrated.current) return;
    hydrated.current = true;
    setRows(buildRows(data.sectionOrder));
    setDesigns(data.sectionDesigns || {});
    setPageDesigns(data.pageDesigns || {});
  }, [data]);

  useEffect(() => {
    if (isError) showError(toast, error, 'Failed to load layout');
  }, [isError]);

  const move = (index: number, dir: -1 | 1) => {
    setRows((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const reorder = (from: number, to: number) => {
    setRows((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const toggle = (index: number) =>
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, visible: !r.visible } : r))
    );

  const setDesign = (key: string, value: string) =>
    setDesigns((prev) => ({ ...prev, [key]: value }));

  const setPageDesign = (key: string, value: string) =>
    setPageDesigns((prev) => ({ ...prev, [key]: value }));

  const reset = () => setRows(buildRows());

  const handleSave = async () => {
    try {
      const sectionOrder = rows.filter((r) => r.visible).map((r) => r.key);
      await updateContent.mutateAsync({ sectionOrder, sectionDesigns: designs, pageDesigns });
      toast({ title: 'Saved', description: 'Homepage layout & designs updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save layout');
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Homepage Sections</CardTitle>
          <p className="text-sm text-muted-foreground">
            Drag rows by the <GripVertical className="inline h-3.5 w-3.5" /> handle (or use the
            arrows) to reorder. Toggle visibility and pick a design for each section — all in one
            place. Hidden sections are removed from the public homepage.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.map((row, i) => {
            const designGroup = DESIGN_CATALOG.find((g) => g.section === row.key);
            return (
              <div
                key={row.key}
                draggable
                onDragStart={() => setDragIndex(i)}
                onDragOver={(e) => { e.preventDefault(); if (overIndex !== i) setOverIndex(i); }}
                onDrop={() => { if (dragIndex !== null) reorder(dragIndex, i); setDragIndex(null); setOverIndex(null); }}
                onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                className={`flex flex-col gap-3 rounded-md border p-3 transition ${
                  row.visible ? 'bg-background' : 'bg-muted/40 opacity-70'
                } ${overIndex === i && dragIndex !== null ? 'border-primary ring-1 ring-primary' : ''} ${
                  dragIndex === i ? 'opacity-50' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing" />
                  <div className="flex flex-col">
                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                  <span className="w-6 text-center text-sm text-muted-foreground">{i + 1}</span>
                  <span className="flex-1 font-medium">{row.label}</span>
                  <span className="flex items-center gap-2">
                    {row.visible ? (
                      <Eye className="h-4 w-4 text-green-600" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    )}
                    <Switch checked={row.visible} onCheckedChange={() => toggle(i)} />
                  </span>
                </div>
                {designGroup && row.visible && (
                  <div className="ml-10 space-y-2 border-l-2 border-muted pl-4">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Palette className="h-3.5 w-3.5" /> Choose a design — preview shows the layout shape
                    </div>
                    <DesignPicker
                      section={row.key}
                      options={designGroup.options}
                      value={designs[row.key] || designGroup.options[0].id}
                      onChange={(id) => setDesign(row.key, id)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dedicated Page Layouts</CardTitle>
          <p className="text-sm text-muted-foreground">
            Choose how the standalone Facilities, Programs and Gallery pages display their full
            lists.
          </p>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-3">
          {DESIGN_CATALOG.filter((g) => PAGE_SECTIONS.has(g.section)).map((g) => (
            <div key={g.section} className="space-y-2">
              <Label className="text-xs">{g.title}</Label>
              <DesignPicker
                section={g.section}
                options={g.options}
                value={pageDesigns[g.section] || g.options[0].id}
                onChange={(id) => setPageDesign(g.section, id)}
                columns={2}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={reset} disabled={updateContent.isPending}>
          Reset to default
        </Button>
        <Button onClick={handleSave} disabled={updateContent.isPending}>
          {updateContent.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Layout
        </Button>
      </div>
    </div>
  );
}

export default LayoutTab;

// ─── Live preview helpers ────────────────────────────────────────────────
// Not currently wired into this tab's UI (they backed the removed Designs tab),
// kept here per the section-design tooling for reuse if a live preview is
// added back to the Layout tab.

// Resolve the public web base URL for live preview iframes:
// explicit VITE_WEB_PREVIEW_URL > localhost dev (:3000) > VITE_WEB_URL (production).
export function useWebPreviewBase(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const env = import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined;
    if (env) {
      setUrl(env.replace(/\/$/, ''));
      return;
    }
    const isLocal =
      typeof window !== 'undefined' && window.location.hostname === 'localhost';
    if (isLocal) {
      setUrl('http://localhost:3000');
      return;
    }
    const webUrl = (import.meta.env.VITE_WEB_URL as string | undefined) || '';
    if (webUrl) setUrl(webUrl.replace(/\/$/, ''));
  }, []);
  return url;
}

// Live, scaled iframe preview of a single section, rendered by the public site
// with the organization's real (published) content.
export function LivePreview({
  base,
  section,
  design,
  context,
  orgCode,
}: {
  base: string | null;
  section: string;
  design: string;
  context: 'home' | 'page';
  orgCode: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.22);
  const BASE_W = 1280;
  const BASE_H = 760;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / BASE_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!base || !orgCode) {
    return (
      <div className="flex h-32 w-full items-center justify-center rounded-md border bg-muted/30 text-xs text-muted-foreground">
        Preview loading…
      </div>
    );
  }
  const src = `${base}/preview/${section}?context=${context}&design=${design}&org=${encodeURIComponent(
    orgCode
  )}`;
  return (
    <div
      ref={ref}
      className="relative w-full overflow-hidden rounded-md border bg-white"
      style={{ height: BASE_H * scale }}
    >
      <iframe
        src={src}
        title={`${section} ${design} preview`}
        loading="lazy"
        scrolling="no"
        className="pointer-events-none absolute left-0 top-0 border-0"
        style={{
          width: BASE_W,
          height: BASE_H,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  );
}
