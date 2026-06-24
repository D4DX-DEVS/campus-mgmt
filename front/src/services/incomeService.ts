import { apiClient } from '@/lib/api';

export interface IncomeQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  paymentMethod?: 'cash' | 'bank' | 'cheque' | 'online';
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface CreateIncomeData {
  date: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: 'cash' | 'bank' | 'cheque' | 'online';
  receivedFrom: string;
  contactInfo?: string;
  remarks?: string;
}

export const incomeService = {
  getIncomes: async (params?: IncomeQueryParams) => {
    const response = await apiClient.get('/income', params);
    return response.data;
  },

  getIncome: async (id: string) => {
    const response = await apiClient.get(`/income/${id}`);
    return response.data;
  },

  createIncome: async (data: CreateIncomeData) => {
    const response = await apiClient.post('/income', data);
    return response.data;
  },

  updateIncome: async (id: string, data: Partial<CreateIncomeData>) => {
    const response = await apiClient.put(`/income/${id}`, data);
    return response.data;
  },

  deleteIncome: async (id: string) => {
    const response = await apiClient.delete(`/income/${id}`);
    return response.data;
  },

  getReceiptData: async (id: string) => {
    const response = await apiClient.get(`/income/${id}/receipt-data`);
    return response.data;
  },

  getIncomeStats: async () => {
    const response = await apiClient.get('/income/stats/overview');
    return response.data;
  },
};
