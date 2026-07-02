import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Plus, Edit, Trash2, Loader2, Save, ArrowUp, ArrowDown, Eye, EyeOff, GripVertical, Layers } from 'lucide-react';
import websiteService, { WebsitePage, WebsitePageSegment } from '@/services/websiteService';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { formService } from '@/services/formService';
import { showError, type Toast, type Confirm } from './shared';
import { LayoutTab } from './LayoutTab';
import { MenuTab } from './MenuTab';

// ─── Pages tab (custom HTML content pages) ─────────────────────────────────
function slugifyClient(input: string): string {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Built-in sections that can be dropped onto any page as a "Section" segment.
const SEGMENT_SECTION_OPTIONS: { key: string; label: string }[] = [
  { key: 'hero', label: 'Hero Banner' },
  { key: 'stats', label: 'Stats Counter' },
  { key: 'about', label: 'About / Vision / Mission' },
  { key: 'facilities', label: 'Facilities' },
  { key: 'features', label: 'Why Choose Us (Features)' },
  { key: 'programs', label: 'Programs & Events' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'testimonials', label: 'Testimonials' },
  { key: 'contact', label: 'Contact / Map' },
  { key: 'cta', label: 'Admission Call-to-Action' },
];

function sectionLabel(key?: string): string {
  return SEGMENT_SECTION_OPTIONS.find((s) => s.key === key)?.label || key || 'Section';
}

function newSegmentId(): string {
  return `seg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

type PageSegment = WebsitePageSegment;

export function PagesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [isSystem, setIsSystem] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<{ title: string; slug: string; published: boolean; order: number }>({
    title: '', slug: '', published: true, order: 0,
  });
  const [segments, setSegments] = useState<PageSegment[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [forms, setForms] = useState<{ slug: string; title: string; status: string }[]>([]);
  // The Home page's "content" is its homepage section layout, so editing it opens
  // the layout & design editor instead of the segment builder.
  const [layoutOpen, setLayoutOpen] = useState(false);

  const isHomePage = (p: WebsitePage) => p.isSystem && p.slug === 'home';

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getPages()
      .then((res) => setPages(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load pages'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  // Published forms available to embed as a segment.
  useEffect(() => {
    formService
      .getForms({ status: 'published', limit: 100 })
      .then((res: { data?: { slug: string; title: string; status: string }[] }) =>
        setForms((res.data || []).map((f) => ({ slug: f.slug, title: f.title, status: f.status })))
      )
      .catch(() => setForms([]));
  }, []);

  const openNew = () => {
    setEditId(null);
    setIsSystem(false);
    setForm({ title: '', slug: '', published: true, order: pages.length });
    setSegments([]);
    setSlugTouched(false);
    setOpen(true);
  };

  const openEdit = (p: WebsitePage) => {
    // Home = the homepage section layout → open the layout & design editor.
    if (isHomePage(p)) {
      setLayoutOpen(true);
      return;
    }
    setEditId(p._id);
    setIsSystem(!!p.isSystem);
    setForm({ title: p.title, slug: p.slug, published: p.published, order: p.order });
    // Back-compat: if a page has legacy `content` but no segments, surface it as one HTML segment.
    const segs = (p.segments && p.segments.length > 0)
      ? p.segments
      : (p.content ? [{ id: newSegmentId(), type: 'html' as const, title: '', html: p.content, visible: true }] : []);
    setSegments(segs.map((s) => ({ ...s })));
    setSlugTouched(true);
    setOpen(true);
  };

  const setTitle = (title: string) =>
    setForm((prev) => ({ ...prev, title, slug: slugTouched ? prev.slug : slugifyClient(title) }));

  // ── Segment editing helpers ──
  const addHtmlSegment = () =>
    setSegments((prev) => [...prev, { id: newSegmentId(), type: 'html', title: '', html: '', visible: true }]);
  const addSectionSegment = () =>
    setSegments((prev) => [...prev, { id: newSegmentId(), type: 'section', sectionKey: 'about', visible: true }]);
  const addFormSegment = () =>
    setSegments((prev) => [...prev, { id: newSegmentId(), type: 'form', formSlug: forms[0]?.slug || '', title: '', visible: true }]);
  const updateSegment = (id: string, patch: Partial<PageSegment>) =>
    setSegments((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const removeSegment = (id: string) =>
    setSegments((prev) => prev.filter((s) => s.id !== id));
  const moveSegment = (index: number, dir: -1 | 1) =>
    setSegments((prev) => {
      const next = [...prev];
      const t = index + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[index], next[t]] = [next[t], next[index]];
      return next;
    });
  const reorderSegment = (from: number, to: number) =>
    setSegments((prev) => {
      if (from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });

  const save = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Title required', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const payload: any = {
        title: form.title.trim(),
        slug: slugifyClient(form.slug || form.title),
        content: '',
        segments: segments.map((s) => ({
          id: s.id,
          type: s.type,
          title: s.title || '',
          html: s.type === 'html' ? (s.html || '') : '',
          sectionKey: s.type === 'section' ? (s.sectionKey || '') : '',
          formSlug: s.type === 'form' ? (s.formSlug || '') : '',
          design: s.design || '',
          visible: s.visible !== false,
        })),
        published: form.published,
        order: form.order,
      };
      if (editId) await websiteService.updatePage(editId, payload);
      else await websiteService.createPage(payload);
      toast({ title: 'Saved', description: 'Page saved.' });
      setOpen(false);
      load();
    } catch (err) {
      showError(toast, err, 'Failed to save page');
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (p: WebsitePage) => {
    try {
      await websiteService.updatePage(p._id, {
        title: p.title,
        slug: p.slug,
        content: p.content || '',
        segments: p.segments || [],
        published: !p.published,
        order: p.order,
      } as any);
      load();
    } catch (err) {
      showError(toast, err, 'Failed to update visibility');
    }
  };

  const remove = async (p: WebsitePage) => {
    if (p.isSystem) {
      toast({ title: 'Default page', description: 'Default pages can be hidden but not deleted.', variant: 'destructive' });
      return;
    }
    confirm(
      {
        title: 'Delete page?',
        description: `"${p.title}" will be permanently removed from your website.`,
        variant: 'destructive',
      },
      async () => {
        try {
          await websiteService.deletePage(p._id);
          toast({ title: 'Deleted' });
          load();
        } catch (err) {
          showError(toast, err, 'Failed to delete page');
        }
      }
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Pages</CardTitle>
            <p className="text-sm text-muted-foreground">
              Default pages (Home, About, Facilities, Programs, Gallery, Contact) plus any custom pages.
              Open a page to add segments — built-in sections or custom HTML — and reorder them.
            </p>
          </div>
          <Button onClick={openNew}>
            <Plus className="mr-2 h-4 w-4" /> New Page
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {pages.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No pages yet. Create your first page.
            </p>
          )}
          {pages.map((p) => (
            <div key={p._id} className="flex items-center gap-3 rounded-md border p-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{p.title}</span>
                  {p.isSystem && (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] uppercase text-primary">Default</span>
                  )}
                  {!p.published && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">Hidden</span>
                  )}
                  {isHomePage(p) ? (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      Menu, section layout &amp; design
                    </span>
                  ) : (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {(p.segments?.length || 0)} segment{(p.segments?.length || 0) === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <span className="text-xs text-muted-foreground">/{p.slug}</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => togglePublished(p)}
                aria-label={p.published ? 'Hide' : 'Show'}
                title={p.published ? 'Hide from site' : 'Show on site'}
              >
                {p.published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => openEdit(p)}
                aria-label={isHomePage(p) ? 'Manage menu & layout' : 'Edit'}
                title={isHomePage(p) ? 'Manage menu, section layout & design' : 'Edit page'}
              >
                {isHomePage(p) ? <Layers className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive disabled:opacity-30"
                disabled={p.isSystem}
                onClick={() => remove(p)}
                aria-label="Delete"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? `Edit Page${isSystem ? ' (Default)' : ''}` : 'New Page'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setTitle(e.target.value)} placeholder="About Us" />
              </div>
              <div className="space-y-1.5">
                <Label>Slug (URL)</Label>
                <Input
                  value={form.slug}
                  disabled={isSystem}
                  onChange={(e) => { setSlugTouched(true); setForm((p) => ({ ...p, slug: e.target.value })); }}
                  onBlur={(e) => setForm((p) => ({ ...p, slug: slugifyClient(e.target.value) }))}
                  placeholder="about-us"
                />
                <p className="text-xs text-muted-foreground">
                  Page URL: /{isSystem ? form.slug : (slugifyClient(form.slug || form.title) || '…')}
                  {isSystem && ' (default page — slug is fixed)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Switch checked={form.published} onCheckedChange={(v) => setForm((p) => ({ ...p, published: v }))} />
              <Label className="font-normal">Published (visible on the website)</Label>
            </div>

            {/* Segment builder */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-sm font-semibold">Page content blocks</Label>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={addSectionSegment}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Section
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={addFormSegment}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Form
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={addHtmlSegment}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add HTML
                  </Button>
                </div>
              </div>

              <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
                Build this page by stacking blocks. You can mix three kinds:
                <ul className="mt-1.5 space-y-1">
                  <li><span className="font-medium text-foreground">Section</span> — reuse a ready-made block (About, Facilities, Gallery, etc.) that pulls live data from your Content tabs.</li>
                  <li><span className="font-medium text-foreground">Form</span> — embed one of your published forms so visitors can submit enquiries; replies arrive under Forms &amp; Leads.</li>
                  <li><span className="font-medium text-foreground">HTML</span> — write your own custom content (text, images, links) for anything that isn't a built-in section.</li>
                </ul>
                Drag blocks by the handle to reorder them.
              </div>

              {segments.length === 0 && (
                <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No blocks yet. Add a Section, Form or HTML block above to start building this page.
                </p>
              )}

              {segments.map((seg, i) => (
                <div
                  key={seg.id}
                  className={`rounded-lg border bg-card p-3 ${dragIndex === i ? 'opacity-50' : ''}`}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragIndex !== null) reorderSegment(dragIndex, i); setDragIndex(null); }}
                  onDragEnd={() => setDragIndex(null)}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" />
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      {seg.type === 'section' ? 'Section' : seg.type === 'form' ? 'Form' : 'HTML'}
                    </span>
                    <span className="truncate text-sm font-medium">
                      {seg.type === 'section'
                        ? sectionLabel(seg.sectionKey)
                        : seg.type === 'form'
                        ? (forms.find((f) => f.slug === seg.formSlug)?.title || seg.formSlug || 'Select a form')
                        : (seg.title || 'Custom HTML')}
                    </span>
                    <div className="ml-auto flex items-center gap-1">
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0} onClick={() => moveSegment(i, -1)} aria-label="Up">
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={i === segments.length - 1} onClick={() => moveSegment(i, 1)} aria-label="Down">
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => updateSegment(seg.id, { visible: !(seg.visible !== false) })}
                        aria-label="Toggle visibility"
                        title={seg.visible !== false ? 'Visible' : 'Hidden'}
                      >
                        {seg.visible !== false ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeSegment(seg.id)} aria-label="Remove">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {seg.type === 'section' ? (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Built-in section</Label>
                      <select
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        value={seg.sectionKey || ''}
                        onChange={(e) => updateSegment(seg.id, { sectionKey: e.target.value })}
                      >
                        {SEGMENT_SECTION_OPTIONS.map((o) => (
                          <option key={o.key} value={o.key}>{o.label}</option>
                        ))}
                      </select>
                      <p className="text-xs text-muted-foreground">
                        Pulls live data managed under the Content tabs.
                      </p>
                    </div>
                  ) : seg.type === 'form' ? (
                    <div className="space-y-1.5">
                      <Label className="text-xs">Form to embed</Label>
                      {forms.length === 0 ? (
                        <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                          No published forms yet. Create and publish a form under{' '}
                          <span className="font-medium">Forms &amp; Leads</span> first, then it will appear here.
                        </p>
                      ) : (
                        <select
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                          value={seg.formSlug || ''}
                          onChange={(e) => updateSegment(seg.id, { formSlug: e.target.value })}
                        >
                          <option value="">Select a form…</option>
                          {forms.map((f) => (
                            <option key={f.slug} value={f.slug}>{f.title}</option>
                          ))}
                        </select>
                      )}
                      <Input
                        value={seg.title || ''}
                        placeholder="Heading above the form (optional)"
                        onChange={(e) => updateSegment(seg.id, { title: e.target.value })}
                      />
                      <p className="text-xs text-muted-foreground">
                        Visitor submissions appear under Forms &amp; Leads &rarr; Responses.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Input
                        value={seg.title || ''}
                        placeholder="Segment heading (optional)"
                        onChange={(e) => updateSegment(seg.id, { title: e.target.value })}
                      />
                      <RichTextEditor
                        value={seg.html || ''}
                        onChange={(html) => updateSegment(seg.id, { html })}
                        placeholder="Write the segment content…"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Page
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Home page layout & design editor (the Home page's content IS its layout) */}
      <Dialog open={layoutOpen} onOpenChange={setLayoutOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Home Page — Menu &amp; Layout</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Manage your website's navigation menu, reorder the homepage sections, show/hide them
              and pick a design for each — all from the Home page.
            </p>
          </DialogHeader>
          <Tabs defaultValue="layout" className="space-y-4">
            <TabsList>
              <TabsTrigger value="layout">Section Layout &amp; Design</TabsTrigger>
              <TabsTrigger value="menu">Navigation Menu</TabsTrigger>
            </TabsList>
            <TabsContent value="layout">
              <LayoutTab toast={toast} />
            </TabsContent>
            <TabsContent value="menu">
              <MenuTab toast={toast} />
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PagesTab;
