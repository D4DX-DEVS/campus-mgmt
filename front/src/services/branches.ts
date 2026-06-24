import { apiClient } from '@/lib/api';

export interface Branch {
  _id: string;
  id?: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  principalName?: string;
  currency?: string;
  currencySymbol?: string;
  establishedDate: string;
  organizationId: string;
  status: 'active' | 'inactive';
  createdAt: string;
  createdBy: string;
}

export interface CreateBranchData {
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  principalName?: string;
  currency?: string;
  currencySymbol?: string;
  establishedDate: string;
  organizationId?: string;
  status: 'active' | 'inactive';
}

export interface UpdateBranchData extends Partial<CreateBranchData> {}

export interface BranchesResponse {
  success: boolean;
  data: Branch[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface BranchResponse {
  success: boolean;
  data: Branch;
}

export const branchesApi = {
  getBranches: async (): Promise<BranchesResponse> => {
    // limit=0 → no pagination, return every branch (the switcher must list all)
    const response = await apiClient.get<Branch[]>('/branches', { limit: 0 });
    // Transform the data to add id field for compatibility
    const branchesWithId = (response.data.data || []).map((branch: any) => ({
      ...branch,
      id: branch._id // Add id field for frontend compatibility
    }));
    
    return {
      success: response.data.success,
      data: branchesWithId,
    };
  },

  getBranch: async (id: string): Promise<BranchResponse> => {
    const response = await apiClient.get<Branch>(`/branches/${id}`);
    return {
      success: response.data.success,
      data: { ...response.data.data, id: response.data.data._id }
    };
  },

  createBranch: async (data: CreateBranchData): Promise<BranchResponse> => {
    const response = await apiClient.post<Branch>('/branches', data);
    return {
      success: response.data.success,
      data: { ...response.data.data, id: response.data.data._id }
    };
  },

  updateBranch: async (id: string, data: UpdateBranchData): Promise<BranchResponse> => {
    const response = await apiClient.put<Branch>(`/branches/${id}`, data);
    return {
      success: response.data.success,
      data: { ...response.data.data, id: response.data.data._id }
    };
  },

  deleteBranch: async (id: string): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/branches/${id}`);
    return {
      success: response.data.success,
      message: response.data.message
    };
  },

  getSelectableBranches: async (organizationId?: string): Promise<{ success: boolean; data: Pick<Branch, '_id' | 'name' | 'code'>[] }> => {
    const params: any = {};
    if (organizationId) params.organizationId = organizationId;
    const response = await apiClient.get('/branches/selectable', { params });
    return {
      success: response.data.success,
      data: response.data.data || []
    };
  },
};