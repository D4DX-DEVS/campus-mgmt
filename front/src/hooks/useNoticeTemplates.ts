import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';

export interface NoticeTemplateDoc {
  _id: string;
  name: string;
  title: string;
  body: string;
  category?: string;
}

/** Org-wide saved notice content templates (Notice Board maker). */
export function useNoticeTemplates() {
  return useQuery({
    queryKey: ['notice-templates'],
    queryFn: async () => {
      const res = await apiClient.get<NoticeTemplateDoc[]>('/notice-templates');
      return (res.data?.data ?? []) as NoticeTemplateDoc[];
    },
    staleTime: 60 * 1000,
  });
}

export function useSaveNoticeTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; title: string; body: string; category?: string }) => {
      const payload = { name: input.name, title: input.title, body: input.body, category: input.category ?? '' };
      const res = input.id
        ? await apiClient.put<NoticeTemplateDoc>(`/notice-templates/${input.id}`, payload)
        : await apiClient.post<NoticeTemplateDoc>('/notice-templates', payload);
      return res.data?.data as NoticeTemplateDoc;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notice-templates'] }),
  });
}

export function useDeleteNoticeTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/notice-templates/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notice-templates'] }),
  });
}
