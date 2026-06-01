import { apiClient } from '@/lib/api';

export interface DomainMapping {
  _id: string;
  domain: string;
  domainType: 'subdomain' | 'custom';
  organizationId: string | { _id: string; name: string; code: string; logo?: string };
  isPrimary: boolean;
  sslStatus: 'pending' | 'active' | 'error';
  verifiedAt?: string;
  status: 'active' | 'inactive' | 'pending_verification';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DomainBranding {
  resolved: boolean;
  organizationId: string | null;
  organizationName: string;
  organizationLogo: string | null;
  organizationCode?: string;
  tagline: string;
  favicon?: string | null;
  pageTitle?: string | null;
  sidebarLogo?: string | null;
  primaryColor?: string | null;
}

export interface DomainConfig {
  cnameTarget: string;
  baseDomain: string;
  dnsAutoConfigured: boolean;
}

export interface DomainStatusResult {
  domain: string;
  domainType: 'subdomain' | 'custom';
  status: string;
  dnsConfigured: boolean;
  dnsMessage: string;
  netlifyRegistered: boolean;
  sslStatus: 'pending' | 'active' | 'error';
  cnameTarget: string;
  isAutoManaged: boolean;
  verifiedAt?: string;
}

export interface VerifyResult {
  success: boolean;
  message: string;
  data: DomainMapping;
  details?: {
    dnsVerified: boolean;
    dnsMessage?: string;
    netlifyRegistered?: boolean;
    netlifyMessage?: string;
    sslStatus?: string;
    cnameTarget?: string;
  };
}

export const domainService = {
  // PUBLIC: Resolve current domain → organization branding (no auth)
  resolveDomain: async (domain: string): Promise<DomainBranding> => {
    const response = await apiClient.get<DomainBranding>('/domains/resolve', { domain });
    return response.data.data!;
  },

  // PUBLIC: Get CNAME target and base domain config
  getConfig: async (): Promise<DomainConfig> => {
    const response = await apiClient.get<DomainConfig>('/domains/config');
    return response.data.data!;
  },

  // Get all domain mappings (admin)
  getDomains: async (organizationId?: string): Promise<DomainMapping[]> => {
    const params = organizationId ? { organizationId } : {};
    const response = await apiClient.get<DomainMapping[]>('/domains', params);
    return response.data.data || [];
  },

  // Create domain mapping
  createDomain: async (data: {
    domain: string;
    domainType: 'subdomain' | 'custom';
    organizationId?: string;
    isPrimary?: boolean;
  }): Promise<{ data: DomainMapping; netlify: { success: boolean; message: string }; steps: Array<{ step: string; success: boolean; message: string }> }> => {
    const response = await apiClient.post<DomainMapping>('/domains', data);
    return {
      data: response.data.data!,
      netlify: (response.data as any).netlify || { success: true, message: '' },
      steps: (response.data as any).steps || [],
    };
  },

  // Update domain mapping
  updateDomain: async (
    id: string,
    data: { isPrimary?: boolean; status?: string }
  ): Promise<DomainMapping> => {
    const response = await apiClient.put<DomainMapping>(`/domains/${id}`, data);
    return response.data.data!;
  },

  // Delete domain mapping
  deleteDomain: async (id: string): Promise<void> => {
    await apiClient.delete(`/domains/${id}`);
  },

  // Verify domain DNS and register with Netlify
  verifyDomain: async (id: string): Promise<VerifyResult> => {
    const response = await apiClient.post<DomainMapping>(`/domains/${id}/verify`);
    return {
      success: response.data.success,
      message: response.data.message,
      data: response.data.data!,
      details: (response.data as any).details,
    };
  },

  // Get real-time status of a domain (DNS + Netlify + SSL)
  checkDomainStatus: async (id: string): Promise<DomainStatusResult> => {
    const response = await apiClient.get<DomainStatusResult>(`/domains/${id}/status`);
    return response.data.data!;
  },
};
