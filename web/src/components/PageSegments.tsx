import HeroBanner from "@/components/HeroBanner";
import PublicForm from "@/components/PublicForm";
import {
  getSiteSettings,
  getFacilities,
  getPrograms,
  getGallery,
  getTestimonials,
  getFormBySlug,
  type PageSegmentItem,
  type PublicFormData,
} from "@/lib/data";
import {
  renderAbout,
  renderFacilities,
  renderPrograms,
  renderGallery,
  renderTestimonials,
  pickDesign,
} from "../app/(site)/sections";

/**
 * Renders the ordered segments of a CMS page. HTML segments output sanitized
 * HTML (sanitized server-side on save). "section" segments reuse the same
 * data-driven renderers as the home page so any page can mix built-in sections
 * and custom HTML.
 */
export default async function PageSegments({ segments }: { segments: PageSegmentItem[] }) {
  const visible = (segments || []).filter((s) => s.visible !== false);
  const needsData = visible.some((s) => s.type === "section");

  const [s, facilities, programs, gallery, testimonials] = needsData
    ? await Promise.all([
        getSiteSettings(),
        getFacilities(),
        getPrograms(),
        getGallery(),
        getTestimonials(),
      ])
    : [null, [], [], [], []];

  // Resolve any embedded forms up-front (server-side) keyed by slug.
  const formSlugs = Array.from(
    new Set(
      visible
        .filter((seg) => seg.type === "form" && seg.formSlug)
        .map((seg) => seg.formSlug as string)
    )
  );
  const formEntries = await Promise.all(
    formSlugs.map(async (slug) => [slug, await getFormBySlug(slug)] as const)
  );
  const formMap = new Map<string, PublicFormData | null>(formEntries);

  const renderSection = (key: string) => {
    switch (key) {
      case "hero":
        return (
          <HeroBanner
            schoolName={s?.schoolName ?? ""}
            images={
              s?.bannerImages && s.bannerImages.length > 0
                ? s.bannerImages
                : ["/brand/banner-1.png", "/brand/banner-2.png"]
            }
          />
        );
      case "stats": {
        if (!s) return null;
        const stats = [
          { label: "Students", value: s.statStudents },
          { label: "Teachers", value: s.statTeachers },
          { label: "Years of Excellence", value: s.statYears },
          { label: "Awards", value: s.statAwards },
        ].filter((st) => st.value);
        if (stats.length === 0) return null;
        return (
          <section className="border-b border-black/5 bg-white">
            <div className="container-page grid grid-cols-2 gap-6 py-8 md:grid-cols-4 md:py-10">
              {stats.map((st) => (
                <div key={st.label} className="text-center">
                  <div className="font-display text-3xl font-bold text-brand md:text-4xl">{st.value}</div>
                  <div className="mt-1 text-sm text-black/60">{st.label}</div>
                </div>
              ))}
            </div>
          </section>
        );
      }
      case "about":
        return s ? renderAbout(s, pickDesign(s, "about")) : null;
      case "facilities":
        return s ? renderFacilities(facilities, pickDesign(s, "facilities")) : null;
      case "programs":
        return s ? renderPrograms(programs, pickDesign(s, "programs")) : null;
      case "gallery":
        return s ? renderGallery(gallery, pickDesign(s, "gallery")) : null;
      case "testimonials":
        return s ? renderTestimonials(testimonials, pickDesign(s, "testimonials")) : null;
      case "contact":
        return s ? renderAbout(s, "design3") : null;
      case "cta":
        return (
          <section className="bg-brand text-white">
            <div className="container-page flex flex-col items-center gap-4 py-12 text-center md:py-16">
              <h2 className="font-display text-2xl font-bold md:text-3xl">Admissions Open</h2>
              <p className="max-w-xl text-white/80">Join our community and begin your journey with us.</p>
            </div>
          </section>
        );
      default:
        return null;
    }
  };

  return (
    <>
      {visible.map((seg) => {
        if (seg.type === "section") {
          return <div key={seg.id}>{renderSection(seg.sectionKey || "")}</div>;
        }
        if (seg.type === "form") {
          const form = seg.formSlug ? formMap.get(seg.formSlug) : null;
          if (!form) return null;
          return (
            <section key={seg.id} className="section">
              <div className="container-page">
                <div className="mx-auto max-w-2xl">
                  {(seg.title || form.title) ? (
                    <h2 className="mb-2 text-center font-display text-2xl font-bold text-brand md:text-3xl">
                      {seg.title || form.title}
                    </h2>
                  ) : null}
                  {form.description ? (
                    <p className="mb-6 text-center text-ink/65">{form.description}</p>
                  ) : null}
                  <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm md:p-8">
                    <PublicForm
                      slug={form.slug}
                      fields={form.fields}
                      submitButtonText={form.submitButtonText}
                      successMessage={form.successMessage}
                    />
                  </div>
                </div>
              </div>
            </section>
          );
        }
        return (
          <section key={seg.id} className="section">
            <div className="container-page">
              {seg.title ? (
                <h2 className="mb-6 text-center font-display text-2xl font-bold text-brand md:text-3xl">
                  {seg.title}
                </h2>
              ) : null}
              <article
                className="prose prose-lg mx-auto max-w-3xl prose-headings:font-display prose-a:text-brand"
                // Sanitized server-side on save (api sanitize-html).
                dangerouslySetInnerHTML={{ __html: seg.html || "" }}
              />
            </div>
          </section>
        );
      })}
    </>
  );
}
