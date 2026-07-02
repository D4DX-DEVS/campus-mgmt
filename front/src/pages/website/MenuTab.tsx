import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Save, Plus, Trash2, ArrowUp, ArrowDown, ExternalLink } from 'lucide-react';
import websiteService, { WebsitePage } from '@/services/websiteService';
import { useWebsiteContent, useUpdateWebsiteContent } from '@/hooks/useWebsite';
import { showError, type Toast } from './shared';

// ─── Menu tab (editable top navigation) ─────────────────────────────────────
const DEFAULT_NAV: { label: string; href: string }[] = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Facilities', href: '/facilities' },
  { label: 'Programs', href: '/programs' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Contact', href: '/contact' },
];

export function MenuTab({ toast }: { toast: Toast }) {
  const { data, isLoading: contentLoading, isError, error } = useWebsiteContent();
  const updateContent = useUpdateWebsiteContent();
  const [items, setItems] = useState<{ label: string; href: string; external?: boolean }[]>(DEFAULT_NAV);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [pagesLoading, setPagesLoading] = useState(true);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!data || hydrated.current) return;
    hydrated.current = true;
    const nav = data.navItems;
    setItems(nav && nav.length > 0 ? nav : DEFAULT_NAV);
  }, [data]);

  useEffect(() => {
    if (isError) showError(toast, error, 'Failed to load menu');
  }, [isError]);

  useEffect(() => {
    websiteService
      .getPages()
      .catch(() => ({ data: [] }))
      .then((res: { data?: WebsitePage[] }) => setPages((res.data || []).filter((p) => p.published)))
      .finally(() => setPagesLoading(false));
  }, []);

  const loading = contentLoading || pagesLoading;

  const update = (i: number, key: 'label' | 'href' | 'external', value: string | boolean) =>
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, [key]: value } : it)));

  const move = (i: number, dir: -1 | 1) =>
    setItems((prev) => {
      const next = [...prev];
      const t = i + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[i], next[t]] = [next[t], next[i]];
      return next;
    });

  const remove = (i: number) => setItems((prev) => prev.filter((_, idx) => idx !== i));
  const add = () => setItems((prev) => [...prev, { label: '', href: '/', external: false }]);
  const reset = () => setItems(DEFAULT_NAV);

  const handleSave = async () => {
    try {
      const navItems = items
        .map((it) => ({ label: it.label.trim(), href: it.href.trim(), external: !!it.external }))
        .filter((it) => it.label && it.href);
      await updateContent.mutateAsync({ navItems });
      toast({ title: 'Saved', description: 'Top menu updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save menu');
    }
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
        <CardHeader>
          <CardTitle>Top Navigation Menu</CardTitle>
          <p className="text-sm text-muted-foreground">
            These links appear in the website header. Link to one of your pages, an internal path
            like <code>/about</code>, or turn on <strong>External</strong> for a full URL like{' '}
            <code>https://...</code> (opens in a new tab). Reorder with the arrows.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.map((it, i) => (
            <div key={i} className="space-y-2 rounded-md border p-3">
              <div className="flex items-center gap-2">
                <div className="flex flex-col">
                  <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-6 w-6" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                </div>
                <Input
                  className="flex-1"
                  placeholder="Label (e.g. About)"
                  value={it.label}
                  onChange={(e) => update(i, 'label', e.target.value)}
                />
                <Input
                  className="flex-1"
                  placeholder={it.external ? 'https://example.com' : 'Link (e.g. /about)'}
                  value={it.href}
                  onChange={(e) => update(i, 'href', e.target.value)}
                />
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => remove(i)} aria-label="Remove">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-4 pl-9">
                {pages.length > 0 && !it.external && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Link to page:</span>
                    <select
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      value={pages.some((p) => `/${p.slug}` === it.href) ? it.href : ''}
                      onChange={(e) => e.target.value && update(i, 'href', e.target.value)}
                    >
                      <option value="">— choose —</option>
                      {pages.map((p) => (
                        <option key={p._id} value={`/${p.slug}`}>{p.title}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch
                    checked={!!it.external}
                    onCheckedChange={(v) => update(i, 'external', v)}
                  />
                  <span className="inline-flex items-center gap-1">
                    External link <ExternalLink className="h-3 w-3" />
                  </span>
                </label>
              </div>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={add}>
            <Plus className="mr-2 h-4 w-4" /> Add menu item
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={reset} disabled={updateContent.isPending}>
          Reset to default
        </Button>
        <Button onClick={handleSave} disabled={updateContent.isPending}>
          {updateContent.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Menu
        </Button>
      </div>
    </div>
  );
}

export default MenuTab;
