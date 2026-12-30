import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import SystemPage from "@/components/SystemPage";
import Pagination from "@/components/Pagination";
import { getFacilitiesPage, getSiteSettings, FACILITIES_PAGE_SIZE } from "@/lib/data";
import { renderFacilitiesPage, pickPageDesign } from "../sections";

export async function generateMetadata(): Promise<Metadata> {
  const { schoolName } = await getSiteSettings();
  return {
    title: "Facilities",
    description:
      `Explore the modern, safe and well-equipped facilities at ${schoolName} — inspiring spaces designed for learning, play and holistic growth.`,
    alternates: { canonical: "/facilities" },
    openGraph: {
      title: `Facilities at ${schoolName}`,
      description:
        "Safe, well-equipped and inspiring spaces that help every student learn, play and grow.",
      url: "/facilities",
      type: "website",
    },
  };
}

export default async function FacilitiesPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);
  const [{ items: facilities, total, totalPages, pageSize }, settings] =
    await Promise.all([
      getFacilitiesPage(page, FACILITIES_PAGE_SIZE),
      getSiteSettings(),
    ]);
  const design = pickPageDesign(settings, "facilities");

  return (
    <SystemPage slug="facilities">
      <PageHero
        eyebrow="Campus"
        title="Facilities designed for modern learning"
        subtitle="Safe, well-equipped and inspiring spaces that help every student learn, play and grow."
      />

      <section className="section">
        <div className="container-page">
          {total === 0 ? (
            <p className="text-center text-ink/60">
              Facilities will be added soon.
            </p>
          ) : (
            <>
              {renderFacilitiesPage(facilities, design)}

              <Pagination
                basePath="/facilities"
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
              />
            </>
          )}

          <div className="mt-14 text-center">
            <Link href="/contact" className="btn-primary">
              Schedule a campus visit
            </Link>
          </div>
        </div>
      </section>
    </SystemPage>
  );
}
