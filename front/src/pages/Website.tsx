import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Edit, Trash2, Loader2, Save, Mail, MailOpen, ArrowUp, ArrowDown, Eye, EyeOff, Upload, X, Check, Copy, Palette, ExternalLink, GripVertical, Layers } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import websiteService, {
  WebsiteContent,
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGalleryImage,
  WebsiteTestimonial,
  WebsiteMessage,
  WebsitePage,
  WebsitePageSegment,
} from '@/services/websiteService';
import { RichTextEditor } from '@/components/ui/rich-text-editor';
import { organizationsApi } from '@/services/organizations';
import { domainService } from '@/services/domainService';
import { DesignPicker } from '@/components/website/DesignThumb';
import { formService } from '@/services/formService';
import { useAuth } from '@/contexts/AuthContext';

const EMPTY_CONTENT: WebsiteContent = {
  schoolName: '',
  tagline: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImageUrl: '',
  aboutTitle: '',
  aboutBody: '',
  visionBody: '',
  missionBody: '',
  address: '',
  phone: '',
  email: '',
  whatsapp: '',
  mapEmbed: '',
  facebook: '',
  instagram: '',
  youtube: '',
  twitter: '',
  statStudents: '',
  statTeachers: '',
  statYears: '',
  statAwards: '',
};

const WEBSITE_SECTIONS: Record<string, { title: string; desc: string }> = {
  content: { title: 'Content', desc: 'Identity, hero, about, vision/mission and contact details.' },
  theme: { title: 'Settings', desc: 'Colours, logo, favicon and public-site visibility.' },
  menu: { title: 'Menu', desc: 'Navigation links shown in the website header.' },
  pages: { title: 'Pages', desc: 'Every page of your website (Home, About, Facilities, Programs, Gallery, Contact + your own). Open the Home page to manage its menu, section layout & design; open any other page to add sections, forms or custom HTML.' },
  banners: { title: 'Banners', desc: 'Hero slideshow images on the homepage.' },
  layout: { title: 'Layout', desc: 'Drag to reorder homepage sections, toggle visibility, and pick each section\u2019s design.' },
  designs: { title: 'Designs', desc: 'Choose a layout style for each homepage section. Pick from four designs and preview each before saving.' },
  facilities: { title: 'Facilities', desc: 'Campus facilities shown on the website.' },
  features: { title: 'Features', desc: 'Why-choose-us highlights.' },
  programs: { title: 'Programs & Events', desc: 'Programs and events listed on the website.' },
  gallery: { title: 'Gallery', desc: 'Photo gallery images.' },
  testimonials: { title: 'Testimonials', desc: 'Reviews and quotes from your community.' },
  messages: { title: 'Messages', desc: 'Contact form submissions (leads).' },
};

// Website Setup is just two simple tabs: Pages (everything about page content &
// layout) and Settings (theme/branding). Menu & section layout are managed from
// inside the Home page, so they aren't separate tabs.
const SETUP_SECTIONS = ['pages', 'theme'];

const Website = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const params = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const section =
    params.section && WEBSITE_SECTIONS[params.section] ? params.section : 'content';
  const meta = WEBSITE_SECTIONS[section];

  const renderPanel = (key: string) => {
    switch (key) {
      case 'theme':
        return <ThemeTab toast={toast} />;
      case 'menu':
        return <MenuTab toast={toast} />;
      case 'pages':
        return <PagesTab toast={toast} confirm={confirm} />;
      case 'banners':
        return <BannersTab toast={toast} />;
      case 'layout':
        return <LayoutTab toast={toast} />;
      case 'designs':
        return <DesignsTab toast={toast} />;
      case 'facilities':
        return <FacilitiesTab toast={toast} confirm={confirm} />;
      case 'features':
        return <FeaturesTab toast={toast} confirm={confirm} />;
      case 'programs':
        return <ProgramsTab toast={toast} confirm={confirm} />;
      case 'gallery':
        return <GalleryTab toast={toast} confirm={confirm} />;
      case 'testimonials':
        return <TestimonialsTab toast={toast} confirm={confirm} />;
      case 'messages':
        return <MessagesTab toast={toast} confirm={confirm} />;
      case 'content':
      default:
        return <ContentTab toast={toast} />;
    }
  };

  return (
    <AppLayout>
      <Tabs
        value={section}
        onValueChange={(value) => navigate(`/website/${value}`)}
        className="space-y-6"
      >
        <PageHeader title="Website" subtitle={meta.desc} icon={Layers}>
          <PreviewWebsiteButton />
        </PageHeader>

        {/* Setup sections show inline tabs; Content/Engage panels render directly */}
        {SETUP_SECTIONS.includes(section) && (
          <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-3">
            <span className="px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Setup Settings
            </span>
            <TabsList className="h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
              {SETUP_SECTIONS.map((key) => (
                <TabsTrigger key={key} value={key} className="px-3 py-1.5 text-xs">
                  {WEBSITE_SECTIONS[key].title}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        )}

        {Object.keys(WEBSITE_SECTIONS).map((key) => (
          <TabsContent key={key} value={key} className="space-y-6">
            {section === key && renderPanel(key)}
          </TabsContent>
        ))}
      </Tabs>
      <ConfirmationComponent />
    </AppLayout>
  );
};

type Toast = ReturnType<typeof useToast>['toast'];
type Confirm = ReturnType<typeof useConfirmation>['confirm'];

function showError(toast: Toast, err: any, fallback: string) {
  toast({
    title: 'Error',
    description: err?.response?.data?.message || err?.message || fallback,
    variant: 'destructive',
  });
}

// ─── Content tab ──────────────────────────────────────────────────────────
function ContentTab({ toast }: { toast: Toast }) {
  const [content, setContent] = useState<WebsiteContent>(EMPTY_CONTENT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => setContent({ ...EMPTY_CONTENT, ...res.data }))
      .catch((err) => showError(toast, err, 'Failed to load content'))
      .finally(() => setLoading(false));
  }, [toast]);

  const set = (key: keyof WebsiteContent, value: string) =>
    setContent((c) => ({ ...c, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const { _id, organizationId, ...payload } = content;
      const res = await websiteService.updateContent(payload);
      setContent({ ...EMPTY_CONTENT, ...res.data });
      toast({ title: 'Saved', description: 'Website content updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save content');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const field = (
    label: string,
    key: keyof WebsiteContent,
    opts: { textarea?: boolean; rows?: number } = {}
  ) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {opts.textarea ? (
        <Textarea
          rows={opts.rows ?? 3}
          value={(content[key] as string) ?? ''}
          onChange={(e) => set(key, e.target.value)}
        />
      ) : (
        <Input
          value={(content[key] as string) ?? ''}
          onChange={(e) => set(key, e.target.value)}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Identity & Hero</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {field('School Name', 'schoolName')}
          {field('Tagline', 'tagline')}
          {field('Hero Title', 'heroTitle', { textarea: true, rows: 2 })}
          {field('Hero Subtitle', 'heroSubtitle', { textarea: true, rows: 2 })}
          <div className="md:col-span-2">
            <ImageUploadField
              label="Hero Image"
              value={content.heroImageUrl ?? ''}
              onChange={(v) => set('heroImageUrl', v)}
              toast={toast}
              hint="Shown in the About section and as a hero fallback."
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>About / Vision / Mission</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {field('About Title', 'aboutTitle')}
          {field('About Body', 'aboutBody', { textarea: true, rows: 4 })}
          {field('Vision', 'visionBody', { textarea: true, rows: 3 })}
          {field('Mission', 'missionBody', { textarea: true, rows: 3 })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contact</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {field('Address', 'address', { textarea: true, rows: 2 })}
          {field('Phone', 'phone')}
          {field('Email', 'email')}
          {field('WhatsApp', 'whatsapp')}
          {field('Map Embed (iframe/url)', 'mapEmbed', { textarea: true, rows: 2 })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Social Links</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {field('Facebook', 'facebook')}
          {field('Instagram', 'instagram')}
          {field('YouTube', 'youtube')}
          {field('Twitter / X', 'twitter')}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Home Stats</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          {field('Students', 'statStudents')}
          {field('Teachers', 'statTeachers')}
          {field('Years', 'statYears')}
          {field('Awards', 'statAwards')}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Content
        </Button>
      </div>
    </div>
  );
}

// ─── Theme tab (org branding: logo, theme preset, colours, enable) ──────────
const THEME_PRESETS = [
  { id: 1, name: 'Maroon & Gold', brand: '#6E1E3C', accent: '#C6A875' },
  { id: 2, name: 'Royal Blue', brand: '#1e3a8a', accent: '#d4af37' },
  { id: 3, name: 'Emerald', brand: '#065f46', accent: '#f59e0b' },
  { id: 4, name: 'Slate & Amber', brand: '#334155', accent: '#f59e0b' },
];

interface ThemeState {
  logo: string;
  favicon: string;
  primaryColor: string;
  themePreset: number;
  websiteEnabled: boolean;
}

const EMPTY_THEME: ThemeState = {
  logo: '',
  favicon: '',
  primaryColor: '',
  themePreset: 1,
  websiteEnabled: true,
};

function ThemeTab({ toast }: { toast: Toast }) {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeState>(EMPTY_THEME);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<keyof ThemeState | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cur = await organizationsApi.getCurrentOrganization();
        const id = (cur.data as any)?._id || (cur.data as any)?.id;
        if (!id) throw new Error('No organization found');
        const full = await organizationsApi.getOrganization(id);
        const org: any = full.data;
        if (!active) return;
        setOrgId(id);
        setTheme({
          logo: org.logo || '',
          favicon: org.favicon || '',
          primaryColor: org.primaryColor || THEME_PRESETS[(org.themePreset || 1) - 1]?.brand || '',
          themePreset: org.themePreset || 1,
          websiteEnabled: org.websiteEnabled !== false,
        });
      } catch (err) {
        if (active) showError(toast, err, 'Failed to load theme');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  const upload = async (file: File, field: 'logo' | 'favicon') => {
    setUploading(field);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const token = localStorage.getItem('auth_token');
      const baseUrl = import.meta.env.VITE_API_URL || '/api';
      const res = await fetch(`${baseUrl}/upload/logo`, {
        method: 'POST',
        headers: { Authorization: token ? `Bearer ${token}` : '' },
        body: formData,
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.message || 'Upload failed');
      }
      const data = await res.json();
      setTheme((t) => ({ ...t, [field]: data.data.cdnUrl }));
      toast({ title: 'Uploaded', description: `${field} uploaded.` });
    } catch (err) {
      showError(toast, err, 'Upload failed');
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async () => {
    if (!orgId) return;
    setSaving(true);
    try {
      await organizationsApi.updateOrganization(orgId, {
        logo: theme.logo || undefined,
        favicon: theme.favicon || undefined,
        primaryColor: theme.primaryColor || undefined,
        themePreset: theme.themePreset,
        websiteEnabled: theme.websiteEnabled,
      } as any);
      toast({ title: 'Saved', description: 'Theme updated. The public site refreshes shortly.' });
    } catch (err) {
      showError(toast, err, 'Failed to save theme');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const imageField = (
    label: string,
    field: 'logo' | 'favicon',
    hint: string
  ) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border bg-muted/40">
          {theme[field] ? (
            <img src={theme[field] as string} alt={label} className="max-h-full max-w-full object-contain" />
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
          {theme[field] && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs text-destructive hover:underline"
              onClick={() => setTheme((t) => ({ ...t, [field]: '' }))}
            >
              <X className="h-3 w-3" /> Remove
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Theme Preset</CardTitle>
          <p className="text-sm text-muted-foreground">
            Pick a colour theme for your public website. The primary colour drives buttons, headers and accents.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {THEME_PRESETS.map((p) => {
              const selected = theme.themePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setTheme((t) => ({ ...t, themePreset: p.id, primaryColor: p.brand }))
                  }
                  className={`relative flex flex-col gap-2 rounded-lg border p-3 text-left transition ${
                    selected ? 'border-primary ring-2 ring-primary/40' : 'hover:border-primary/50'
                  }`}
                >
                  {selected && (
                    <Check className="absolute right-2 top-2 h-4 w-4 text-primary" />
                  )}
                  <div className="flex gap-1.5">
                    <span className="h-8 w-8 rounded" style={{ backgroundColor: p.brand }} />
                    <span className="h-8 w-8 rounded" style={{ backgroundColor: p.accent }} />
                  </div>
                  <span className="text-xs font-medium">{p.name}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Primary Colour</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <input
            type="color"
            value={theme.primaryColor || '#6E1E3C'}
            onChange={(e) => setTheme((t) => ({ ...t, primaryColor: e.target.value }))}
            className="h-10 w-14 cursor-pointer rounded border"
            aria-label="Primary colour"
          />
          <Input
            value={theme.primaryColor}
            onChange={(e) => setTheme((t) => ({ ...t, primaryColor: e.target.value }))}
            placeholder="#6E1E3C"
            className="max-w-[160px]"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Logo & Favicon</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          {imageField('Logo', 'logo', 'Shown in the website header. PNG/SVG, transparent background.')}
          {imageField('Favicon', 'favicon', 'Browser tab icon. 32x32 or 64x64 PNG/ICO.')}
        </CardContent>
      </Card>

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
          <Switch
            checked={theme.websiteEnabled}
            onCheckedChange={(v) => setTheme((t) => ({ ...t, websiteEnabled: v }))}
          />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Theme
        </Button>
      </div>
    </div>
  );
}

// ─── Menu tab (editable top navigation) ─────────────────────────────────────
const DEFAULT_NAV: { label: string; href: string }[] = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Facilities', href: '/facilities' },
  { label: 'Programs', href: '/programs' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Contact', href: '/contact' },
];

function MenuTab({ toast }: { toast: Toast }) {
  const [items, setItems] = useState<{ label: string; href: string; external?: boolean }[]>(DEFAULT_NAV);
  const [pages, setPages] = useState<WebsitePage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([websiteService.getContent(), websiteService.getPages().catch(() => ({ data: [] }))])
      .then(([res, pagesRes]) => {
        const nav = res.data?.navItems;
        setItems(nav && nav.length > 0 ? nav : DEFAULT_NAV);
        setPages((pagesRes.data || []).filter((p: WebsitePage) => p.published));
      })
      .catch((err) => showError(toast, err, 'Failed to load menu'))
      .finally(() => setLoading(false));
  }, [toast]);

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
    setSaving(true);
    try {
      const navItems = items
        .map((it) => ({ label: it.label.trim(), href: it.href.trim(), external: !!it.external }))
        .filter((it) => it.label && it.href);
      await websiteService.updateContent({ navItems });
      toast({ title: 'Saved', description: 'Top menu updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save menu');
    } finally {
      setSaving(false);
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
        <Button variant="outline" onClick={reset} disabled={saving}>
          Reset to default
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Menu
        </Button>
      </div>
    </div>
  );
}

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

function PagesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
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

// ─── Banners tab (hero carousel images) ─────────────────────────────────────
async function uploadImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('logo', file);
  const token = localStorage.getItem('auth_token');
  const baseUrl = import.meta.env.VITE_API_URL || '/api';
  const res = await fetch(`${baseUrl}/upload/logo`, {
    method: 'POST',
    headers: { Authorization: token ? `Bearer ${token}` : '' },
    body: formData,
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.message || 'Upload failed');
  }
  const data = await res.json();
  return data.data.cdnUrl as string;
}

function BannersTab({ toast }: { toast: Toast }) {
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => setImages(res.data?.bannerImages || []))
      .catch((err) => showError(toast, err, 'Failed to load banners'))
      .finally(() => setLoading(false));
  }, [toast]);

  const move = (i: number, dir: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev];
      const t = i + dir;
      if (t < 0 || t >= next.length) return prev;
      [next[i], next[t]] = [next[t], next[i]];
      return next;
    });

  const remove = (i: number) => setImages((prev) => prev.filter((_, idx) => idx !== i));

  const onUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setImages((prev) => [...prev, url]);
      toast({ title: 'Uploaded', description: 'Banner added. Remember to save.' });
    } catch (err) {
      showError(toast, err, 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await websiteService.updateContent({ bannerImages: images });
      toast({ title: 'Saved', description: 'Hero banners updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save banners');
    } finally {
      setSaving(false);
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
          <CardTitle>Hero Banners</CardTitle>
          <p className="text-sm text-muted-foreground">
            Images shown in the rotating hero carousel at the top of the homepage. Recommended:
            wide landscape images (e.g. 1920×800). Reorder with the arrows.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {images.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No banners yet — the site shows the default banners until you add some.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {images.map((url, i) => (
              <div key={url + i} className="overflow-hidden rounded-lg border">
                <div className="aspect-[21/9] bg-muted/40">
                  <img src={url} alt={`Banner ${i + 1}`} className="h-full w-full object-cover" />
                </div>
                <div className="flex items-center justify-between gap-2 p-2">
                  <span className="text-xs text-muted-foreground">#{i + 1}</span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => remove(i)} aria-label="Remove">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload banner
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUpload(f);
                e.target.value = '';
              }}
            />
          </label>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Banners
        </Button>
      </div>
    </div>
  );
}

// ─── Layout tab (homepage section order + visibility) ───────────────────────
const SECTION_CATALOG: { key: string; label: string }[] = [
  { key: 'hero', label: 'Hero Banner' },
  { key: 'stats', label: 'Stats' },
  { key: 'about', label: 'About / Vision / Mission' },
  { key: 'facilities', label: 'Facilities' },
  { key: 'programs', label: 'Programs & Events' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'testimonials', label: 'Testimonials' },
  { key: 'cta', label: 'Admission Call-to-Action' },
];
const DEFAULT_SECTION_ORDER = SECTION_CATALOG.map((s) => s.key);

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

function LayoutTab({ toast }: { toast: Toast }) {
  const [rows, setRows] = useState<SectionRow[]>(buildRows());
  const [designs, setDesigns] = useState<Record<string, string>>({});
  const [pageDesigns, setPageDesigns] = useState<Record<string, string>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => {
        setRows(buildRows(res.data?.sectionOrder));
        setDesigns(res.data?.sectionDesigns || {});
        setPageDesigns(res.data?.pageDesigns || {});
      })
      .catch((err) => showError(toast, err, 'Failed to load layout'))
      .finally(() => setLoading(false));
  }, [toast]);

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
    setSaving(true);
    try {
      const sectionOrder = rows.filter((r) => r.visible).map((r) => r.key);
      await websiteService.updateContent({ sectionOrder, sectionDesigns: designs, pageDesigns });
      toast({ title: 'Saved', description: 'Homepage layout & designs updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save layout');
    } finally {
      setSaving(false);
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
        <Button variant="outline" onClick={reset} disabled={saving}>
          Reset to default
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Layout
        </Button>
      </div>
    </div>
  );
}

// ─── Designs tab ────────────────────────────────────────────────────────────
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

// Resolve the public web base URL for live preview iframes:
// explicit VITE_WEB_PREVIEW_URL > localhost dev (:3000) > VITE_WEB_URL (production).
function useWebPreviewBase(): string | null {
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

// Sections that also have a dedicated (paginated) public page with its own design.
const PAGE_SECTIONS = new Set(['facilities', 'programs', 'gallery']);

// Live, scaled iframe preview of a single section, rendered by the public site
// with the organization's real (published) content.
function LivePreview({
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

function DesignsTab({ toast }: { toast: Toast }) {
  const { user, organizations } = useAuth();
  const webBase = useWebPreviewBase();
  const orgCode =
    organizations.find((o) => o.organizationId === user?.organizationId)?.code ||
    organizations.find((o) => o.isHome)?.code ||
    organizations[0]?.code ||
    null;

  const [context, setContext] = useState<'home' | 'page'>('home');
  const [home, setHome] = useState<Record<string, string>>({});
  const [pageSel, setPageSel] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => {
        setHome(res.data?.sectionDesigns || {});
        setPageSel(res.data?.pageDesigns || {});
      })
      .catch((err) => showError(toast, err, 'Failed to load designs'))
      .finally(() => setLoading(false));
  }, [toast]);

  const groups =
    context === 'home'
      ? DESIGN_CATALOG
      : DESIGN_CATALOG.filter((g) => PAGE_SECTIONS.has(g.section));
  const selected = context === 'home' ? home : pageSel;
  const setSelected = context === 'home' ? setHome : setPageSel;
  const choose = (section: string, design: string) =>
    setSelected((prev) => ({ ...prev, [section]: design }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await websiteService.updateContent({ sectionDesigns: home, pageDesigns: pageSel });
      toast({ title: 'Saved', description: 'Designs updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save designs');
    } finally {
      setSaving(false);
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
      <div className="inline-flex rounded-lg border bg-muted/30 p-1">
        {(['home', 'page'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setContext(c)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
              context === c
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {c === 'home' ? 'Home page' : 'Section pages'}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {context === 'home'
          ? 'Choose how each section appears on the homepage.'
          : 'Choose how the dedicated Facilities, Programs and Gallery pages display their full lists.'}
      </p>

      {groups.map((group) => {
        const current = selected[group.section] || 'design1';
        return (
          <Card key={`${context}-${group.section}`}>
            <CardHeader>
              <CardTitle>{group.title}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Selected: <span className="font-medium text-foreground">
                  {group.options.find((o) => o.id === current)?.label}
                </span>
              </p>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {group.options.map((opt) => {
                  const active = current === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => choose(group.section, opt.id)}
                      className={`group relative flex flex-col gap-2 rounded-lg border-2 p-2 text-left transition ${
                        active
                          ? 'border-primary ring-2 ring-primary/20'
                          : 'border-muted hover:border-primary/40'
                      }`}
                    >
                      {active && (
                        <span className="absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <LivePreview
                        base={webBase}
                        section={group.section}
                        design={opt.id}
                        context={context}
                        orgCode={orgCode}
                      />
                      <span className="text-sm font-medium">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Designs
        </Button>
      </div>
    </div>
  );
}

// ─── Generic section helpers ────────────────────────────────────────────────
function PublishedBadge({ published }: { published: boolean }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
        published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
      }`}
    >
      {published ? 'Published' : 'Hidden'}
    </span>
  );
}

// ─── Facilities tab ─────────────────────────────────────────────────────────
function FacilitiesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteFacility[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteFacility | null>(null);
  const [form, setForm] = useState({ title: '', description: '', imageUrl: '', icon: '', order: 0, published: true });

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getFacilities()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load facilities'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setForm({ title: '', description: '', imageUrl: '', icon: '', order: 0, published: true });
    setOpen(true);
  };
  const openEdit = (it: WebsiteFacility) => {
    setEditing(it);
    setForm({
      title: it.title,
      description: it.description || '',
      imageUrl: it.imageUrl || '',
      icon: it.icon || '',
      order: it.order ?? 0,
      published: it.published,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Validation', description: 'Title is required.', variant: 'destructive' });
      return;
    }
    try {
      if (editing) await websiteService.updateFacility(editing._id, form);
      else await websiteService.createFacility(form);
      setOpen(false);
      load();
      toast({ title: 'Saved', description: 'Facility saved.' });
    } catch (err) {
      showError(toast, err, 'Failed to save facility');
    }
  };

  const remove = (it: WebsiteFacility) => {
    confirm({ title: 'Delete facility', description: `Delete "${it.title}"?`, variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteFacility(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  return (
    <SectionShell title="Facilities" onAdd={openNew} loading={loading} empty={items.length === 0}>
      {items.map((it) => (
        <RowCard
          key={it._id}
          title={it.title}
          subtitle={it.description}
          imageUrl={it.imageUrl}
          published={it.published}
          order={it.order}
          onEdit={() => openEdit(it)}
          onDelete={() => remove(it)}
        />
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Facility' : 'New Facility'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <LabeledInput label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <LabeledTextarea label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <ImageUploadField label="Image" value={form.imageUrl} onChange={(v) => setForm({ ...form, imageUrl: v })} toast={toast} />
            <LabeledInput label="Icon" value={form.icon} onChange={(v) => setForm({ ...form, icon: v })} />
            <LabeledNumber label="Order" value={form.order} onChange={(v) => setForm({ ...form, order: v })} />
            <PublishedToggle value={form.published} onChange={(v) => setForm({ ...form, published: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

// ─── Features tab ───────────────────────────────────────────────────────────
function FeaturesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteFeature | null>(null);
  const [form, setForm] = useState({ title: '', description: '', icon: '', order: 0, published: true });

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getFeatures()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load features'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setForm({ title: '', description: '', icon: '', order: 0, published: true });
    setOpen(true);
  };
  const openEdit = (it: WebsiteFeature) => {
    setEditing(it);
    setForm({ title: it.title, description: it.description || '', icon: it.icon || '', order: it.order ?? 0, published: it.published });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Validation', description: 'Title is required.', variant: 'destructive' });
      return;
    }
    try {
      if (editing) await websiteService.updateFeature(editing._id, form);
      else await websiteService.createFeature(form);
      setOpen(false);
      load();
      toast({ title: 'Saved', description: 'Feature saved.' });
    } catch (err) {
      showError(toast, err, 'Failed to save feature');
    }
  };

  const remove = (it: WebsiteFeature) => {
    confirm({ title: 'Delete feature', description: `Delete "${it.title}"?`, variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteFeature(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  return (
    <SectionShell title="Features" onAdd={openNew} loading={loading} empty={items.length === 0}>
      {items.map((it) => (
        <RowCard
          key={it._id}
          title={it.title}
          subtitle={it.description}
          published={it.published}
          order={it.order}
          onEdit={() => openEdit(it)}
          onDelete={() => remove(it)}
        />
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Feature' : 'New Feature'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <LabeledInput label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <LabeledTextarea label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <LabeledInput label="Icon" value={form.icon} onChange={(v) => setForm({ ...form, icon: v })} />
            <LabeledNumber label="Order" value={form.order} onChange={(v) => setForm({ ...form, order: v })} />
            <PublishedToggle value={form.published} onChange={(v) => setForm({ ...form, published: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

// ─── Programs tab ───────────────────────────────────────────────────────────
function ProgramsTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteProgram | null>(null);
  const [form, setForm] = useState({ title: '', description: '', date: '', location: '', imageUrl: '', published: true });

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getPrograms()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load programs'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setForm({ title: '', description: '', date: '', location: '', imageUrl: '', published: true });
    setOpen(true);
  };
  const openEdit = (it: WebsiteProgram) => {
    setEditing(it);
    setForm({
      title: it.title,
      description: it.description || '',
      date: it.date ? it.date.slice(0, 10) : '',
      location: it.location || '',
      imageUrl: it.imageUrl || '',
      published: it.published,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast({ title: 'Validation', description: 'Title is required.', variant: 'destructive' });
      return;
    }
    const payload: Partial<WebsiteProgram> = {
      title: form.title,
      description: form.description,
      location: form.location,
      imageUrl: form.imageUrl,
      published: form.published,
      date: form.date ? new Date(form.date).toISOString() : undefined,
    };
    try {
      if (editing) await websiteService.updateProgram(editing._id, payload);
      else await websiteService.createProgram(payload);
      setOpen(false);
      load();
      toast({ title: 'Saved', description: 'Program saved.' });
    } catch (err) {
      showError(toast, err, 'Failed to save program');
    }
  };

  const remove = (it: WebsiteProgram) => {
    confirm({ title: 'Delete program', description: `Delete "${it.title}"?`, variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteProgram(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  return (
    <SectionShell title="Programs" onAdd={openNew} loading={loading} empty={items.length === 0}>
      {items.map((it) => (
        <RowCard
          key={it._id}
          title={it.title}
          subtitle={[it.location, it.date ? new Date(it.date).toLocaleDateString() : ''].filter(Boolean).join(' • ')}
          imageUrl={it.imageUrl}
          published={it.published}
          onEdit={() => openEdit(it)}
          onDelete={() => remove(it)}
        />
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Program' : 'New Program'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <LabeledInput label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <LabeledTextarea label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <LabeledInput label="Location" value={form.location} onChange={(v) => setForm({ ...form, location: v })} />
            </div>
            <ImageUploadField label="Image" value={form.imageUrl} onChange={(v) => setForm({ ...form, imageUrl: v })} toast={toast} />
            <PublishedToggle value={form.published} onChange={(v) => setForm({ ...form, published: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

// ─── Gallery tab ────────────────────────────────────────────────────────────
function GalleryTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteGalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteGalleryImage | null>(null);
  const [form, setForm] = useState({ title: '', category: 'Campus', imageUrl: '', order: 0, published: true });

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getGallery()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load gallery'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setForm({ title: '', category: 'Campus', imageUrl: '', order: 0, published: true });
    setOpen(true);
  };
  const openEdit = (it: WebsiteGalleryImage) => {
    setEditing(it);
    setForm({ title: it.title || '', category: it.category || 'Campus', imageUrl: it.imageUrl, order: it.order ?? 0, published: it.published });
    setOpen(true);
  };

  const save = async () => {
    if (!form.imageUrl.trim()) {
      toast({ title: 'Validation', description: 'Image URL is required.', variant: 'destructive' });
      return;
    }
    try {
      if (editing) await websiteService.updateGalleryImage(editing._id, form);
      else await websiteService.createGalleryImage(form);
      setOpen(false);
      load();
      toast({ title: 'Saved', description: 'Image saved.' });
    } catch (err) {
      showError(toast, err, 'Failed to save image');
    }
  };

  const remove = (it: WebsiteGalleryImage) => {
    confirm({ title: 'Delete image', description: 'Delete this image?', variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteGalleryImage(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  return (
    <SectionShell title="Gallery" onAdd={openNew} loading={loading} empty={items.length === 0}>
      {items.map((it) => (
        <RowCard
          key={it._id}
          title={it.title || it.category}
          subtitle={it.category}
          imageUrl={it.imageUrl}
          published={it.published}
          order={it.order}
          onEdit={() => openEdit(it)}
          onDelete={() => remove(it)}
        />
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Image' : 'New Image'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <ImageUploadField label="Image" value={form.imageUrl} onChange={(v) => setForm({ ...form, imageUrl: v })} toast={toast} />
            <LabeledInput label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <LabeledInput label="Category" value={form.category} onChange={(v) => setForm({ ...form, category: v })} />
            <LabeledNumber label="Order" value={form.order} onChange={(v) => setForm({ ...form, order: v })} />
            <PublishedToggle value={form.published} onChange={(v) => setForm({ ...form, published: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

// ─── Testimonials tab ────────────────────────────────────────────────────────
function TestimonialsTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteTestimonial[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WebsiteTestimonial | null>(null);
  const [form, setForm] = useState({ name: '', role: '', message: '', imageUrl: '', rating: 5, order: 0, published: true });

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getTestimonials()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load testimonials'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', role: '', message: '', imageUrl: '', rating: 5, order: 0, published: true });
    setOpen(true);
  };
  const openEdit = (it: WebsiteTestimonial) => {
    setEditing(it);
    setForm({
      name: it.name || '',
      role: it.role || '',
      message: it.message || '',
      imageUrl: it.imageUrl || '',
      rating: it.rating ?? 5,
      order: it.order ?? 0,
      published: it.published,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast({ title: 'Validation', description: 'Name is required.', variant: 'destructive' });
      return;
    }
    try {
      if (editing) await websiteService.updateTestimonial(editing._id, form);
      else await websiteService.createTestimonial(form);
      setOpen(false);
      load();
      toast({ title: 'Saved', description: 'Testimonial saved.' });
    } catch (err) {
      showError(toast, err, 'Failed to save testimonial');
    }
  };

  const remove = (it: WebsiteTestimonial) => {
    confirm({ title: 'Delete testimonial', description: 'Delete this testimonial?', variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteTestimonial(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  return (
    <SectionShell title="Testimonials" onAdd={openNew} loading={loading} empty={items.length === 0}>
      {items.map((it) => (
        <RowCard
          key={it._id}
          title={it.name}
          subtitle={[it.role, it.rating ? `★ ${it.rating}` : ''].filter(Boolean).join(' · ')}
          imageUrl={it.imageUrl}
          published={it.published}
          order={it.order}
          onEdit={() => openEdit(it)}
          onDelete={() => remove(it)}
        />
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Testimonial' : 'New Testimonial'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <LabeledInput label="Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <LabeledInput label="Role / Designation" value={form.role} onChange={(v) => setForm({ ...form, role: v })} />
            <LabeledTextarea label="Message" value={form.message} onChange={(v) => setForm({ ...form, message: v })} />
            <ImageUploadField label="Photo" value={form.imageUrl} onChange={(v) => setForm({ ...form, imageUrl: v })} toast={toast} aspect="square" />
            <LabeledNumber label="Rating (0-5)" value={form.rating} onChange={(v) => setForm({ ...form, rating: v })} />
            <LabeledNumber label="Order" value={form.order} onChange={(v) => setForm({ ...form, order: v })} />
            <PublishedToggle value={form.published} onChange={(v) => setForm({ ...form, published: v })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionShell>
  );
}

// ─── Messages tab ───────────────────────────────────────────────────────────
function MessagesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const [items, setItems] = useState<WebsiteMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    websiteService
      .getMessages()
      .then((res) => setItems(res.data || []))
      .catch((err) => showError(toast, err, 'Failed to load messages'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => load(), [load]);

  const toggleRead = async (it: WebsiteMessage) => {
    try {
      await websiteService.markMessageRead(it._id, !it.read);
      setItems((arr) => arr.map((m) => (m._id === it._id ? { ...m, read: !it.read } : m)));
    } catch (err) {
      showError(toast, err, 'Failed to update');
    }
  };

  const remove = (it: WebsiteMessage) => {
    confirm({ title: 'Delete message', description: `Delete message from ${it.name}?`, variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteMessage(it._id);
        load();
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (items.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">No messages yet.</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((m) => (
        <Card key={m._id} className={m.read ? 'opacity-75' : ''}>
          <CardContent className="flex items-start justify-between gap-4 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{m.name}</span>
                {!m.read && <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">New</span>}
              </div>
              <p className="text-xs text-muted-foreground">
                {m.email} {m.phone ? `• ${m.phone}` : ''} • {new Date(m.createdAt).toLocaleString()}
              </p>
              {m.subject && <p className="text-sm font-medium">{m.subject}</p>}
              <p className="whitespace-pre-wrap text-sm">{m.message}</p>
            </div>
            <div className="flex flex-shrink-0 gap-1">
              <Button variant="ghost" size="icon" onClick={() => toggleRead(m)} title={m.read ? 'Mark unread' : 'Mark read'}>
                {m.read ? <Mail className="h-4 w-4" /> : <MailOpen className="h-4 w-4" />}
              </Button>
              <Button variant="ghost" size="icon" onClick={() => remove(m)} title="Delete">
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Shared building blocks ─────────────────────────────────────────────────
function SectionShell({
  title,
  onAdd,
  loading,
  empty,
  children,
}: {
  title: string;
  onAdd: () => void;
  loading: boolean;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button size="sm" onClick={onAdd}>
          <Plus className="mr-2 h-4 w-4" /> Add
        </Button>
      </div>
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <>
          {empty && <p className="py-12 text-center text-sm text-muted-foreground">No items yet.</p>}
          {children}
        </>
      )}
    </div>
  );
}

function RowCard({
  title,
  subtitle,
  imageUrl,
  published,
  order,
  onEdit,
  onDelete,
}: {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  published: boolean;
  order?: number;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4 p-3">
        <div className="flex min-w-0 items-center gap-3">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="h-12 w-12 flex-shrink-0 rounded object-cover" />
          ) : null}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-medium">{title}</span>
              <PublishedBadge published={published} />
              {typeof order === 'number' && <span className="text-xs text-muted-foreground">#{order}</span>}
            </div>
            {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <div className="flex flex-shrink-0 gap-1">
          <Button variant="ghost" size="icon" onClick={onEdit} title="Edit">
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onDelete} title="Delete">
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function LabeledInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

// Reusable image field: upload from device (not a link) with live thumbnail preview,
// replace and remove. Stores the uploaded CDN url in the same string field.
function ImageUploadField({
  label,
  value,
  onChange,
  toast,
  aspect = 'video',
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  toast: Toast;
  aspect?: 'video' | 'square';
  hint?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const box = aspect === 'square' ? 'h-28 w-28' : 'h-28 w-48';

  const onPick = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadImage(file);
      onChange(url);
      toast({ title: 'Uploaded', description: `${label} image uploaded.` });
    } catch (err) {
      showError(toast, err, 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-end gap-3">
        {value ? (
          <div className="relative">
            <img
              src={value}
              alt={label}
              className={`${box} rounded-md border object-cover`}
            />
            <button
              type="button"
              onClick={() => onChange('')}
              className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground shadow"
              aria-label="Remove image"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div
            className={`${box} flex items-center justify-center rounded-md border border-dashed bg-muted/30 text-center text-xs text-muted-foreground`}
          >
            No image
          </div>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {value ? 'Replace' : 'Upload image'}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPick(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// Persistent "Preview Website" button shown on every Website sub-page.
// Shows the org-specific preview URL (active connected domain, or /preview/site/<code>)
// and opens it in a new tab. Port fixed to :3000 (Next.js web app).
function PreviewWebsiteButton() {
  const { user, organizations } = useAuth();
  const [finalUrl, setFinalUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const orgCode =
    organizations.find((o) => o.organizationId === user?.organizationId)?.code ||
    organizations.find((o) => o.isHome)?.code ||
    organizations[0]?.code ||
    null;

  useEffect(() => {
    if (!orgCode) return;
    let active = true;
    (async () => {
      // On localhost: always use the built-in /org/:code/landing route — skip
      // domain lookup so a connected production domain doesn't hijack local preview.
      if (window.location.hostname === 'localhost') {
        setFinalUrl(`${window.location.origin}/org/${orgCode.toLowerCase()}/landing`);
        return;
      }

      // Production: explicit URL override takes priority.
      const env = import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined;
      if (env) {
        setFinalUrl(`${env.replace(/\/$/, '')}/preview/site/${orgCode}`);
        return;
      }

      // Production: prefer an active connected domain.
      try {
        const domains = await domainService.getDomains();
        if (!active) return;
        const pick =
          domains.find((d) => d.status === 'active' && d.isPrimary) ||
          domains.find((d) => d.status === 'active');
        if (pick) {
          setFinalUrl(`https://${pick.domain}`);
          return;
        }
      } catch { /* fall through */ }

      // Production fallback: VITE_WEB_URL preview route, or own landing route.
      const webUrl = (import.meta.env.VITE_WEB_URL as string | undefined || '').replace(/\/$/, '');
      setFinalUrl(
        webUrl
          ? `${webUrl}/preview/site/${orgCode}`
          : `${window.location.origin}/org/${orgCode.toLowerCase()}/landing`
      );
    })();
    return () => { active = false; };
  }, [orgCode]);

  const handleCopy = () => {
    if (!finalUrl) return;
    navigator.clipboard.writeText(finalUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (!finalUrl) return null;
  return (
    <div className="flex items-center gap-1.5">
      <code className="hidden max-w-[260px] truncate rounded border bg-muted/60 px-2 py-1 text-xs text-muted-foreground sm:block">
        {finalUrl}
      </code>
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleCopy} title="Copy preview URL">
        {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={finalUrl} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Preview
        </a>
      </Button>
    </div>
  );
}

function LabeledTextarea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function LabeledNumber({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </div>
  );
}

function PublishedToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-md border p-3">
      <Label>Published</Label>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}

export default Website;
