import { apiClient } from '@/lib/api';
import { InvoicePdfData } from '@/types/receipt';

export type InvoiceStatus = 'issued' | 'paid' | 'cancelled';

export interface InvoiceLineItem {
  feeStructureId: string;
  title: string;
  feeType: string;
  amount: number;
  transportDistanceGroup?: string;
}

export interface Invoice {
  _id: string;
  invoiceNo: string;
  organizationId: string;
  branchId: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  classId?: string;
  className: string;
  divisionName?: string;
  academicYear: string;
  feeMonth: string;
  invoiceDate: string;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountAmount?: number;
  discountNote?: string;
  totalAmount: number;
  status: InvoiceStatus;
  notes?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  amountPaid?: number;
  balanceDue?: number;
  derivedOverdue?: boolean;
}

export interface InvoiceListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  academicYear?: string;
  feeMonth?: string;
  classId?: string;
  studentId?: string;
  branchId?: string;
}

export interface CreateInvoiceData {
  studentId: string;
  academicYear: string;
  feeMonth: string;
  feeStructureIds?: string[];
  dueDate?: string;
  discountAmount?: number;
  discountNote?: string;
  notes?: string;
}

export const invoiceService = {
  getInvoices: async (params?: InvoiceListParams) => {
    const response = await apiClient.get<Invoice[]>('/invoices', params);
    return response.data;
  },

  getInvoice: async (id: string) => {
    const response = await apiClient.get<Invoice>(`/invoices/${id}`);
    return response.data;
  },

  getPdfData: async (id: string) => {
    const response = await apiClient.get<InvoicePdfData>(`/invoices/${id}/pdf-data`);
    return response.data;
  },

  createInvoice: async (data: CreateInvoiceData) => {
    const response = await apiClient.post<Invoice>('/invoices', data);
    return response.data;
  },

  cancelInvoice: async (id: string, reason: string) => {
    const response = await apiClient.post<Invoice>(`/invoices/${id}/cancel`, { reason });
    return response.data;
  },
};
