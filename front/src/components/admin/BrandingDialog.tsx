import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api';
import { Upload, X, Loader2, Save, Image, Palette, Check } from 'lucide-react';
import { LoginPagePreview } from './LoginPagePreview';
import { DashboardPreview } from './DashboardPreview';

/** Public-website theme presets (mirror shared THEME_PRESETS). */
const THEME_PRESETS = [
  { id: 1, name: 'Maroon & Gold', brand: '#6E1E3C', accent: '#C6A875' },
  { id: 2, name: 'Royal Blue', brand: '#1e3a8a', accent: '#d4af37' },
  { id: 3, name: 'Emerald', brand: '#065f46', accent: '#f59e0b' },
  { id: 4, name: 'Slate & Amber', brand: '#334155', accent: '#f59e0b' },
];

interface BrandingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization: any;
  onSaved?: () => void;
}

interface BrandingState {
  logo: string;
  sidebarLogo: string;
  favicon: string;
  receiptLogo: string;
  pageTitle: string;
  tagline: string;
  primaryColor: string;
  themePreset: number;
  websiteEnabled: boolean;
}

export const BrandingDialog = ({ open, onOpenChange, organization, onSaved }: BrandingDialogProps) => {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<BrandingState>({
    logo: '',
    sidebarLogo: '',
    favicon: '',
    receiptLogo: '',
    pageTitle: '',
    tagline: '',
    primaryColor: '',
    themePreset: 1,
    websiteEnabled: true,
  });

  useEffect(() => {
    if (organization && open) {
      const orgId = organization._id || organization.id;
      setLoading(true);
      apiClient.get(`/organizations/${orgId}`)
        .then(res => {
          const org = res.data?.data || res.data;
          setBranding({
            logo: org.logo || '',
            sidebarLogo: org.sidebarLogo || '',
            favicon: org.favicon || '',
            receiptLogo: org.receiptLogo || '',
            pageTitle: org.pageTitle || '',
            tagline: org.tagline || '',
            primaryColor: org.primaryColor || '',
            themePreset: org.themePreset || 1,
            websiteEnabled: org.websiteEnabled !== false,
          });
        })
        .catch(() => {
          setBranding({
            logo: organization.logo || '',
            sidebarLogo: organization.sidebarLogo || '',
            favicon: organization.favicon || '',
            receiptLogo: organization.receiptLogo || '',
            pageTitle: organization.pageTitle || '',
            tagline: organization.tagline || '',
            primaryColor: organization.primaryColor || '',
            themePreset: organization.themePreset || 1,
            websiteEnabled: organization.websiteEnabled !== false,
          });
        })
        .finally(() => setLoading(false));
    }
  }, [organization, open]);

  const handleUpload = async (file: File, field: keyof BrandingState) => {
    const formData = new FormData();
    formData.append('logo', file);

    const token = localStorage.getItem('auth_token');
    const baseUrl = import.meta.env.VITE_API_URL || '/api';
    try {
      const response = await fetch(`${baseUrl}/upload/logo`, {
        method: 'POST',
        headers: { 'Authorization': token ? `Bearer ${token}` : '' },
        body: formData,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || 'Upload failed');
      }

      const result = await response.json();
      setBranding(prev => ({ ...prev, [field]: result.data.cdnUrl }));
      toast({ title: 'Uploaded', description: `${formatFieldName(field)} uploaded successfully` });
    } catch (err: any) {
      toast({ title: 'Upload failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const orgId = organization._id || organization.id;
      await apiClient.put(`/organizations/${orgId}`, {
        logo: branding.logo || undefined,
        sidebarLogo: branding.sidebarLogo || undefined,
        favicon: branding.favicon || undefined,
        receiptLogo: branding.receiptLogo || undefined,
        pageTitle: branding.pageTitle || undefined,
        tagline: branding.tagline || undefined,
        primaryColor: branding.primaryColor || undefined,
        themePreset: branding.themePreset,
        websiteEnabled: branding.websiteEnabled,
      });
      toast({ title: 'Saved', description: 'Branding settings updated successfully' });
      onSaved?.();
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.response?.data?.message || 'Failed to save', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Palette className="w-5 h-5" />
            Branding Settings — {organization?.name}
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
          {/* Left: Configuration */}
          <div className="space-y-5">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Image className="w-4 h-4" /> Logos & Icons
              </h3>

              <ImageUploadField
                label="Main Logo (Login Page)"
                value={branding.logo}
                onUpload={(file) => handleUpload(file, 'logo')}
                onClear={() => setBranding(prev => ({ ...prev, logo: '' }))}
                hint="Recommended: 200x80px, PNG/SVG, max 5MB"
              />

              <ImageUploadField
                label="Sidebar Logo"
                value={branding.sidebarLogo}
                onUpload={(file) => handleUpload(file, 'sidebarLogo')}
                onClear={() => setBranding(prev => ({ ...prev, sidebarLogo: '' }))}
                hint="Recommended: 40x40px or 120x40px, PNG/SVG"
              />

              <ImageUploadField
                label="Favicon (Browser Tab Icon)"
                value={branding.favicon}
                onUpload={(file) => handleUpload(file, 'favicon')}
                onClear={() => setBranding(prev => ({ ...prev, favicon: '' }))}
                hint="Recommended: 32x32px or 64x64px, PNG/ICO"
              />

              <ImageUploadField
                label="Receipt Logo"
                value={branding.receiptLogo}
                onUpload={(file) => handleUpload(file, 'receiptLogo')}
                onClear={() => setBranding(prev => ({ ...prev, receiptLogo: '' }))}
                hint="Recommended: 150x60px, PNG (used in printed receipts)"
              />
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-semibold">Text & Color</h3>

              <div className="space-y-2">
                <Label htmlFor="pageTitle">Page Title (Browser Tab)</Label>
                <Input
                  id="pageTitle"
                  value={branding.pageTitle}
                  onChange={e => setBranding(prev => ({ ...prev, pageTitle: e.target.value }))}
                  placeholder="e.g., ABC School Portal"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="tagline">Tagline (Login Page)</Label>
                <Input
                  id="tagline"
                  value={branding.tagline}
                  onChange={e => setBranding(prev => ({ ...prev, tagline: e.target.value }))}
                  placeholder="e.g., Empowering Education"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="primaryColor">Primary Brand Color</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="primaryColor"
                    value={branding.primaryColor || '#0f172a'}
                    onChange={e => setBranding(prev => ({ ...prev, primaryColor: e.target.value }))}
                    className="w-10 h-10 rounded border cursor-pointer"
                  />
                  <Input
                    value={branding.primaryColor}
                    onChange={e => setBranding(prev => ({ ...prev, primaryColor: e.target.value }))}
                    placeholder="#0f172a"
                    className="flex-1"
                  />
                  {branding.primaryColor && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setBranding(prev => ({ ...prev, primaryColor: '' }))}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Palette className="w-4 h-4" /> Public Website Theme
              </h3>

              <div className="space-y-2">
                <Label>Theme Preset</Label>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_PRESETS.map((preset) => {
                    const selected = branding.themePreset === preset.id;
                    return (
                      <button
                        type="button"
                        key={preset.id}
                        onClick={() => setBranding(prev => ({ ...prev, themePreset: preset.id }))}
                        className={`flex items-center gap-2 rounded-md border p-2 text-left text-xs transition-colors ${
                          selected ? 'border-primary ring-1 ring-primary' : 'hover:border-primary/50'
                        }`}
                      >
                        <span className="flex gap-1">
                          <span className="h-5 w-5 rounded" style={{ background: preset.brand }} />
                          <span className="h-5 w-5 rounded" style={{ background: preset.accent }} />
                        </span>
                        <span className="flex-1 truncate">{preset.name}</span>
                        {selected && <Check className="w-4 h-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Colors for the public website. A Primary Brand Color above overrides the preset&apos;s brand colour.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label className="text-sm">Website Enabled</Label>
                  <p className="text-[10px] text-muted-foreground">
                    When off, the public website shows a &quot;coming soon&quot; placeholder.
                  </p>
                </div>
                <Switch
                  checked={branding.websiteEnabled}
                  onCheckedChange={(v) => setBranding(prev => ({ ...prev, websiteEnabled: v }))}
                />
              </div>
            </div>

            <Button onClick={handleSave} disabled={saving} className="w-full">
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save Branding
            </Button>
          </div>

          {/* Right: Live Previews */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold">Live Preview</h3>

            <LoginPagePreview
              logo={branding.logo || null}
              orgName={organization?.name || ''}
              tagline={branding.tagline}
              primaryColor={branding.primaryColor}
            />

            <DashboardPreview
              sidebarLogo={branding.sidebarLogo || null}
              mainLogo={branding.logo || null}
              orgName={organization?.name || ''}
              favicon={branding.favicon || null}
              pageTitle={branding.pageTitle}
              primaryColor={branding.primaryColor}
            />
          </div>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

function ImageUploadField({
  label,
  value,
  onUpload,
  onClear,
  hint,
}: {
  label: string;
  value: string;
  onUpload: (file: File) => void;
  onClear: () => void;
  hint: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileSize, setFileSize] = useState<string>('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileSize(formatFileSize(file.size));
    onUpload(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {value ? (
        <div className="flex items-center gap-3 p-2 border rounded-md bg-muted/30">
          <img src={value} alt={label} className="h-10 w-auto max-w-[80px] object-contain rounded" />
          <div className="flex-1 min-w-0">
            <p className="text-xs truncate text-muted-foreground">{value.split('/').pop()}</p>
            {fileSize && <p className="text-[10px] text-muted-foreground">{fileSize}</p>}
          </div>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={onClear}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <div
          className="border-2 border-dashed rounded-md p-3 text-center cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="w-5 h-5 mx-auto text-muted-foreground mb-1" />
          <p className="text-xs text-muted-foreground">Click to upload</p>
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">{hint}</p>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp,image/svg+xml,image/x-icon"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}

function formatFieldName(field: string): string {
  return field.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase());
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
