import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Save, Upload, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { useWebsiteContent, useUpdateWebsiteContent } from '@/hooks/useWebsite';
import { showError, uploadImage, type Toast } from './shared';

// ─── Banners tab (hero carousel images) ─────────────────────────────────────
export function BannersTab({ toast }: { toast: Toast }) {
  const { data, isLoading, isError, error } = useWebsiteContent();
  const updateContent = useUpdateWebsiteContent();
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    if (!data || hydrated.current) return;
    hydrated.current = true;
    setImages(data.bannerImages || []);
  }, [data]);

  useEffect(() => {
    if (isError) showError(toast, error, 'Failed to load banners');
  }, [isError]);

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
    try {
      await updateContent.mutateAsync({ bannerImages: images });
      toast({ title: 'Saved', description: 'Hero banners updated.' });
    } catch (err) {
      showError(toast, err, 'Failed to save banners');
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
        <Button onClick={handleSave} disabled={updateContent.isPending}>
          {updateContent.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Banners
        </Button>
      </div>
    </div>
  );
}

export default BannersTab;
