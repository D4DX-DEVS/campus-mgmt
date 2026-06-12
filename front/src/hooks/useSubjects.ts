import { useQuery } from '@tanstack/react-query';
import { subjectApi } from '@/services/subjectService';

export const useSubjects = (params?: { classId?: string; status?: string; limit?: number }) => {
  return useQuery({
    queryKey: ['subjects', params],
    queryFn: () => subjectApi.getAll({ status: 'active', limit: 100, ...params }),
    enabled: params?.classId !== undefined ? !!params.classId : true,
  });
};
