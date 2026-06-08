import { useEffect } from 'react';
import { organizationsApi } from '@/services/organizations';
import { apiClient } from '@/lib/api';
import { setMakerBranding, type MakerBranding } from '@/lib/makerBranding';

/**
 * Resolves the current organization's branding (logo, name, contact, primary
 * colour) and pushes it into the maker-tools branding holder. Mounted once in
 * the authenticated layout so the maker tools render with org-specific assets
 * and theme colours. Colours apply live via CSS variables; the logo/name are
 * cached and used from the next render onward.
 */
export default function MakerThemeSync() {
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await organizationsApi.getCurrentOrganization();
        const org = res.data as unknown as {
          name?: string;
          code?: string;
          logo?: string;
          tagline?: string;
          website?: string;
          address?: string;
          phone?: string;
          email?: string;
        };
        if (!active || !org) return;

        let primaryColor: string | undefined;
        let tagline: string | undefined = org.tagline;
        try {
          if (org.code) {
            const b = await apiClient.get(`/organizations/by-code/${org.code}/branding`);
            primaryColor = (b.data?.data?.primaryColor as string) || undefined;
            tagline = tagline || (b.data?.data?.tagline as string) || undefined;
          }
        } catch {
          /* branding endpoint optional */
        }

        const patch: Partial<MakerBranding> = {};
        if (org.name) patch.schoolName = org.name;
        if (typeof tagline === 'string' && tagline.trim()) patch.tagline = tagline;
        if (typeof org.website === 'string' && org.website.trim()) {
          // Display a bare host (strip protocol + trailing slash) on artwork.
          patch.website = org.website.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        }
        if (org.logo) {
          patch.logo = org.logo;
          patch.whiteLogo = org.logo;
          patch.seal = org.logo;
        }
        if (typeof org.address === 'string') patch.address = org.address;
        if (typeof org.phone === 'string') patch.phone = org.phone;
        if (typeof org.email === 'string') patch.email = org.email;
        if (primaryColor) patch.primaryColor = primaryColor;

        if (active) setMakerBranding(patch);
      } catch {
        /* keep cached branding */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return null;
}
