import { apiClient } from '@/lib/api';
import { FeePayment } from '@/types';

export interface FeeQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  feeType?: string;
  paymentMethod?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  branchId?: string;
  academicYear?: string;
  feeMonth?: string;
}

export interface PaidStudentIdsParams {
  academicYear?: string;
  feeMonth?: string;
  classId?: string;
  branchId?: string;
}

export interface FeeStats {
  totalCollection: { total: number; count: number };
  monthlyCollection: { total: number; count: number };
  dailyCollection: { total: number; count: number };
  feeTypeStats: Array<{ _id: string; total: number; count: number }>;
  paymentMethodStats: Array<{ _id: string; total: number; count: number }>;
}

export interface FeeItemData {
  feeStructureId: string;
  title: string;
  feeType: string;
  amount: number;
  transportDistanceGroup?: string;
}

export interface CreateFeePaymentData {
  studentId: string;
  feeItems: FeeItemData[];
  paymentMethod: 'cash' | 'bank' | 'online';
  paymentDate?: string;
  remarks?: string;
  academicYear?: string;
  feeMonth?: string;
  feeMonths?: string[];
  discountAmount?: number;
  discountNote?: string;
}

export interface CreateBulkFeePaymentData {
  payments: Array<{
    studentId: string;
    feeItems: FeeItemData[];
    remarks?: string;
    discountAmount?: number;
    discountNote?: string;
  }>;
  paymentMethod: 'cash' | 'bank' | 'online';
  paymentDate?: string;
  remarks?: string;
  academicYear?: string;
  feeMonth?: string;
}

export interface BulkFeePaymentResult {
  payments: FeePayment[];
  count: number;
  totalAmount: number;
}

export interface UpdateFeePaymentData {
  studentId?: string;
  paymentMethod: 'cash' | 'bank' | 'online';
  paymentDate: string;
  remarks?: string;
  academicYear?: string;
  feeMonth?: string;
  discountAmount?: number;
  discountNote?: string;
  feeItems?: FeeItemData[];
  reason: string;
}

export interface CancelFeePaymentData {
  reason: string;
}

export interface PreviousYearDueStudent {
  studentId: string;
  studentName: string;
  admissionNo: string;
  class: string;
  section: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  academicYear: string;
  unpaidFees: Array<{
    feeStructureId: string;
    title: string;
    feeType: string;
    amount: number;
    discountedAmount: number;
    /** Months still unpaid; absent for yearly and one-time fees */
    unpaidMonths?: string[];
  }>;
  totalDueAmount: number;
}

export interface DuesPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface PreviousYearDueStudentsResponse {
  students: PreviousYearDueStudent[];
  previousAcademicYear: string | null;
  currentAcademicYear: string | null;
  totalStudents: number;
  totalDueAmount: number;
  pagination: DuesPagination;
}

export interface MonthlyDuePendingStudent {
  studentId: string;
  studentName: string;
  admissionNo: string;
  class: string;
  section: string;
  guardianName?: string;
  guardianPhone?: string;
  unpaidFees: Array<{
    feeStructureId: string;
    title: string;
    feeType: string;
    amount: number;
    discountedAmount: number;
  }>;
  totalDueAmount: number;
}

export interface MonthlyDuePaidStudent {
  studentId: string;
  studentName: string;
  admissionNo: string;
  class: string;
  section: string;
  guardianName?: string;
  guardianPhone?: string;
  paidFees: Array<{
    feeStructureId: string;
    title: string;
    feeType: string;
    amount: number;
  }>;
  totalPaid: number;
}

export interface MonthlyDueStudentsResponse {
  month: string;
  academicYear: string | null;
  status?: 'ok' | 'not_started' | 'not_applicable' | 'no_academic_year';
  message?: string;
  pending: MonthlyDuePendingStudent[];
  paid: MonthlyDuePaidStudent[];
  summary: {
    totalStudents: number;
    pendingCount: number;
    paidCount: number;
    totalDueAmount: number;
    totalPaidAmount: number;
  };
  pagination: DuesPagination;
}

export const feeService = {
  // Get all fee payments
  getFeePayments: async (params?: FeeQueryParams) => {
    const response = await apiClient.get<FeePayment[]>('/fees', params);
    return response.data;
  },

  // Create fee payment
  createFeePayment: async (paymentData: CreateFeePaymentData) => {
    const response = await apiClient.post<FeePayment>('/fees', paymentData);
    return response.data;
  },

  createBulkFeePayments: async (paymentData: CreateBulkFeePaymentData) => {
    const response = await apiClient.post<BulkFeePaymentResult>('/fees/bulk', paymentData);
    return response.data;
  },

  updateFeePayment: async (paymentId: string, paymentData: UpdateFeePaymentData) => {
    const response = await apiClient.patch<FeePayment>(`/fees/${paymentId}`, paymentData);
    return response.data;
  },

  cancelFeePayment: async (paymentId: string, data: CancelFeePaymentData) => {
    const response = await apiClient.patch<FeePayment>(`/fees/${paymentId}/cancel`, data);
    return response.data;
  },

  getPaidStudentIds: async (params?: PaidStudentIdsParams) => {
    const response = await apiClient.get<string[]>('/fees/paid-student-ids', params);
    return response.data;
  },

  getPaidFeeStructureIds: async (params: { studentId: string; academicYear?: string; feeMonth?: string }) => {
    const response = await apiClient.get<string[]>('/fees/paid-fee-structures', params);
    return response.data;
  },

  // Get fee statistics
  getFeeStats: async () => {
    const response = await apiClient.get<FeeStats>('/fees/stats/overview');
    return response.data;
  },

  getPreviousYearDueStudents: async (params?: { classId?: string; branchId?: string; page?: number; limit?: number; search?: string }) => {
    const response = await apiClient.get<PreviousYearDueStudentsResponse>('/fees/previous-year-due-students', params);
    return response.data;
  },

  getMonthlyDueStudents: async (params: { feeMonth: string; classId?: string; branchId?: string; academicYear?: string; section?: string; view?: 'pending' | 'paid'; page?: number; limit?: number; search?: string }) => {
    const response = await apiClient.get<MonthlyDueStudentsResponse>('/fees/monthly-due-students', params);
    return response.data;
  }
};