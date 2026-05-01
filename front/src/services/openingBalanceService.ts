import { apiClient } from '@/lib/api';

export interface OpeningBalanceData {
  year: number;
  amount: number;
  notes?: string;
  _id?: string;
}

export interface AnnualSummaryData {
  year: number;
  fiscalYear: string;
  openingBalance: number;
  totalFeeIncome: number;
  totalOtherIncome: number;
  totalIncome: number;
  totalExpenses: number;
  closingBalance: number;
  openingBalanceEntry: OpeningBalanceData | null;
}

export const openingBalanceService = {
  getOpeningBalance: async (year: number) => {
    const response = await apiClient.get('/opening-balance', { year });
    return response.data;
  },

  saveOpeningBalance: async (data: { year: number; amount: number; notes?: string }) => {
    const response = await apiClient.post('/opening-balance', data);
    return response.data;
  },

  getAnnualSummary: async (year: number) => {
    const response = await apiClient.get('/opening-balance/annual-summary', { year });
    return response.data;
  },
};
