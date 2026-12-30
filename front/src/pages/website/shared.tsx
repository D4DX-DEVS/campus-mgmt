import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useConfirmation } from '@/hooks/useConfirmation';
import { Plus, Edit, Trash2, Loader2, Upload, X, Check, Copy, ExternalLink } from 'lucide-react';
import { WebsiteContent } from '@/services/websiteService';
import { domainService } from '@/services/domainService';
import { useAuth } from '@/contexts/AuthContext';
import { pingPreviewBase } from '@/lib/previewAvailability';

/**
 * Shared building blocks for the Website admin tabs — moved verbatim from the
 * old Website.tsx monolith so every tab keeps identical markup/behaviour.
 */

export type Toast = ReturnType<typeof useToast>['toast'];
export type Confirm = ReturnType<typeof useConfirmation>['confirm'];

export function showError(toast: Toast, err: any, fallback: string) {
  toast({
    title: 'Error',
    description: err?.response?.data?.message || err?.message || fallback,
    variant: 'destructive',
  });
}

export const EMPTY_CONTENT: WebsiteContent = {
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

export async function uploadImage(file: File): Promise<string> {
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

export function SectionShell({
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

export function RowCard({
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

export function LabeledInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function LabeledTextarea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function LabeledNumber({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </div>
  );
}

export function PublishedToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between rounded-md border p-3">
      <Label>Published</Label>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}

// Reusable image field: upload from device (not a link) with live thumbnail preview,
// replace and remove. Stores the uploaded CDN url in the same string field.
export function ImageUploadField({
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
export function PreviewWebsiteButton({ code }: { code?: string }) {
  const { user, organizations } = useAuth();
  const [finalUrl, setFinalUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const orgCode =
    code ||
    organizations.find((o) => o.organizationId === user?.organizationId)?.code ||
    organizations.find((o) => o.isHome)?.code ||
    organizations[0]?.code ||
    null;

  useEffect(() => {
    if (!orgCode) return;
    let active = true;
    (async () => {
      // On localhost: prefer the Next.js public site when it's running (it is
      // the real site — templates/theme render correctly there); fall back to
      // the built-in /org/:code/landing route. Skip domain lookup so a
      // connected production domain doesn't hijack local preview.
      if (window.location.hostname === 'localhost') {
        const nextBase =
          (import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined)?.replace(/\/$/, '') ||
          'http://localhost:3000';
        const reachable = await pingPreviewBase(nextBase);
        if (!active) return;
        setFinalUrl(
          reachable
            ? `${nextBase}/preview/site/${orgCode}`
            : `${window.location.origin}/org/${orgCode.toLowerCase()}/landing`
        );
        return;
      }

      // Production: explicit URL override takes priority.
      const env = import.meta.env.VITE_WEB_PREVIEW_URL as string | undefined;
      if (env) {
        setFinalUrl(`${env.replace(/\/$/, '')}/preview/site/${orgCode}`);
        return;
      }

      // Production: prefer an active connected domain. Skipped when a school was
      // picked explicitly, since the domain list is not filtered by it.
      if (!code) try {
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
  }, [orgCode, code]);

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
