import api from '@/lib/api';

export interface PlatformUpdate {
  _id: string;
  title: string;
  body: string;
  version?: string;
  tag: 'feature' | 'improvement' | 'fix' | 'announcement';
  isPublished: boolean;
  publishedAt?: string;
  isRead?: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface CreatePlatformUpdateData {
  title: string;
  body: string;
  version?: string;
  tag: string;
  isPublished?: boolean;
}

export interface PlatformUpdateQueryParams {
  page?: number;
  limit?: number;
  tag?: string;
}

const platformUpdateService = {
  getAll: (params?: PlatformUpdateQueryParams) =>
    api.get('/platform-updates', { params }).then((r) => r.data),

  create: (data: CreatePlatformUpdateData) =>
    api.post('/platform-updates', data).then((r) => r.data),

  update: (id: string, data: CreatePlatformUpdateData) =>
    api.put(`/platform-updates/${id}`, data).then((r) => r.data),

  delete: (id: string) =>
    api.delete(`/platform-updates/${id}`).then((r) => r.data),

  markRead: (id: string) =>
    api.put(`/platform-updates/${id}/read`).then((r) => r.data),

  markAllRead: () =>
    api.put('/platform-updates/read-all').then((r) => r.data),

  getUnreadCount: () =>
    api.get('/platform-updates/unread-count').then((r) => r.data),
};

export default platformUpdateService;
