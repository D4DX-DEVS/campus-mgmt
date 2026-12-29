import { Fragment } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import HeroBanner from "@/components/HeroBanner";
import Navbar from "@/components/Navbar";
import Logo from "@/components/Logo";
import {
  renderAbout,
  renderFacilities,
  renderPrograms,
  renderGallery,
  renderTestimonials,
  pickDesign,
} from "../../../(site)/sections";
import { getPreviewBundle } from "@/lib/data";
import {
  getBrandingByCode,
  getThemeVarsByCode,
  themeVarsToCss,
  applyThemeOverrides,
} from "@/lib/org";

// Always render fresh — this is an admin design-preview page.
export const dynamic = "force-dynamic";

const DEFAULT_SECTION_ORDER = [
  "hero",
  "stats",
  "about",
  "facilities",
  "programs",
  "gallery",
  "testimonials",
  "cta",
];

export default async function SitePreviewPage({
  params,
  searchParams,
}: {
  params: { code: string };
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const code = params.code?.toUpperCase();
  if (!code) notFound();

  const [bundle, branding, baseThemeVars] = await Promise.all([
    getPreviewBundle(code),
    getBrandingByCode(code),
    getThemeVarsByCode(code),
  ]);

  // Draft-theme overrides from the admin Setup live preview (unsaved changes).
  const themeVars = applyThemeOverrides(baseThemeVars, searchParams ?? {});
  const spTemplate = typeof searchParams?.template === "string" ? searchParams.template : undefined;
  const siteTemplate = spTemplate || branding?.siteTemplate || "classic";

  if (!bundle) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-center text-sm text-ink/60">
        Preview unavailable — no content found for org code &ldquo;{code}&rdquo;.
      </main>
    );
  }

  const { settings: s, facilities, programs, gallery, testimonials } = bundle;

  // Honour explicit websiteEnabled=false flag.
  if (branding && branding.websiteEnabled === false) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <style dangerouslySetInnerHTML={{ __html: themeVarsToCss(themeVars) }} />
        <h1 className="font-display text-3xl font-bold text-brand">{s.schoolName}</h1>
        <p className="mt-3 max-w-md text-ink/60">
          Our website is coming soon. Please check back later.
        </p>
      </div>
    );
  }

  const stats = [
    { label: "Students", value: s.statStudents },
    { label: "Teachers", value: s.statTeachers },
    { label: "Years of Excellence", value: s.statYears },
    { label: "Awards", value: s.statAwards },
  ].filter((st) => st.value);

  const sections: Record<string, React.ReactNode> = {
    hero: (
      <HeroBanner
        schoolName={s.schoolName}
        images={
          s.bannerImages && s.bannerImages.length > 0
            ? s.bannerImages
            : ["/brand/banner-1.png", "/brand/banner-2.png"]
        }
      />
    ),
    stats: stats.length > 0 && (
      <section className="border-b border-black/5 bg-white">
        <div className="container-page grid grid-cols-2 gap-6 py-8 md:grid-cols-4 md:py-10">
          {stats.map((st) => (
            <div key={st.label} className="text-center">
              <div className="font-display text-3xl font-bold text-brand md:text-4xl">
                {st.value}
              </div>
              <div className="mt-1 text-xs text-ink/60 md:text-sm">{st.label}</div>
            </div>
          ))}
        </div>
      </section>
    ),
    about: renderAbout(s, pickDesign(s, "about")),
    facilities: renderFacilities(facilities, pickDesign(s, "facilities")),
    programs: renderPrograms(programs, pickDesign(s, "programs")),
    gallery: renderGallery(gallery, pickDesign(s, "gallery")),
    testimonials: renderTestimonials(testimonials, pickDesign(s, "testimonials")),
    cta: (
      <section className="section">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-brand to-brand-700 px-8 py-14 text-center text-white md:px-16 md:py-20">
            <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-gold-400/30 blur-3xl" />
            <h2 className="font-display text-3xl font-bold md:text-4xl">
              Give your child a future-ready start
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-white/80">
              Admissions are open. Visit our campus or reach out to our team to begin
              the journey toward excellence.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="#" className="btn-gold">
                Apply for Admission
              </Link>
              {s.phone && (
                <a
                  href={`tel:${s.phone}`}
                  className="btn-outline border-white/30 text-white hover:bg-white hover:text-brand"
                >
                  Call {s.phone}
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    ),
  };

  const order =
    Array.isArray(s.sectionOrder) && s.sectionOrder.length > 0
      ? s.sectionOrder
      : DEFAULT_SECTION_ORDER;

  return (
    <div data-template={siteTemplate}>
      {/* Override theme vars for this org, independent of the request host. */}
      <style dangerouslySetInnerHTML={{ __html: themeVarsToCss(themeVars) }} />

      {/* Preview banner — reminds the viewer this is a preview, not the live URL. */}
      <div className="flex items-center justify-center gap-2 bg-brand px-4 py-1.5 text-center text-xs font-medium text-white/90">
        <span>Preview — {s.schoolName || code}</span>
      </div>

      <div className="flex min-h-screen flex-col">
        <Navbar
          logo={branding?.logo}
          schoolName={s.schoolName}
          navItems={s.navItems}
        />
        <main className="flex-1">
          {order.map((key) =>
            sections[key] ? <Fragment key={key}>{sections[key]}</Fragment> : null
          )}
        </main>

        {/* Lightweight preview footer (avoids internal host-based getSiteSettings). */}
        <footer className="mt-12 bg-brand-900 text-white/80">
          <div className="container-page flex flex-col items-center gap-6 py-10 text-center md:flex-row md:justify-between md:gap-4 md:text-left">
            <Logo variant="light" src={branding?.logo} name={s.schoolName} />
            <p className="text-sm text-white/60">
              © {new Date().getFullYear()} {s.schoolName}. All rights reserved.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
