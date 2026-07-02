import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import type { MakerThemeParams } from '@/lib/makerTheme';

export type MakerKind =
  | 'certificate'
  | 'idcard'
  | 'letter'
  | 'notice'
  | 'poster'
  | 'progress'
  | 'photoframe';

export interface MakerThemeDoc {
  _id: string;
  maker: MakerKind;
  name: string;
  baseTemplate: string;
  params: MakerThemeParams;
}

/** Org-wide saved custom themes for one maker. */
export function useMakerThemes(maker: MakerKind) {
  return useQuery({
    queryKey: ['maker-themes', maker],
    queryFn: async () => {
      const res = await apiClient.get<MakerThemeDoc[]>('/maker-themes', { maker });
      return (res.data?.data ?? []) as MakerThemeDoc[];
    },
    staleTime: 60 * 1000,
  });
}

export function useSaveMakerTheme(maker: MakerKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; baseTemplate: string; params: MakerThemeParams }) => {
      const payload = { maker, name: input.name, baseTemplate: input.baseTemplate, params: input.params };
      const res = input.id
        ? await apiClient.put<MakerThemeDoc>(`/maker-themes/${input.id}`, payload)
        : await apiClient.post<MakerThemeDoc>('/maker-themes', payload);
      return res.data?.data as MakerThemeDoc;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maker-themes', maker] }),
  });
}

export function useDeleteMakerTheme(maker: MakerKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/maker-themes/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maker-themes', maker] }),
  });
}
