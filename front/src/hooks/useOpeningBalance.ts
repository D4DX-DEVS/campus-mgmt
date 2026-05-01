import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { openingBalanceService } from '@/services/openingBalanceService';
import { useToast } from '@/hooks/use-toast';

export const useOpeningBalance = (year: number) => {
  return useQuery({
    queryKey: ['opening-balance', year],
    queryFn: () => openingBalanceService.getOpeningBalance(year),
    staleTime: 5 * 60 * 1000,
    enabled: !!year,
  });
};

export const useAnnualSummary = (year: number) => {
  return useQuery({
    queryKey: ['annual-summary', year],
    queryFn: () => openingBalanceService.getAnnualSummary(year),
    staleTime: 5 * 60 * 1000,
    enabled: !!year,
  });
};

export const useSaveOpeningBalance = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: { year: number; amount: number; notes?: string }) =>
      openingBalanceService.saveOpeningBalance(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['opening-balance', variables.year] });
      queryClient.invalidateQueries({ queryKey: ['annual-summary', variables.year] });
      toast({ title: 'Success', description: 'Opening balance saved successfully' });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Failed to save opening balance',
        variant: 'destructive',
      });
    },
  });
};
