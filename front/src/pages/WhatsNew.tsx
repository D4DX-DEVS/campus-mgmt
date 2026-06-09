import { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Pencil, Sparkles, CheckCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import platformUpdateService, { PlatformUpdate, CreatePlatformUpdateData } from '@/services/platformUpdateService';

const tagStyles: Record<string, string> = {
  feature: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  improvement: 'bg-blue-50 text-blue-700 border-blue-200',
  fix: 'bg-amber-50 text-amber-700 border-amber-200',
  announcement: 'bg-purple-50 text-purple-700 border-purple-200',
};
const tagLabels: Record<string, string> = {
  feature: 'New Feature',
  improvement: 'Improvement',
  fix: 'Fix',
  announcement: 'Announcement',
};

const WhatsNew = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isPlatformAdmin = user?.role === 'platform_admin';

  const [createOpen, setCreateOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [version, setVersion] = useState('');
  const [tag, setTag] = useState('feature');
  const [isPublished, setIsPublished] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ['platform-updates'],
    queryFn: () => platformUpdateService.getAll({ limit: 100 }),
  });
  const updates: PlatformUpdate[] = data?.data || [];

  const resetForm = () => {
    setEditId(null);
    setTitle('');
    setBody('');
    setVersion('');
    setTag('feature');
    setIsPublished(true);
  };

  const openCreate = () => {
    resetForm();
    setCreateOpen(true);
  };

  const openEdit = (u: PlatformUpdate) => {
    setEditId(u._id);
    setTitle(u.title);
    setBody(u.body);
    setVersion(u.version || '');
    setTag(u.tag);
    setIsPublished(u.isPublished);
    setCreateOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (d: CreatePlatformUpdateData) =>
      editId ? platformUpdateService.update(editId, d) : platformUpdateService.create(d),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates-unread'] });
      toast({ title: editId ? 'Update saved' : 'Update published' });
      setCreateOpen(false);
      resetForm();
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to save', variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => platformUpdateService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
      toast({ title: 'Update deleted' });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => platformUpdateService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates-unread'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => platformUpdateService.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates-unread'] });
    },
  });

  const handleSave = () => {
    if (title.trim().length < 3 || body.trim().length < 3) {
      toast({ title: 'Title and details are required', variant: 'destructive' });
      return;
    }
    saveMutation.mutate({ title: title.trim(), body: body.trim(), version: version.trim() || undefined, tag, isPublished });
  };

  const hasUnread = updates.some((u) => !u.isRead);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">What's New</h1>
              <p className="text-sm text-muted-foreground">Product updates and improvements to the platform.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasUnread && (
              <Button variant="outline" size="sm" onClick={() => markAllReadMutation.mutate()}>
                <CheckCheck className="w-4 h-4 mr-2" /> Mark all read
              </Button>
            )}
            {isPlatformAdmin && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="w-4 h-4 mr-2" /> New update
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : updates.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center text-muted-foreground">
              No product updates yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {updates.map((u) => (
              <Card
                key={u._id}
                className={`transition-colors ${!u.isRead ? 'border-l-4 border-l-primary' : ''}`}
                onMouseEnter={() => { if (!u.isRead) markReadMutation.mutate(u._id); }}
              >
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <Badge variant="outline" className={tagStyles[u.tag]}>{tagLabels[u.tag]}</Badge>
                        {u.version && <span className="text-xs font-mono text-muted-foreground">v{u.version}</span>}
                        {!u.isPublished && <Badge variant="outline" className="bg-gray-100 text-gray-600">Draft</Badge>}
                        {!u.isRead && <span className="text-[11px] font-semibold text-primary">NEW</span>}
                      </div>
                      <h3 className="font-semibold text-base">{u.title}</h3>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">{u.body}</p>
                      <p className="text-[11px] text-muted-foreground mt-2">
                        {new Date(u.publishedAt || u.createdAt).toLocaleDateString()} · {u.createdByName}
                      </p>
                    </div>
                    {isPlatformAdmin && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(u._id)}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {isPlatformAdmin && (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editId ? 'Edit update' : 'New product update'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. New attendance report" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select value={tag} onValueChange={setTag}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="feature">New Feature</SelectItem>
                      <SelectItem value="improvement">Improvement</SelectItem>
                      <SelectItem value="fix">Fix</SelectItem>
                      <SelectItem value="announcement">Announcement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Version (optional)</Label>
                  <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="e.g. 1.4.0" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Details</Label>
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder="Describe what changed…" />
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox checked={isPublished} onCheckedChange={(v) => setIsPublished(v === true)} />
                Published (visible to all admins)
              </label>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button onClick={handleSave} disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {editId ? 'Save' : 'Publish'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AppLayout>
  );
};

export default WhatsNew;
