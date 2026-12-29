import Link from "next/link";
import { Fragment } from "react";
import type { Metadata } from "next";
import HeroBanner from "@/components/HeroBanner";
import {
  getSiteSettings,
  getFacilities,
  getPrograms,
  getGallery,
  getTestimonials,
} from "@/lib/data";
import { getOrgContext } from "@/lib/org";
import {
  renderAbout,
  renderFacilities,
  renderPrograms,
  renderGallery,
  renderTestimonials,
  pickDesign,
} from "./sections";

export async function generateMetadata(): Promise<Metadata> {
  const { branding } = await getOrgContext();
  const s = await getSiteSettings();
  return {
    title: {
      absolute:
        branding.pageTitle || [s.schoolName, s.tagline].filter(Boolean).join(" — "),
    },
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const [s, facilities, programs, gallery, testimonials] = await Promise.all([
    getSiteSettings(),
    getFacilities(),
    getPrograms(),
    getGallery(),
    getTestimonials(),
  ]);

  const stats = [
    { label: "Students", value: s.statStudents },
    { label: "Teachers", value: s.statTeachers },
    { label: "Years of Excellence", value: s.statYears },
    { label: "Awards", value: s.statAwards },
  ].filter((st) => st.value);

  const sections: Record<string, React.ReactNode> = {
    // HERO BANNERS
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

    // STATS
    stats: stats.length > 0 && (
      <section className="border-b border-black/5 bg-white">
        <div className="container-page grid grid-cols-2 gap-6 py-8 md:grid-cols-4 md:py-10">
          {stats.map((st) => (
            <div key={st.label} className="text-center">
              <div className="font-display text-3xl font-bold text-brand md:text-4xl">
                {st.value}
              </div>
              <div className="mt-1 text-xs text-ink/60 md:text-sm">
                {st.label}
              </div>
            </div>
          ))}
        </div>
      </section>
    ),

    // ABOUT PREVIEW
    about: renderAbout(s, pickDesign(s, "about")),

    // FACILITIES
    facilities: renderFacilities(facilities, pickDesign(s, "facilities")),

    // PROGRAMS
    programs: renderPrograms(programs, pickDesign(s, "programs")),

    // GALLERY
    gallery: renderGallery(gallery, pickDesign(s, "gallery")),

    // TESTIMONIALS
    testimonials: renderTestimonials(testimonials, pickDesign(s, "testimonials")),

    // CTA
    cta: (
      <section className="section">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-brand to-brand-700 px-8 py-14 text-center text-white md:px-16 md:py-20">
            <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-gold-400/30 blur-3xl" />
            <h2 className="font-display text-3xl font-bold md:text-4xl">
              Give your child a future-ready start
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-white/80">
              Admissions are open. Visit our campus or reach out to our team to
              begin the journey toward excellence.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/contact" className="btn-gold">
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

  const DEFAULT_ORDER = [
    "hero",
    "stats",
    "about",
    "facilities",
    "programs",
    "gallery",
    "testimonials",
    "cta",
  ];
  const order =
    Array.isArray(s.sectionOrder) && s.sectionOrder.length > 0
      ? s.sectionOrder
      : DEFAULT_ORDER;

  return (
    <>
      {order.map((key) =>
        sections[key] ? <Fragment key={key}>{sections[key]}</Fragment> : null
      )}
    </>
  );
}
