import { useNavigate, useLocation } from 'react-router-dom';
import { MessagesSquare } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { chatService } from '@/services/chatService';
import { useFeatureAccess } from '@/contexts/FeatureContext';

/**
 * Sidebar "Messages" link with a live unread badge. Available to every
 * authenticated role (staff, teachers, parents, students) when the
 * organization has the internal chat feature enabled.
 */
export const ChatNavButton = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isModuleEnabled } = useFeatureAccess();
  const isActive = location.pathname === '/messages';

  const chatEnabled = isModuleEnabled('chat');

  const { data } = useQuery({
    queryKey: ['chat-unread'],
    queryFn: () => chatService.getUnreadCount(),
    refetchInterval: 20000,
    enabled: chatEnabled,
  });
  const unread: number = data?.data?.count || 0;

  if (!chatEnabled) return null;

  return (
    <button
      onClick={() => navigate('/messages')}
      className={`w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors text-left ${
        isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
      }`}
    >
      <MessagesSquare className="w-[18px] h-[18px] flex-shrink-0" />
      <span className="flex-1 text-left">Messages</span>
      {unread > 0 && (
        <Badge className="h-5 min-w-5 px-1.5 justify-center bg-primary text-primary-foreground text-[10px]">
          {unread > 99 ? '99+' : unread}
        </Badge>
      )}
    </button>
  );
};
