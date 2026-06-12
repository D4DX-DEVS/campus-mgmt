import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { incomeService, IncomeQueryParams, CreateIncomeData } from '@/services/incomeService';
import { useToast } from '@/hooks/use-toast';

export const incomeKeys = {
  all: ['incomes'] as const,
  lists: () => [...incomeKeys.all, 'list'] as const,
  list: (params: IncomeQueryParams) => [...incomeKeys.lists(), params] as const,
  stats: () => [...incomeKeys.all, 'stats'] as const,
};

export const useIncomes = (params?: IncomeQueryParams) => {
  return useQuery({
    queryKey: incomeKeys.list(params || {}),
    queryFn: () => incomeService.getIncomes(params),
    staleTime: 5 * 60 * 1000,
  });
};

export const useIncomeStats = () => {
  return useQuery({
    queryKey: incomeKeys.stats(),
    queryFn: () => incomeService.getIncomeStats(),
    staleTime: 10 * 60 * 1000,
  });
};

export const useCreateIncome = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CreateIncomeData) => incomeService.createIncome(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: incomeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Income recorded successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while recording the income. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateIncome = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateIncomeData> }) => incomeService.updateIncome(id, data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: incomeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Income updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while updating the income. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const useDeleteIncome = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (id: string) => incomeService.deleteIncome(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: incomeKeys.all });
      toast({
        title: 'Success',
        description: 'Income entry deleted successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while deleting the income entry. Please try again.',
        variant: 'destructive',
      });
    },
  });
};
