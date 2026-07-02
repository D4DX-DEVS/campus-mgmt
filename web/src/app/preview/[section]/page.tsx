import { notFound } from "next/navigation";
import { getPreviewBundle } from "@/lib/data";
import { getThemeVarsByCode, themeVarsToCss } from "@/lib/org";
import {
  renderAbout,
  renderFacilities,
  renderPrograms,
  renderGallery,
  renderTestimonials,
  renderFacilitiesPage,
  renderProgramsPage,
  renderGalleryPage,
  asDesign,
  type DesignId,
} from "../../(site)/sections";

// Live, isolated single-section preview used by the admin "Designs" tab iframes.
// Renders ONLY the requested section, with the chosen design variant, using the
// real (published) content of the org identified by ?org=<code>. Public website
// content only — no PII. Always rendered fresh.
export const dynamic = "force-dynamic";

const VALID = new Set(["about", "facilities", "programs", "gallery", "testimonials"]);
const HAS_PAGE = new Set(["facilities", "programs", "gallery"]);

export default async function SectionPreview({
  params,
  searchParams,
}: {
  params: { section: string };
  searchParams?: { design?: string; org?: string; context?: string };
}) {
  const section = params.section;
  if (!VALID.has(section)) notFound();

  const orgCode = searchParams?.org ?? "";
  const context = searchParams?.context === "page" ? "page" : "home";
  const design: DesignId = asDesign(section, searchParams?.design);

  const [bundle, themeVars] = await Promise.all([
    getPreviewBundle(orgCode),
    getThemeVarsByCode(orgCode),
  ]);

  if (!bundle) {
    return (
      <main className="flex min-h-[200px] items-center justify-center p-8 text-center text-sm text-ink/60">
        Preview unavailable — no content found for this organization.
      </main>
    );
  }

  const { settings, facilities, programs, gallery, testimonials } = bundle;

  const empty = (label: string) => (
    <main className="flex min-h-[200px] items-center justify-center p-8 text-center text-sm text-ink/60">
      No {label} yet. Add some to preview this design.
    </main>
  );

  let body: React.ReactNode;
  if (context === "page" && HAS_PAGE.has(section)) {
    const PageWrap = ({ children }: { children: React.ReactNode }) => (
      <section className="section">
        <div className="container-page">{children}</div>
      </section>
    );
    if (section === "facilities")
      body = facilities.length ? <PageWrap>{renderFacilitiesPage(facilities, design)}</PageWrap> : empty("facilities");
    else if (section === "programs")
      body = programs.length ? <PageWrap>{renderProgramsPage(programs, design)}</PageWrap> : empty("programs");
    else body = gallery.length ? <PageWrap>{renderGalleryPage(gallery, design)}</PageWrap> : empty("gallery");
  } else {
    if (section === "about") body = renderAbout(settings, design);
    else if (section === "facilities") body = facilities.length ? renderFacilities(facilities, design) : empty("facilities");
    else if (section === "programs") body = programs.length ? renderPrograms(programs, design) : empty("programs");
    else if (section === "gallery") body = gallery.length ? renderGallery(gallery, design) : empty("gallery");
    else body = testimonials.length ? renderTestimonials(testimonials, design) : empty("testimonials");
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: themeVarsToCss(themeVars) }} />
      <main className="bg-white">{body}</main>
    </>
  );
}
