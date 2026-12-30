import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';

export interface Account {
  _id: string;
  accountName: string;
  accountType: 'cash' | 'bank';
  accountNumber?: string;
  bankName?: string;
  branchName?: string;
  ifscCode?: string;
  openingBalance: number;
  currentBalance: number;
  description?: string;
  isActive: boolean;
  branchId?: string;
}

export interface AccountTransaction {
  _id: string;
  transactionDate: string;
  transactionType: 'credit' | 'debit';
  amount: number;
  referenceNo?: string;
  description: string;
}

export const useAccounts = () =>
  useQuery({
    queryKey: ['accounts'],
    // An empty isActive asks for closed accounts as well
    queryFn: async () => (await apiClient.get<Account[]>('/accounts', { isActive: '' })).data.data || [],
  });

export const useAccountHistory = (id: string | undefined, page: number) =>
  useQuery({
    queryKey: ['accounts', id, 'transactions', page],
    queryFn: async () => {
      const { data } = await apiClient.get<{ transactions: AccountTransaction[] }>(`/accounts/${id}/transactions`, { page, limit: 10 });
      return { transactions: data.data?.transactions || [], pages: data.pagination?.pages || 1 };
    },
    enabled: !!id,
  });

const useAccountMutation = <T,>(mutationFn: (input: T) => Promise<unknown>, done: string) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      toast({ title: 'Success', description: done });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const useSaveAccount = () =>
  useAccountMutation(
    ({ id, ...data }: Partial<Account> & { id?: string }) =>
      id ? apiClient.put(`/accounts/${id}`, data) : apiClient.post('/accounts', data),
    'Account saved'
  );

export const useDeleteAccount = () => useAccountMutation((id: string) => apiClient.delete(`/accounts/${id}`), 'Account deleted');
