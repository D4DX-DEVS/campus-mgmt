import api from '@/lib/api';

export interface ChatDirectoryUser {
  _id: string;
  name: string;
  role: string;
  email?: string;
}

export interface ChatConversation {
  _id: string;
  type: 'direct' | 'group';
  title: string;
  participants?: { userId: string; name: string; role: string }[];
  otherRole?: string;
  lastMessage?: { text: string; senderId?: string; senderName?: string; at?: string };
  lastMessageAt?: string;
  unread: number;
}

export interface ChatMessage {
  _id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole?: string;
  text: string;
  readBy?: string[];
  createdAt: string;
}

export const chatService = {
  getDirectory: (search?: string) => api.get('/chat/directory', { params: { search } }).then((r) => r.data),
  getConversations: () => api.get('/chat/conversations').then((r) => r.data),
  getUnreadCount: () => api.get('/chat/unread-count').then((r) => r.data),
  startConversation: (data: { userId?: string; participantIds?: string[]; title?: string; isGroup?: boolean }) =>
    api.post('/chat/conversations', data).then((r) => r.data),
  getMessages: (id: string, params?: { before?: string; limit?: number }) =>
    api.get(`/chat/conversations/${id}/messages`, { params }).then((r) => r.data),
  sendMessage: (id: string, text: string) =>
    api.post(`/chat/conversations/${id}/messages`, { text }).then((r) => r.data),
  markRead: (id: string) => api.post(`/chat/conversations/${id}/read`, {}).then((r) => r.data),
};

export default chatService;
