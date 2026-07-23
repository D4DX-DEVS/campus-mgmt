import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import type { MakerKind } from './useMakerThemes';

export type MakerProjectStatus = 'draft' | 'saved';

/** List-row shape (no heavy `state` blob). */
export interface MakerProjectSummary {
  _id: string;
  maker: MakerKind;
  name: string;
  status: MakerProjectStatus;
  thumbnail?: string;
  createdAt: string;
  updatedAt: string;
}

/** Full project incl. serialized editor state, for re-opening. */
export interface MakerProjectDoc extends MakerProjectSummary {
  state: Record<string, unknown>;
}

export interface SaveProjectInput {
  id?: string;
  name: string;
  status: MakerProjectStatus;
  state: Record<string, unknown>;
  thumbnail?: string;
}

/** Recent saved projects + drafts for one maker (org-wide). */
export function useMakerProjects(maker: MakerKind) {
  return useQuery({
    queryKey: ['maker-projects', maker],
    queryFn: async () => {
      const res = await apiClient.get<MakerProjectSummary[]>('/maker-projects', { maker });
      return (res.data?.data ?? []) as MakerProjectSummary[];
    },
    staleTime: 30 * 1000,
  });
}

/** Fetch one project's full state (on demand, when re-opening). */
export async function fetchMakerProject(id: string): Promise<MakerProjectDoc> {
  const res = await apiClient.get<MakerProjectDoc>(`/maker-projects/${id}`);
  return res.data?.data as MakerProjectDoc;
}

export function useSaveMakerProject(maker: MakerKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveProjectInput) => {
      const payload = {
        maker,
        name: input.name,
        status: input.status,
        state: input.state,
        thumbnail: input.thumbnail,
      };
      const res = input.id
        ? await apiClient.put<MakerProjectDoc>(`/maker-projects/${input.id}`, payload)
        : await apiClient.post<MakerProjectDoc>('/maker-projects', payload);
      return res.data?.data as MakerProjectDoc;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maker-projects', maker] }),
  });
}

export function useDeleteMakerProject(maker: MakerKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/maker-projects/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maker-projects', maker] }),
  });
}
