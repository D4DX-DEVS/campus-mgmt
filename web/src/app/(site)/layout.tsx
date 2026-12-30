import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ScrollTop from "@/components/ScrollTop";
import { getHiddenLinks, getSiteSettings } from "@/lib/data";
import { getOrgContext } from "@/lib/org";
import { getSiteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [s, org, hiddenLinks] = await Promise.all([
    getSiteSettings(),
    getOrgContext(),
    getHiddenLinks(),
  ]);

  // When a real organization is resolved but its public website is explicitly
  // turned off, show a minimal placeholder instead of the full site.
  if (org.resolved && org.branding.websiteEnabled === false) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <h1 className="font-display text-3xl font-bold text-brand">
          {s.schoolName}
        </h1>
        <p className="mt-3 max-w-md text-ink/60">
          Our website is coming soon. Please check back later.
        </p>
      </div>
    );
  }

  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: s.schoolName,
    url: siteUrl,
    ...(org.branding.logo ? { logo: org.branding.logo } : {}),
    ...(s.heroImageUrl ? { image: s.heroImageUrl } : {}),
    slogan: s.tagline || undefined,
    description: s.heroSubtitle || s.tagline,
    ...(s.email ? { email: s.email } : {}),
    ...(s.phone ? { telephone: s.phone } : {}),
    ...(s.address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: s.address,
          },
        }
      : {}),
    sameAs: [s.facebook, s.instagram, s.youtube, s.twitter].filter(Boolean),
  };

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        // Structured data built from admin-managed site settings.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar
        logo={org.branding.logo}
        schoolName={s.schoolName}
        navItems={s.navItems}
        hiddenLinks={hiddenLinks}
      />
      <main className="flex-1">{children}</main>
      <Footer logo={org.branding.logo} hiddenLinks={hiddenLinks} />
      <ScrollTop />
    </div>
  );
}
