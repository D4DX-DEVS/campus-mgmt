import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import websiteService, {
  getWebsiteOrgId,
  type WebsiteContent,
  type WebsiteFacility,
  type WebsiteFeature,
  type WebsiteProgram,
  type WebsiteGalleryImage,
  type WebsiteTestimonial,
} from '@/services/websiteService';
import { organizationsApi } from '@/services/organizations';

/**
 * React-query layer for the Website admin section. Replaces the eleven
 * hand-rolled useState/useEffect load() patterns in the old Website.tsx —
 * queries are cached/deduped across tabs and mutations invalidate instead of
 * refetching whole lists by hand.
 */

const STALE_MS = 60 * 1000;

/* ------------------------------ Content --------------------------------- */

export function useWebsiteContent() {
  return useQuery({
    queryKey: ['website-content'],
    queryFn: async () => {
      const res = await websiteService.getContent();
      return (res?.data ?? {}) as WebsiteContent & Record<string, unknown>;
    },
    staleTime: STALE_MS,
  });
}

export function useUpdateWebsiteContent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<WebsiteContent> & Record<string, unknown>) =>
      websiteService.updateContent(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['website-content'] }),
  });
}

/* --------------------------- Section lists ------------------------------ */

export type WebsiteSectionKey = 'facilities' | 'features' | 'programs' | 'gallery' | 'testimonials';

type SectionRow = WebsiteFacility | WebsiteFeature | WebsiteProgram | WebsiteGalleryImage | WebsiteTestimonial;

const sectionApi = {
  facilities: {
    list: (p?: { search?: string }) => websiteService.getFacilities(p),
    create: (d: any) => websiteService.createFacility(d),
    update: (id: string, d: any) => websiteService.updateFacility(id, d),
    remove: (id: string) => websiteService.deleteFacility(id),
  },
  features: {
    list: (p?: { search?: string }) => websiteService.getFeatures(p),
    create: (d: any) => websiteService.createFeature(d),
    update: (id: string, d: any) => websiteService.updateFeature(id, d),
    remove: (id: string) => websiteService.deleteFeature(id),
  },
  programs: {
    list: (p?: { search?: string }) => websiteService.getPrograms(p),
    create: (d: any) => websiteService.createProgram(d),
    update: (id: string, d: any) => websiteService.updateProgram(id, d),
    remove: (id: string) => websiteService.deleteProgram(id),
  },
  gallery: {
    list: (p?: { search?: string }) => websiteService.getGallery(p),
    create: (d: any) => websiteService.createGalleryImage(d),
    update: (id: string, d: any) => websiteService.updateGalleryImage(id, d),
    remove: (id: string) => websiteService.deleteGalleryImage(id),
  },
  testimonials: {
    list: (p?: { search?: string }) => websiteService.getTestimonials(p),
    create: (d: any) => websiteService.createTestimonial(d),
    update: (id: string, d: any) => websiteService.updateTestimonial(id, d),
    remove: (id: string) => websiteService.deleteTestimonial(id),
  },
} as const;

export function useWebsiteList<T extends SectionRow = SectionRow>(
  section: WebsiteSectionKey,
  search?: string
) {
  const trimmed = (search ?? '').trim();
  return useQuery({
    queryKey: ['website-section', section, trimmed],
    queryFn: async () => {
      const res = await sectionApi[section].list(trimmed ? { search: trimmed } : undefined);
      return (res?.data ?? []) as T[];
    },
    staleTime: STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useWebsiteSectionMutations(section: WebsiteSectionKey) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['website-section', section] });

  const create = useMutation({
    mutationFn: (data: Record<string, unknown>) => sectionApi[section].create(data),
    onSuccess: invalidate,
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      sectionApi[section].update(id, data),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => sectionApi[section].remove(id),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}

/* --------------------------- Org theme/settings -------------------------- */

export interface OrgThemeSettings {
  _id?: string;
  id?: string;
  code?: string;
  logo?: string;
  favicon?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  bgColor?: string;
  textColor?: string;
  themePreset?: number;
  headingFont?: string;
  bodyFont?: string;
  siteTemplate?: string;
  customPresets?: Array<{
    id: string;
    name: string;
    brand: string;
    brand700?: string;
    accent?: string;
    bg?: string;
    text?: string;
    headingFont?: string;
    bodyFont?: string;
  }>;
  websiteEnabled?: boolean;
  [key: string]: unknown;
}

/** Full organization document (theme fields included) for Website Setup. */
export function useOrgSettings() {
  return useQuery({
    queryKey: ['org-settings'],
    queryFn: async () => {
      let id = getWebsiteOrgId();
      if (!id) {
        const cur = await organizationsApi.getCurrentOrganization();
        id = (cur.data as any)?._id || (cur.data as any)?.id;
      }
      if (!id) throw new Error('No organization found');
      const full = await organizationsApi.getOrganization(id);
      return { ...(full.data as unknown as OrgThemeSettings), _id: id };
    },
    staleTime: STALE_MS,
  });
}

export function useUpdateOrgSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { orgId: string; data: Partial<OrgThemeSettings> }) => {
      const res = await organizationsApi.updateOrganization(input.orgId, input.data as any);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-settings'] });
      queryClient.invalidateQueries({ queryKey: ['current-org'] });
      queryClient.invalidateQueries({ queryKey: ['brand-assets'] });
    },
  });
}
