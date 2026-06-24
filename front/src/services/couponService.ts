import { apiClient } from '@/lib/api';

export interface Coupon {
  _id: string;
  code: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount?: number;
  appliesTo: 'all' | 'fee_types' | 'classes';
  feeTypes: string[];
  classIds: string[];
  validFrom?: string;
  validUntil?: string;
  usageLimit?: number;
  usedCount: number;
  perStudentLimit?: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface CouponFormData {
  code: string;
  description?: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number;
  minOrderAmount?: number;
  appliesTo: 'all' | 'fee_types' | 'classes';
  feeTypes?: string[];
  classIds?: string[];
  validFrom?: string;
  validUntil?: string;
  usageLimit?: number;
  perStudentLimit?: number;
  status: 'active' | 'inactive';
}

export const couponService = {
  getAll: async (params?: { status?: string }) => {
    const response = await apiClient.get<Coupon[]>('/coupons', params);
    return response.data;
  },
  create: async (data: CouponFormData) => {
    const response = await apiClient.post<Coupon>('/coupons', data);
    return response.data;
  },
  update: async (id: string, data: Partial<CouponFormData>) => {
    const response = await apiClient.put<Coupon>(`/coupons/${id}`, data);
    return response.data;
  },
  remove: async (id: string) => {
    const response = await apiClient.delete(`/coupons/${id}`);
    return response.data;
  },
};
