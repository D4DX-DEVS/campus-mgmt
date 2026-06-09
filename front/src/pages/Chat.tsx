import { useState, useRef, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Plus, Send, Search, MessagesSquare, ArrowLeft, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { chatService, ChatConversation, ChatMessage, ChatDirectoryUser } from '@/services/chatService';

function initials(name?: string) {
  if (!name) return '?';
  return name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}
function timeLabel(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { day: '2-digit', month: 'short' });
}

export default function Chat() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: convData, isLoading: loadingConvs } = useQuery({
    queryKey: ['chat-conversations'],
    queryFn: () => chatService.getConversations(),
    refetchInterval: 15000,
  });
  const conversations: ChatConversation[] = convData?.data || [];
  const active = conversations.find((c) => c._id === activeId) || null;

  const { data: msgData, isLoading: loadingMsgs } = useQuery({
    queryKey: ['chat-messages', activeId],
    queryFn: () => chatService.getMessages(activeId as string, { limit: 100 }),
    enabled: !!activeId,
    refetchInterval: activeId ? 8000 : false,
  });
  const messages: ChatMessage[] = msgData?.data || [];

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, activeId]);

  useEffect(() => {
    if (activeId) queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
  }, [msgData]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: dirData, isLoading: loadingDir } = useQuery({
    queryKey: ['chat-directory', dirSearch],
    queryFn: () => chatService.getDirectory(dirSearch || undefined),
    enabled: newOpen,
  });
  const directory: ChatDirectoryUser[] = dirData?.data || [];

  const send = useMutation({
    mutationFn: (payload: { id: string; text: string }) => chatService.sendMessage(payload.id, payload.text),
    onSuccess: () => {
      setText('');
      queryClient.invalidateQueries({ queryKey: ['chat-messages', activeId] });
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed to send', variant: 'destructive' }),
  });

  const start = useMutation({
    mutationFn: (u: ChatDirectoryUser) => chatService.startConversation({ userId: u._id }),
    onSuccess: (res) => {
      setNewOpen(false);
      setDirSearch('');
      queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      setActiveId(res?.data?._id || null);
    },
    onError: (e: any) => toast({ title: 'Error', description: e?.response?.data?.message || 'Failed', variant: 'destructive' }),
  });

  const handleSend = () => {
    if (!activeId || !text.trim()) return;
    send.mutate({ id: activeId, text: text.trim() });
  };

  return (
    <AppLayout>
      <div className="font-inter">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Messages</h1>
            <p className="text-sm text-muted-foreground">Chat with staff, teachers, parents and students in your school.</p>
          </div>
          <Button onClick={() => setNewOpen(true)}><Plus className="h-4 w-4 mr-1" /> New chat</Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-0 border rounded-lg overflow-hidden bg-card" style={{ height: 'calc(100vh - 200px)', minHeight: 420 }}>
          {/* Conversation list */}
          <div className={`border-r overflow-y-auto ${active ? 'hidden md:block' : 'block'}`}>
            {loadingConvs ? (
              <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-10 px-4 text-muted-foreground text-sm">
                <MessagesSquare className="h-8 w-8 mx-auto mb-2 opacity-40" />
                No conversations yet. Start a new chat.
              </div>
            ) : (
              conversations.map((c) => (
                <button
                  key={c._id}
                  onClick={() => setActiveId(c._id)}
                  className={`w-full text-left px-3 py-3 flex items-start gap-3 border-b hover:bg-muted/50 transition ${activeId === c._id ? 'bg-muted' : ''}`}
                >
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarFallback className="text-xs">{c.type === 'group' ? <Users className="h-4 w-4" /> : initials(c.title)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{c.title}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">{timeLabel(c.lastMessageAt)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground truncate">{c.lastMessage?.text || 'No messages yet'}</span>
                      {c.unread > 0 && <Badge className="h-5 min-w-5 px-1.5 justify-center bg-primary text-primary-foreground text-[10px]">{c.unread}</Badge>}
                    </div>
                    {c.otherRole && <span className="text-[10px] text-muted-foreground capitalize">{c.otherRole.replace('_', ' ')}</span>}
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Message pane */}
          <div className={`flex flex-col ${active ? 'flex' : 'hidden md:flex'}`}>
            {!active ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
                Select a conversation to start messaging.
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b flex items-center gap-3">
                  <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setActiveId(null)}><ArrowLeft className="h-4 w-4" /></Button>
                  <Avatar className="h-8 w-8"><AvatarFallback className="text-xs">{active.type === 'group' ? <Users className="h-4 w-4" /> : initials(active.title)}</AvatarFallback></Avatar>
                  <div>
                    <div className="font-medium text-sm">{active.title}</div>
                    {active.otherRole && <div className="text-[11px] text-muted-foreground capitalize">{active.otherRole.replace('_', ' ')}</div>}
                  </div>
                </div>

                <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-2 bg-muted/20">
                  {loadingMsgs ? (
                    <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-10 text-muted-foreground text-sm">No messages yet. Say hello!</div>
                  ) : (
                    messages.map((m) => {
                      const mine = String(m.senderId) === String(user?.id);
                      return (
                        <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-card border rounded-bl-sm'}`}>
                            {active.type === 'group' && !mine && <div className="text-[10px] font-semibold opacity-70 mb-0.5">{m.senderName}</div>}
                            <div className="whitespace-pre-wrap break-words">{m.text}</div>
                            <div className={`text-[10px] mt-1 ${mine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>{timeLabel(m.createdAt)}</div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-3 border-t flex items-center gap-2">
                  <Input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                    placeholder="Type a message…"
                    className="flex-1"
                  />
                  <Button onClick={handleSend} disabled={!text.trim() || send.isPending} size="icon">
                    {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* New chat dialog */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>New chat</DialogTitle></DialogHeader>
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search people…" value={dirSearch} onChange={(e) => setDirSearch(e.target.value)} />
          </div>
          <div className="max-h-80 overflow-y-auto -mx-2">
            {loadingDir ? (
              <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : directory.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">No people found.</div>
            ) : (
              directory.map((u) => (
                <button key={u._id} onClick={() => start.mutate(u)} disabled={start.isPending}
                  className="w-full text-left px-3 py-2 flex items-center gap-3 hover:bg-muted/60 rounded-md">
                  <Avatar className="h-8 w-8"><AvatarFallback className="text-xs">{initials(u.name)}</AvatarFallback></Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{u.name}</div>
                    <div className="text-[11px] text-muted-foreground capitalize">{u.role.replace('_', ' ')}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
