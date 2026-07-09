import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Save } from 'lucide-react';
import { WebsiteContent } from '@/services/websiteService';
import { useWebsiteContent, useUpdateWebsiteContent } from '@/hooks/useWebsite';
import { EMPTY_CONTENT, ImageUploadField, showError, type Toast } from './shared';

// ─── Content tab ──────────────────────────────────────────────────────────
export function ContentTab({ toast }: { toast: Toast }) {
  const { data, isLoading, isError, error } = useWebsiteContent();
  const updateContent = useUpdateWebsiteContent();
  const [content, setContent] = useState<WebsiteContent>(EMPTY_CONTENT);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!data || hydrated.current) return;
    hydrated.current = true;
    setContent({ ...EMPTY_CONTENT, ...data });
  }, [data]);

  useEffect(() => {
    if (isError) showError(toast, error, 'Failed to load content');
  }, [isError]);

  const set = (key: keyof WebsiteContent, value: string) =>
    setContent((c) => ({ ...c, [key]: value }));

  const handleSave = async () => {
    try {
      // Only send the fields this tab edits — `content` is hydrated from the raw
      // API response, which also carries _id/organizationId/createdAt/updatedAt/__v
      // that the backend's strict Joi schema rejects as unknown fields.
      const payload: Partial<WebsiteContent> = {};
      for (const key of Object.keys(EMPTY_CONTENT) as (keyof WebsiteContent)[]) {
        (payload as any)[key] = content[key];
      }
      const res: any = await updateContent.mutateAsync(payload);
      setContent({ ...EMPTY_CONTENT, ...res.data });
      toast({ title: 'Saved', description: 'Website content updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save content');
    }
  };

  if (isLoading) {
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
        <Button onClick={handleSave} disabled={updateContent.isPending}>
          {updateContent.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Content
        </Button>
      </div>
    </div>
  );
}

export default ContentTab;
