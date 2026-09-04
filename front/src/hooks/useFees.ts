import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { feeService, FeeQueryParams, CreateBulkFeePaymentData, CreateFeePaymentData, PaidStudentIdsParams, UpdateFeePaymentData, CancelFeePaymentData, OutstandingQueryParams } from '@/services/feeService';
import { invoiceService, CreateInvoiceData, InvoiceListParams } from '@/services/invoiceService';
import { useToast } from '@/hooks/use-toast';

// Query keys
export const feeKeys = {
  all: ['fees'] as const,
  lists: () => [...feeKeys.all, 'list'] as const,
  list: (params: FeeQueryParams) => [...feeKeys.lists(), params] as const,
  paidStudents: (params: PaidStudentIdsParams) => [...feeKeys.all, 'paid-students', params] as const,
  paidFeeStructures: (params: { studentId: string; academicYear?: string; feeMonth?: string }) => [...feeKeys.all, 'paid-fee-structures', params] as const,
  stats: () => [...feeKeys.all, 'stats'] as const,
  previousYearDues: (params: { classId?: string; branchId?: string; page?: number; limit?: number; search?: string }) => [...feeKeys.all, 'previous-year-dues', params] as const,
  monthlyDues: (params: { feeMonth: string; classId?: string; branchId?: string; academicYear?: string; section?: string; view?: 'pending' | 'paid'; page?: number; limit?: number; search?: string }) => [...feeKeys.all, 'monthly-dues', params] as const,
  outstanding: (params: OutstandingQueryParams) => [...feeKeys.all, 'outstanding', params] as const,
  invoices: (params: InvoiceListParams) => [...feeKeys.all, 'invoices', params] as const,
  invoice: (id: string) => [...feeKeys.all, 'invoice', id] as const,
};

// Get fee payments with pagination and filters
export const useFeePayments = (params?: FeeQueryParams) => {
  return useQuery({
    queryKey: feeKeys.list(params || {}),
    queryFn: () => feeService.getFeePayments(params),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// Get fee statistics
export const useFeeStats = () => {
  return useQuery({
    queryKey: feeKeys.stats(),
    queryFn: () => feeService.getFeeStats(),
    staleTime: 10 * 60 * 1000, // 10 minutes
  });
};

export const usePaidStudentIds = (params?: PaidStudentIdsParams) => {
  return useQuery({
    queryKey: feeKeys.paidStudents(params || {}),
    queryFn: () => feeService.getPaidStudentIds(params),
    staleTime: 60 * 1000,
  });
};

export const usePaidFeeStructureIds = (params: { studentId: string; academicYear?: string; feeMonth?: string } | null) => {
  return useQuery({
    queryKey: feeKeys.paidFeeStructures(params || { studentId: '' }),
    queryFn: () => feeService.getPaidFeeStructureIds(params!),
    enabled: !!params?.studentId,
    staleTime: 30 * 1000,
  });
};

// Create fee payment mutation
export const useCreateFeePayment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CreateFeePaymentData) => feeService.createFeePayment(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Fee payment recorded successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while recording the fee payment. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

// Create bulk fee payment mutation
export const useCreateBulkFeePayment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CreateBulkFeePaymentData) => feeService.createBulkFeePayments(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Fee payments recorded successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while recording fee payments. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const useUpdateFeePayment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ paymentId, data }: { paymentId: string; data: UpdateFeePaymentData }) => feeService.updateFeePayment(paymentId, data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Fee payment updated successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while updating the fee payment. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const useCancelFeePayment = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ paymentId, data }: { paymentId: string; data: CancelFeePaymentData }) => feeService.cancelFeePayment(paymentId, data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Success',
        description: response.message || 'Fee payment cancelled successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while cancelling the fee payment. Please try again.',
        variant: 'destructive',
      });
    },
  });
};

export const usePreviousYearDueStudents = (params?: { classId?: string; branchId?: string; page?: number; limit?: number; search?: string }) => {
  return useQuery({
    queryKey: feeKeys.previousYearDues(params || {}),
    queryFn: () => feeService.getPreviousYearDueStudents(params),
    staleTime: 5 * 60 * 1000,
  });
};

export const useMonthlyDueStudents = (params: { feeMonth: string; classId?: string; branchId?: string; academicYear?: string; section?: string; view?: 'pending' | 'paid'; page?: number; limit?: number; search?: string }) => {
  return useQuery({
    queryKey: feeKeys.monthlyDues(params),
    queryFn: () => feeService.getMonthlyDueStudents(params),
    enabled: !!params.feeMonth,
    staleTime: 5 * 60 * 1000,
  });
};

export const useOutstandingFees = (params: OutstandingQueryParams) => {
  return useQuery({
    queryKey: feeKeys.outstanding(params),
    queryFn: () => feeService.getOutstanding(params),
    enabled: !!params.feeMonth && !!params.academicYear,
    staleTime: 60 * 1000,
    retry: 1,
  });
};

export const useInvoices = (params?: InvoiceListParams) => {
  return useQuery({
    queryKey: feeKeys.invoices(params || {}),
    queryFn: () => invoiceService.getInvoices(params),
    staleTime: 60 * 1000,
  });
};

export const useCreateInvoice = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CreateInvoiceData) => invoiceService.createInvoice(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Invoice generated',
        description: response.message || `Invoice ${(response.data as any)?.invoiceNo} created`,
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while generating the invoice.',
        variant: 'destructive',
      });
    },
  });
};

export const useCancelInvoice = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => invoiceService.cancelInvoice(id, reason),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: feeKeys.all });
      toast({
        title: 'Invoice cancelled',
        description: response.message || 'Invoice cancelled successfully',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.response?.data?.message || 'Something went wrong while cancelling the invoice.',
        variant: 'destructive',
      });
    },
  });
};