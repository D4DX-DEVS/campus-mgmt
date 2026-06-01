import { useQuery } from '@tanstack/react-query';
import { academicYearApi } from '@/services/academicYearService';

export const useAcademicYears = (params?: { branchId?: string; status?: string; limit?: number }) => {
  return useQuery({
    queryKey: ['academic-years', params],
    queryFn: () => academicYearApi.getAll({ ...params, limit: params?.limit ?? 100 }),
    enabled: params?.branchId !== undefined ? !!params.branchId : true,
  });
};
