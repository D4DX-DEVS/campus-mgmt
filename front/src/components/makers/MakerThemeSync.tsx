import { useEffect } from 'react';
import { useCurrentOrg, useBrandAssets } from '@/hooks/useBrandAssets';
import { setMakerBranding, type MakerBranding } from '@/lib/makerBranding';

/**
 * Keeps the legacy maker-branding holder (localStorage cache + --maker-brand*
 * CSS variables) in sync with the resolved organization. The makers now read
 * branding at render time via useMakerBranding()/useBrandAssets(); this sync
 * only warms the fallback cache (brandSlug, first paint before queries load)
 * and applies the live brand colour variables.
 */
export default function MakerThemeSync() {
  const { data: org } = useCurrentOrg();
  const { data: assets } = useBrandAssets();

  useEffect(() => {
    if (!org) return;
    const patch: Partial<MakerBranding> = {};
    if (org.name) patch.schoolName = org.name;
    if (typeof org.tagline === 'string' && org.tagline.trim()) patch.tagline = org.tagline;
    if (typeof org.website === 'string' && org.website.trim()) {
      patch.website = org.website.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    }
    const resolved = assets?.resolved;
    const logo = resolved?.logo?.url || org.logo;
    if (logo) patch.logo = logo;
    if (resolved?.whiteLogo?.url || logo) patch.whiteLogo = resolved?.whiteLogo?.url || logo!;
    if (resolved?.seal?.url || logo) patch.seal = resolved?.seal?.url || logo!;
    if (typeof org.address === 'string') patch.address = org.address;
    if (typeof org.phone === 'string') patch.phone = org.phone;
    if (typeof org.email === 'string') patch.email = org.email;
    if (org.primaryColor) patch.primaryColor = org.primaryColor;
    setMakerBranding(patch);
  }, [org, assets]);

  return null;
}
