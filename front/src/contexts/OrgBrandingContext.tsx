import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { domainService, DomainBranding } from '@/services/domainService';
import { apiClient } from '@/lib/api';

interface OrgBrandingContextType {
  branding: DomainBranding;
  isLoading: boolean;
  isDomainMapped: boolean;
  resolveBySlug: (slug: string) => Promise<void>;
}

const defaultBranding: DomainBranding = {
  resolved: false,
  organizationId: null,
  organizationName: 'CampusWise',
  organizationLogo: null,
  tagline: 'Institution Management System',
  favicon: null,
  pageTitle: null,
  sidebarLogo: null,
  primaryColor: null,
};

const OrgBrandingContext = createContext<OrgBrandingContextType>({
  branding: defaultBranding,
  isLoading: true,
  isDomainMapped: false,
  resolveBySlug: async () => {},
});

export const useOrgBranding = () => useContext(OrgBrandingContext);

export const OrgBrandingProvider = ({ children }: { children: ReactNode }) => {
  const [branding, setBranding] = useState<DomainBranding>(defaultBranding);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const resolve = async () => {
      try {
        const hostname = window.location.hostname;
        const pathMatch = window.location.pathname.match(/^\/org\/([^/]+)/);
        if (pathMatch) {
          const slug = pathMatch[1];
          await resolveBySlug(slug);
          return;
        }
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
          setBranding(defaultBranding);
          setIsLoading(false);
          return;
        }
        const data = await domainService.resolveDomain(hostname);
        setBranding(data);
      } catch {
        setBranding(defaultBranding);
      } finally {
        setIsLoading(false);
      }
    };
    resolve();
  }, []);

  useEffect(() => {
    document.title = branding.pageTitle || branding.organizationName || 'CampusWise';

    let faviconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!faviconLink) {
      faviconLink = document.createElement('link');
      faviconLink.rel = 'icon';
      document.head.appendChild(faviconLink);
    }
    faviconLink.href = branding.favicon || branding.organizationLogo || '/icons/icon-192x192.png';
  }, [branding.pageTitle, branding.organizationName, branding.favicon]);

  const resolveBySlug = async (slug: string) => {
    try {
      setIsLoading(true);
      const response = await apiClient.get(`/organizations/by-code/${slug}/branding`);
      if (response.data.success && response.data.data) {
        setBranding(response.data.data);
      } else {
        setBranding(defaultBranding);
      }
    } catch {
      setBranding(defaultBranding);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <OrgBrandingContext.Provider
      value={{
        branding,
        isLoading,
        isDomainMapped: branding.resolved,
        resolveBySlug,
      }}
    >
      {children}
    </OrgBrandingContext.Provider>
  );
};
