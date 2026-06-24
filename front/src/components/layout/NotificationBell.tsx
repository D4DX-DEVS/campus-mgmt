import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Sparkles, Megaphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import announcementService, { Announcement } from '@/services/announcementService';
import platformUpdateService, { PlatformUpdate } from '@/services/platformUpdateService';
import { useAuth } from '@/contexts/AuthContext';

export const NotificationBell = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = ['platform_admin', 'org_admin', 'branch_admin'].includes(user?.role || '');
  const canCompose = isAdmin || user?.role === 'teacher';
  const [open, setOpen] = useState(false);

  const { data: countData } = useQuery({
    queryKey: ['announcement-unread'],
    queryFn: () => announcementService.getUnreadCount(),
    refetchInterval: 30000,
  });
  const unreadCount: number = countData?.data?.count || 0;

  const { data: updateCountData } = useQuery({
    queryKey: ['platform-updates-unread'],
    queryFn: () => platformUpdateService.getUnreadCount(),
    refetchInterval: 30000,
    enabled: isAdmin,
  });
  const updateUnread: number = isAdmin ? (updateCountData?.data?.count || 0) : 0;
  const totalUnread = unreadCount + updateUnread;

  const { data: recentData } = useQuery({
    queryKey: ['announcements', 'recent-unread'],
    queryFn: () => announcementService.getAll({ limit: 5 }),
    enabled: open,
  });
  const recent: Announcement[] = recentData?.data || [];

  const { data: recentUpdatesData } = useQuery({
    queryKey: ['platform-updates', 'recent'],
    queryFn: () => platformUpdateService.getAll({ limit: 3 }),
    enabled: open && isAdmin,
  });
  const recentUpdates: PlatformUpdate[] = isAdmin ? (recentUpdatesData?.data || []) : [];

  const markReadMutation = useMutation({
    mutationFn: (id: string) => announcementService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['announcement-unread'] });
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
  });

  const markUpdateReadMutation = useMutation({
    mutationFn: (id: string) => platformUpdateService.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-updates-unread'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await announcementService.markAllRead();
      if (isAdmin) await platformUpdateService.markAllRead();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['announcement-unread'] });
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates-unread'] });
      queryClient.invalidateQueries({ queryKey: ['platform-updates'] });
      setOpen(false);
    },
  });

  const priorityDot: Record<string, string> = {
    urgent: 'bg-red-500',
    high: 'bg-orange-400',
    normal: 'bg-blue-400',
    low: 'bg-gray-300',
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="w-5 h-5" />
          {totalUnread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
              {totalUnread > 9 ? '9+' : totalUnread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-4 py-2.5 border-b">
          <span className="text-sm font-semibold">Notifications</span>
          <div className="flex items-center gap-3">
            {totalUnread > 0 && (
              <button
                className="text-xs text-primary hover:underline"
                onClick={() => markAllReadMutation.mutate()}
              >
                Mark all read
              </button>
            )}
            {canCompose && (
              <button
                className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                onClick={() => { setOpen(false); navigate('/announcements?compose=1'); }}
                title="Send a notification"
              >
                <Megaphone className="w-3.5 h-3.5" />
                Notify
              </button>
            )}
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {isAdmin && recentUpdates.length > 0 && (
            <>
              <div className="px-4 pt-2.5 pb-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Product updates</span>
              </div>
              {recentUpdates.map((u) => (
                <button
                  key={u._id}
                  className={`w-full text-left px-4 py-2.5 hover:bg-muted/50 transition-colors border-b last:border-0 ${
                    !u.isRead ? 'bg-primary/5' : ''
                  }`}
                  onClick={() => {
                    if (!u.isRead) markUpdateReadMutation.mutate(u._id);
                    setOpen(false);
                    navigate('/whats-new');
                  }}
                >
                  <div className="flex items-start gap-2">
                    <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${!u.isRead ? 'bg-primary' : 'bg-transparent'}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm truncate ${!u.isRead ? 'font-semibold' : ''}`}>{u.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.body}</p>
                    </div>
                    {!u.isRead && <span className="text-[10px] font-semibold text-primary ml-1 flex-shrink-0">NEW</span>}
                  </div>
                </button>
              ))}
              <div className="px-4 pt-2.5 pb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Announcements</span>
              </div>
            </>
          )}
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">No announcements</p>
          ) : (
            recent.map((a) => (
              <button
                key={a._id}
                className={`w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors border-b last:border-0 ${
                  !a.isRead ? 'bg-blue-50/40' : ''
                }`}
                onClick={() => {
                  if (!a.isRead) markReadMutation.mutate(a._id);
                  setOpen(false);
                  navigate('/announcements');
                }}
              >
                <div className="flex items-start gap-2">
                  <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${!a.isRead ? priorityDot[a.priority] : 'bg-transparent'}`} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm truncate ${!a.isRead ? 'font-semibold' : ''}`}>{a.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{a.message}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {new Date(a.createdAt).toLocaleDateString()} · {a.createdByName}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-[10px] ml-1 flex-shrink-0">{a.type}</Badge>
                </div>
              </button>
            ))
          )}
        </div>
        <div className="border-t px-4 py-2">
          <button
            className="text-xs text-primary hover:underline w-full text-center"
            onClick={() => { setOpen(false); navigate('/announcements'); }}
          >
            View all announcements
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
