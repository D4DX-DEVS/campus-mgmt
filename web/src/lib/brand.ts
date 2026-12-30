import type { SiteContent } from "@/lib/data";

/** The artwork in /public/brand names Zenithia, so no other school may be shown with it. */
export const usesBundledArtwork = (schoolName?: string) => /zenith?ia/i.test(schoolName || "");

/** What the home banner shows: the school's own banners, or its hero image, title and subtitle. */
export function heroProps(s: SiteContent) {
  if (s.bannerImages && s.bannerImages.length > 0) {
    return { schoolName: s.schoolName, images: s.bannerImages };
  }
  if (usesBundledArtwork(s.schoolName)) {
    return { schoolName: s.schoolName, images: ["/brand/banner-1.png", "/brand/banner-2.png"] };
  }
  return {
    schoolName: s.schoolName,
    images: s.heroImageUrl ? [s.heroImageUrl] : [],
    title: s.heroTitle || s.schoolName,
    subtitle: s.heroSubtitle || s.tagline,
  };
}
