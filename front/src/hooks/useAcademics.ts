import { useQuery } from '@tanstack/react-query';
import { subjectApi } from '@/services/subjectService';
import { classesApi } from '@/services/classes';

const STALE_MS = 5 * 60 * 1000;

function branchScope() {
  return typeof localStorage !== 'undefined' ? localStorage.getItem('selected_branch_id') : null;
}

/** Cached subject list for the org/branch (used by the makers to default subject rows). */
export function useSubjects() {
  const branchId = branchScope();
  return useQuery({
    queryKey: ['subjects', 'maker-list', branchId],
    queryFn: async () => {
      const res = await subjectApi.getAll({ status: 'active', limit: 200 });
      return res.data ?? [];
    },
    staleTime: STALE_MS,
  });
}

/** Cached class list for the org/branch (used by the makers' class dropdowns). */
export function useAcademicClasses() {
  const branchId = branchScope();
  return useQuery({
    queryKey: ['classes', 'maker-list', branchId],
    queryFn: async () => {
      const res = await classesApi.getClasses({ status: 'active', limit: 200 });
      return res.data ?? [];
    },
    staleTime: STALE_MS,
  });
}
