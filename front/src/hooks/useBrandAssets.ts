import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { organizationsApi } from '@/services/organizations';
import { getMakerBranding } from '@/lib/makerBranding';

export interface BrandAsset {
  url?: string;
  width?: number;
  height?: number;
}

export interface BrandAssets {
  logo?: BrandAsset;
  whiteLogo?: BrandAsset;
  seal?: BrandAsset;
}

export interface BrandAssetsResponse {
  /** Branch overrides merged over org values (legacy logo as fallback). */
  resolved: BrandAssets;
  organization: BrandAssets;
  branch: BrandAssets | null;
}

const ORG_STALE_MS = 5 * 60 * 1000;

/** Current user's organization (name/contact/logo/brandAssets). */
export function useCurrentOrg() {
  return useQuery({
    queryKey: ['current-org'],
    queryFn: async () => {
      const res = await organizationsApi.getCurrentOrganization();
      return res.data as unknown as {
        _id?: string;
        id?: string;
        name?: string;
        code?: string;
        address?: string;
        phone?: string;
        email?: string;
        website?: string;
        logo?: string;
        tagline?: string;
        primaryColor?: string;
        brandAssets?: BrandAssets;
      };
    },
    staleTime: ORG_STALE_MS,
  });
}

/**
 * Resolved brand-asset library for the current org (+ selected branch — the
 * axios interceptor injects branchId automatically, and it also keys the
 * query so switching branches refetches).
 */
export function useBrandAssets() {
  const { data: org } = useCurrentOrg();
  const orgId = org?._id || org?.id;
  const branchId = typeof localStorage !== 'undefined' ? localStorage.getItem('selected_branch_id') : null;

  return useQuery({
    queryKey: ['brand-assets', orgId, branchId],
    queryFn: async () => {
      const res = await apiClient.get<BrandAssetsResponse>(`/organizations/${orgId}/brand-assets`);
      return (res.data?.data ?? { resolved: {}, organization: {}, branch: null }) as BrandAssetsResponse;
    },
    enabled: !!orgId,
    staleTime: ORG_STALE_MS,
  });
}

/** Persist brand assets at org or branch scope, then refresh the library. */
export function useUpdateBrandAssets() {
  const queryClient = useQueryClient();
  const { data: org } = useCurrentOrg();
  const orgId = org?._id || org?.id;

  return useMutation({
    mutationFn: async (input: { assets: BrandAssets; scope?: 'org' | 'branch'; branchId?: string }) => {
      const scope = input.scope ?? 'org';
      if (scope === 'branch') {
        const branchId = input.branchId || localStorage.getItem('selected_branch_id');
        if (!branchId) throw new Error('No branch selected');
        const res = await apiClient.put(`/branches/${branchId}/brand-assets`, input.assets);
        return res.data?.data as BrandAssets;
      }
      if (!orgId) throw new Error('Organization not resolved');
      const res = await apiClient.put(`/organizations/${orgId}/brand-assets`, input.assets);
      return res.data?.data as BrandAssets;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['brand-assets'] });
      queryClient.invalidateQueries({ queryKey: ['current-org'] });
    },
  });
}

export interface MakerBrandingResolved {
  schoolName: string;
  tagline: string;
  website: string;
  address: string;
  phone: string;
  email: string;
  primaryColor: string;
  logo: BrandAsset;
  whiteLogo: BrandAsset;
  seal: BrandAsset;
  isLoading: boolean;
}

/**
 * Render-time branding for the maker tools: current org identity + resolved
 * brand assets, falling back to the legacy localStorage-cached values while
 * loading. Replaces the old module-scope `getMakerBranding()` constants (which
 * were frozen at import time and showed stale/fallback branding).
 */
export function useMakerBranding(): MakerBrandingResolved {
  const orgQuery = useCurrentOrg();
  const assetsQuery = useBrandAssets();
  const legacy = getMakerBranding();

  const org = orgQuery.data;
  const assets = assetsQuery.data?.resolved;

  const logoUrl = assets?.logo?.url || org?.logo || legacy.logo;
  const result: MakerBrandingResolved = {
    schoolName: org?.name || legacy.schoolName,
    tagline: org?.tagline || legacy.tagline,
    website: (org?.website || legacy.website || '').replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
    address: org?.address ?? legacy.address,
    phone: org?.phone ?? legacy.phone,
    email: org?.email ?? legacy.email,
    primaryColor: org?.primaryColor || legacy.primaryColor,
    logo: { ...(assets?.logo ?? {}), url: logoUrl },
    whiteLogo: assets?.whiteLogo?.url ? assets.whiteLogo : { url: assets?.whiteLogo?.url || logoUrl },
    seal: assets?.seal?.url ? assets.seal : { url: assets?.seal?.url || logoUrl },
    isLoading: orgQuery.isLoading || assetsQuery.isLoading,
  };

  return result;
}
