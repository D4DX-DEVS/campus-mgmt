import { apiClient } from '@/lib/api';
import api from '@/lib/api';
import { ReceiptConfig, CreateReceiptConfigData, UpdateReceiptConfigData, ReceiptData } from '@/types/receipt';

export interface ReceiptConfigResponse {
  success: boolean;
  data: ReceiptConfig[];
}

export interface SingleReceiptConfigResponse {
  success: boolean;
  data: ReceiptConfig;
}

export const receiptService = {
  // Get all receipt configurations
  getReceiptConfigs: async (): Promise<ReceiptConfigResponse> => {
    const response = await apiClient.get<ReceiptConfig[]>('/receipt-configs');
    return response.data as ReceiptConfigResponse;
  },

  // Get receipt config by branch
  getReceiptConfigByBranch: async (branchId: string): Promise<SingleReceiptConfigResponse> => {
    const response = await apiClient.get<ReceiptConfig>(`/receipt-configs/branch/${branchId}`);
    return response.data as SingleReceiptConfigResponse;
  },

  // Get current user's receipt config (API handles branch automatically)
  getCurrentReceiptConfig: async (): Promise<SingleReceiptConfigResponse> => {
    const response = await apiClient.get<ReceiptConfig>('/receipt-configs/current');
    return response.data as SingleReceiptConfigResponse;
  },





  // Create receipt configuration - simplified approach
  createReceiptConfig: async (data: CreateReceiptConfigData): Promise<SingleReceiptConfigResponse> => {
    
    const currentUser = localStorage.getItem('auth_user');
    const user = currentUser ? JSON.parse(currentUser) : null;
    
    try {
      const response = await apiClient.post<ReceiptConfig>('/receipt-configs', data);
      return response.data as SingleReceiptConfigResponse;
    } catch (error: any) {
      console.error('Receipt config creation failed:', error.response?.data);
      console.error('Error status:', error.response?.status);
      
      // Provide specific error message based on the error type
      if (error.response?.status === 403) {
        throw new Error(error.response?.data?.message || 'Access denied. Only admins and branch admins can manage receipt configurations.');
      } else if (error.response?.status === 401) {
        throw new Error('Authentication failed. Please login again.');
      } else {
        throw new Error(error.response?.data?.message || 'Something went wrong while creating the receipt configuration.');
      }
    }
  },

  // Update receipt configuration
  updateReceiptConfig: async (id: string, data: UpdateReceiptConfigData): Promise<SingleReceiptConfigResponse> => {
    const response = await apiClient.put<ReceiptConfig>(`/receipt-configs/${id}`, data);
    return response.data as SingleReceiptConfigResponse;
  },

  // Delete receipt configuration
  deleteReceiptConfig: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/receipt-configs/${id}`);
    return response.data;
  },

  // Generate receipt PDF
  generateReceipt: async (paymentId: string): Promise<Blob> => {
    const response = await apiClient.get(`/fees/${paymentId}/receipt`, {
      responseType: 'blob'
    });
    return response.data as unknown as Blob;
  },

  // Get receipt data for preview
  getReceiptData: async (paymentId: string): Promise<{ success: boolean; data: ReceiptData }> => {
    const response = await apiClient.get<ReceiptData>(`/fees/${paymentId}/receipt-data`);
    return response.data as { success: boolean; data: ReceiptData };
  },

  // Upload logo file to CDN
  uploadLogo: async (file: File, branchId?: string): Promise<{ 
    success: boolean; 
    data: { 
      logoPath: string; 
      cdnUrl: string; 
      directUrl: string; 
      key: string;
    } 
  }> => {
    const formData = new FormData();
    formData.append('logo', file);
    if (branchId) {
      formData.append('branchId', branchId);
    }

    // Use fetch instead of axios for file uploads to avoid any header conflicts
    const token = localStorage.getItem('auth_token');
    const baseUrl = import.meta.env.VITE_API_URL || '/api';
    const response = await fetch(`${baseUrl}/upload/logo`, {
      method: 'POST',
      headers: {
        'Authorization': token ? `Bearer ${token}` : '',
        // Don't set Content-Type, let browser set it with boundary for FormData
      },
      body: formData
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    return result;
  },

  // Delete logo from CDN by key
  deleteLogo: async (key: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/upload/logo/${encodeURIComponent(key)}`);
    return response.data;
  },

  // Delete logo from CDN by URL
  deleteLogoByUrl: async (url: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post('/upload/logo/delete-by-url', { url });
    return response.data;
  },

  // List all uploaded files (optional - for admin purposes)
  listUploadedFiles: async (branchId?: string): Promise<{
    success: boolean;
    data: {
      files: Array<{
        key: string;
        size: number;
        lastModified: Date;
        url: string;
        cdnUrl: string;
      }>;
      count: number;
    };
  }> => {
    const params = branchId ? { branchId } : {};
    const response = await apiClient.get('/upload/files', { params });
    return response.data as {
      success: boolean;
      data: {
        files: Array<{ key: string; size: number; lastModified: Date; url: string; cdnUrl: string }>;
        count: number;
      };
    };
  },

  // Check if file exists in CDN
  checkFileExists: async (key: string): Promise<{ success: boolean; data: { exists: boolean } }> => {
    const response = await apiClient.post('/upload/check-file', { key });
    return response.data as { success: boolean; data: { exists: boolean } };
  }
};