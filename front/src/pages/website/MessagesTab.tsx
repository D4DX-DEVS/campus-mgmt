import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Mail, MailOpen, Trash2 } from 'lucide-react';
import websiteService, { WebsiteMessage } from '@/services/websiteService';
import { showError, type Toast, type Confirm } from './shared';

// ─── Messages tab ───────────────────────────────────────────────────────────
export function MessagesTab({ toast, confirm }: { toast: Toast; confirm: Confirm }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['website-messages'],
    queryFn: async () => {
      const res = await websiteService.getMessages();
      return (res?.data ?? []) as WebsiteMessage[];
    },
  });
  const items = data ?? [];

  useEffect(() => {
    if (isError) showError(toast, error, 'Failed to load messages');
  }, [isError]);

  const toggleRead = async (it: WebsiteMessage) => {
    queryClient.setQueryData<WebsiteMessage[]>(['website-messages'], (old) =>
      (old ?? []).map((m) => (m._id === it._id ? { ...m, read: !it.read } : m))
    );
    try {
      await websiteService.markMessageRead(it._id, !it.read);
    } catch (err) {
      queryClient.invalidateQueries({ queryKey: ['website-messages'] });
      showError(toast, err, 'Failed to update');
    }
  };

  const remove = (it: WebsiteMessage) => {
    confirm({ title: 'Delete message', description: `Delete message from ${it.name}?`, variant: 'destructive' }, async () => {
      try {
        await websiteService.deleteMessage(it._id);
        queryClient.invalidateQueries({ queryKey: ['website-messages'] });
      } catch (err) {
        showError(toast, err, 'Failed to delete');
      }
    });
  };

  if (isLoading) {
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

export default MessagesTab;
