import { useQuery } from '@tanstack/react-query';
import { listStudentsAction, listStaffAction, type StudentDTO, type StaffDTO } from '@/lib/actions';

const STALE_MS = 5 * 60 * 1000;

/**
 * Cached student list for the maker pickers. Replaces the fetch-everything-
 * on-every-mount pattern in StudentPicker (navigating between makers reused
 * to refetch the full list each time).
 */
export function useStudents(klass?: string) {
  const branchId = typeof localStorage !== 'undefined' ? localStorage.getItem('selected_branch_id') : null;
  return useQuery<StudentDTO[]>({
    queryKey: ['maker-students', branchId, klass ?? ''],
    queryFn: () => listStudentsAction(klass),
    staleTime: STALE_MS,
  });
}

/** Cached signatory list for the maker pickers. */
export function useSignatories() {
  return useQuery<StaffDTO[]>({
    queryKey: ['signatories'],
    queryFn: () => listStaffAction(),
    staleTime: STALE_MS,
  });
}
