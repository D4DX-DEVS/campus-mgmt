import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Edit, Trash2, Loader2, Save, Mail, MailOpen, ArrowUp, ArrowDown, Eye, EyeOff, Upload, X, Check, Palette, ExternalLink } from 'lucide-react';
import websiteService, {
  WebsiteContent,
  WebsiteFacility,
  WebsiteFeature,
  WebsiteProgram,
  WebsiteGalleryImage,
  WebsiteTestimonial,
  WebsiteMessage,
} from '@/services/websiteService';
import { organizationsApi } from '@/services/organizations';
import { domainService } from '@/services/domainService';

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
  theme: { title: 'Theme & Branding', desc: 'Colours, logo, favicon and public-site visibility.' },
  menu: { title: 'Menu', desc: 'Navigation links shown in the website header.' },
  banners: { title: 'Banners', desc: 'Hero slideshow images on the homepage.' },
  layout: { title: 'Layout', desc: 'Order and visibility of homepage sections.' },
  designs: { title: 'Designs', desc: 'Choose a layout style for each homepage section. Pick from four designs and preview each before saving.' },
  facilities: { title: 'Facilities', desc: 'Campus facilities shown on the website.' },
  features: { title: 'Features', desc: 'Why-choose-us highlights.' },
  programs: { title: 'Programs & Events', desc: 'Programs and events listed on the website.' },
  gallery: { title: 'Gallery', desc: 'Photo gallery images.' },
  testimonials: { title: 'Testimonials', desc: 'Reviews and quotes from your community.' },
  messages: { title: 'Messages', desc: 'Contact form submissions (leads).' },
};

const Website = () => {
  const { toast } = useToast();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const params = useParams<{ section?: string }>();
  const section =
    params.section && WEBSITE_SECTIONS[params.section] ? params.section : 'content';
  const meta = WEBSITE_SECTIONS[section];

  const renderPanel = () => {
    switch (section) {
      case 'theme':
        return <ThemeTab toast={toast} />;
      case 'menu':
        return <MenuTab toast={toast} />;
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
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{meta.title}</h1>
            <p className="text-sm text-muted-foreground">{meta.desc}</p>
          </div>
          <PreviewWebsiteButton />
        </div>

        {renderPanel()}
      </div>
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
  const [items, setItems] = useState<{ label: string; href: string }[]>(DEFAULT_NAV);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => {
        const nav = res.data?.navItems;
        setItems(nav && nav.length > 0 ? nav : DEFAULT_NAV);
      })
      .catch((err) => showError(toast, err, 'Failed to load menu'))
      .finally(() => setLoading(false));
  }, [toast]);

  const update = (i: number, key: 'label' | 'href', value: string) =>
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
  const add = () => setItems((prev) => [...prev, { label: '', href: '/' }]);
  const reset = () => setItems(DEFAULT_NAV);

  const handleSave = async () => {
    setSaving(true);
    try {
      const navItems = items
        .map((it) => ({ label: it.label.trim(), href: it.href.trim() }))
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
            These links appear in the website header. Use a path like <code>/about</code> or a full
            URL like <code>https://...</code>. Reorder with the arrows.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-2 rounded-md border p-2">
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
                placeholder="Link (e.g. /about)"
                value={it.href}
                onChange={(e) => update(i, 'href', e.target.value)}
              />
              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => remove(i)} aria-label="Remove">
                <Trash2 className="h-4 w-4" />
              </Button>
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => setRows(buildRows(res.data?.sectionOrder)))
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

  const toggle = (index: number) =>
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, visible: !r.visible } : r))
    );

  const reset = () => setRows(buildRows());

  const handleSave = async () => {
    setSaving(true);
    try {
      const sectionOrder = rows.filter((r) => r.visible).map((r) => r.key);
      await websiteService.updateContent({ sectionOrder });
      toast({ title: 'Saved', description: 'Homepage layout updated.' });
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
            Reorder sections with the arrows and toggle visibility. Hidden
            sections are removed from the public homepage.
          </p>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.map((row, i) => (
            <div
              key={row.key}
              className={`flex items-center gap-3 rounded-md border p-3 ${
                row.visible ? 'bg-background' : 'bg-muted/40 opacity-70'
              }`}
            >
              <div className="flex flex-col">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label="Move up"
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label="Move down"
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </div>
              <span className="w-6 text-center text-sm text-muted-foreground">
                {i + 1}
              </span>
              <span className="flex-1 font-medium">{row.label}</span>
              <span className="flex items-center gap-2">
                {row.visible ? (
                  <Eye className="h-4 w-4 text-green-600" />
                ) : (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                )}
                <Switch
                  checked={row.visible}
                  onCheckedChange={() => toggle(i)}
                />
              </span>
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

// Schematic mini-layout so admins can visually identify each design without screenshots.
function DesignPreview({ section, design }: { section: string; design: string }) {
  const img = 'rounded-sm bg-primary/30';
  const line = 'rounded-full bg-muted-foreground/40';
  const card = 'rounded-sm border border-muted-foreground/20 bg-muted/40';

  const Lines = ({ n = 3, w = 'full' }: { n?: number; w?: string }) => (
    <div className="flex flex-col gap-1">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className={`h-1 ${line}`} style={{ width: i === n - 1 ? '60%' : w === 'full' ? '100%' : w }} />
      ))}
    </div>
  );

  const frame = 'flex h-24 w-full gap-2 overflow-hidden rounded-md border bg-background p-2';

  if (section === 'about') {
    if (design === 'design1')
      return (
        <div className={frame}>
          <div className={`${img} w-1/2`} />
          <div className="flex w-1/2 flex-col justify-center"><Lines n={4} /></div>
        </div>
      );
    if (design === 'design2')
      return (
        <div className={frame}>
          <div className="flex w-1/2 flex-col justify-center"><Lines n={4} /></div>
          <div className={`${img} w-1/2`} />
        </div>
      );
    if (design === 'design3')
      return (
        <div className={`${frame} flex-col items-center justify-center`}>
          <div className={`${img} h-10 w-1/3`} />
          <div className="w-2/3"><Lines n={2} /></div>
        </div>
      );
    return (
      <div className={`${frame} flex-col`}>
        <div className={`${img} h-10 w-full`} />
        <Lines n={2} />
      </div>
    );
  }

  if (section === 'facilities') {
    if (design === 'design1')
      return (
        <div className={frame}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${card} flex w-1/3 flex-col gap-1 p-1`}>
              <div className={`${img} h-8 w-full`} />
              <div className={`h-1 ${line}`} />
            </div>
          ))}
        </div>
      );
    if (design === 'design2')
      return (
        <div className={`${frame} flex-col`}>
          <div className="flex h-1/2 gap-2">
            <div className={`${img} w-1/3`} />
            <div className="flex flex-1 items-center"><Lines n={2} /></div>
          </div>
          <div className="flex h-1/2 gap-2">
            <div className="flex flex-1 items-center"><Lines n={2} /></div>
            <div className={`${img} w-1/3`} />
          </div>
        </div>
      );
    if (design === 'design3')
      return (
        <div className={`${frame} flex-col justify-center gap-1`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${card} flex items-center gap-2 p-1`}>
              <div className={`${img} h-4 w-4`} />
              <div className={`h-1 flex-1 ${line}`} />
            </div>
          ))}
        </div>
      );
    return (
      <div className={frame}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${img} relative flex w-1/3 items-end p-1`}>
            <div className="h-1 w-2/3 rounded-full bg-background/70" />
          </div>
        ))}
      </div>
    );
  }

  if (section === 'programs') {
    if (design === 'design1')
      return (
        <div className={`${frame} bg-slate-800`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex w-1/3 flex-col gap-1 rounded-sm bg-white/10 p-1">
              <div className="h-8 w-full rounded-sm bg-white/20" />
              <div className="h-1 w-2/3 rounded-full bg-white/40" />
            </div>
          ))}
        </div>
      );
    if (design === 'design2')
      return (
        <div className={`${frame} flex-col justify-center gap-1 pl-4`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="relative flex items-center gap-2">
              <div className="absolute -left-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-primary/50" />
              <div className={`h-1 flex-1 ${line}`} />
            </div>
          ))}
        </div>
      );
    if (design === 'design3')
      return (
        <div className={frame}>
          <div className={`${img} w-2/5`} />
          <div className="flex flex-1 flex-col justify-center gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`h-1 ${line}`} style={{ width: '90%' }} />
            ))}
          </div>
        </div>
      );
    return (
      <div className={`${frame} flex-col justify-center gap-1`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="h-4 w-6 rounded-sm bg-primary/30" />
            <div className={`h-1 flex-1 ${line}`} />
          </div>
        ))}
      </div>
    );
  }

  if (section === 'gallery') {
    if (design === 'design1')
      return (
        <div className={frame}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${img} aspect-square h-full`} />
          ))}
        </div>
      );
    if (design === 'design2')
      return (
        <div className={frame}>
          <div className="flex w-1/4 flex-col gap-2"><div className={`${img} h-2/3`} /><div className={`${img} h-1/3`} /></div>
          <div className="flex w-1/4 flex-col gap-2"><div className={`${img} h-1/3`} /><div className={`${img} h-2/3`} /></div>
          <div className="flex w-1/4 flex-col gap-2"><div className={`${img} h-2/3`} /><div className={`${img} h-1/3`} /></div>
          <div className="flex w-1/4 flex-col gap-2"><div className={`${img} h-1/3`} /><div className={`${img} h-2/3`} /></div>
        </div>
      );
    if (design === 'design3')
      return (
        <div className={frame}>
          <div className={`${img} w-1/2`} />
          <div className={`${img} w-1/2`} />
        </div>
      );
    return (
      <div className={`${frame} items-center`}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className={`${img} h-8 flex-1`} />
        ))}
      </div>
    );
  }

  // testimonials
  if (design === 'design1')
    return (
      <div className={frame}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`${card} flex w-1/3 flex-col gap-1 p-1`}>
            <Lines n={2} />
            <div className="mt-auto flex items-center gap-1"><div className={`${img} h-3 w-3 rounded-full`} /><div className={`h-1 w-1/2 ${line}`} /></div>
          </div>
        ))}
      </div>
    );
  if (design === 'design2')
    return (
      <div className={`${frame} flex-col items-center justify-center gap-1`}>
        <div className={`${img} h-5 w-5 rounded-full`} />
        <div className="w-3/4"><Lines n={2} /></div>
      </div>
    );
  if (design === 'design3')
    return (
      <div className={frame}>
        {[0, 1].map((i) => (
          <div key={i} className={`${card} flex w-1/2 flex-col gap-1 p-1`}>
            <Lines n={2} />
            <div className="mt-auto flex items-center gap-1"><div className={`${img} h-3 w-3 rounded-full`} /><div className={`h-1 w-1/2 ${line}`} /></div>
          </div>
        ))}
      </div>
    );
  return (
    <div className={`${frame} flex-col justify-center gap-2`}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-2">
          <div className={`${img} h-4 w-4 rounded-full`} />
          <div className="flex-1"><Lines n={1} /></div>
        </div>
      ))}
    </div>
  );
}

function DesignsTab({ toast }: { toast: Toast }) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    websiteService
      .getContent()
      .then((res) => setSelected(res.data?.sectionDesigns || {}))
      .catch((err) => showError(toast, err, 'Failed to load designs'))
      .finally(() => setLoading(false));
  }, [toast]);

  const choose = (section: string, design: string) =>
    setSelected((prev) => ({ ...prev, [section]: design }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await websiteService.updateContent({ sectionDesigns: selected });
      toast({ title: 'Saved', description: 'Section designs updated.' });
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
      {DESIGN_CATALOG.map((group) => {
        const current = selected[group.section] || 'design1';
        return (
          <Card key={group.section}>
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
                      <DesignPreview section={group.section} design={opt.id} />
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
      ) : empty ? (
        <p className="py-12 text-center text-sm text-muted-foreground">No items yet.</p>
      ) : (
        children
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

// Persistent "Preview Website" button shown on every Website sub-page. Opens the
// public site: explicit VITE_WEB_PREVIEW_URL > localhost dev preview (:3200) >
// the organization's active domain mapping.
function PreviewWebsiteButton() {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const env = import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined;
      if (env) {
        setUrl(env.replace(/\/$/, ''));
        return;
      }
      const isLocal =
        typeof window !== 'undefined' && window.location.hostname === 'localhost';
      if (isLocal) {
        setUrl('http://localhost:3200');
        return;
      }
      try {
        const domains = await domainService.getDomains();
        if (!active) return;
        const pick =
          domains.find((d) => d.status === 'active' && d.isPrimary) ||
          domains.find((d) => d.status === 'active') ||
          domains[0];
        if (pick) setUrl(`https://${pick.domain}`);
      } catch {
        /* no preview available */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!url) return null;
  return (
    <Button variant="outline" asChild>
      <a href={url} target="_blank" rel="noopener noreferrer">
        <ExternalLink className="mr-2 h-4 w-4" /> Preview Website
      </a>
    </Button>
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
