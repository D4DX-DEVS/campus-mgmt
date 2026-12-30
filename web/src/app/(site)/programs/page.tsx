import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import SystemPage from "@/components/SystemPage";
import Pagination from "@/components/Pagination";
import { getProgramsPage, getSiteSettings, PROGRAMS_PAGE_SIZE, type ProgramsWhen } from "@/lib/data";
import { renderProgramsPage, pickPageDesign } from "../sections";

export async function generateMetadata(): Promise<Metadata> {
  const { schoolName } = await getSiteSettings();
  return {
    title: "Upcoming Programs",
    description:
      `Stay updated with upcoming programs and events at ${schoolName} — academic, cultural and co-curricular activities throughout the year.`,
    alternates: { canonical: "/programs" },
    openGraph: {
      title: `Programs & Events — ${schoolName}`,
      description:
        `Upcoming academic, cultural and co-curricular programs and events at ${schoolName}.`,
      url: "/programs",
      type: "website",
    },
  };
}

const WHEN_TABS: { id: ProgramsWhen; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
];

export default async function ProgramsPage({
  searchParams,
}: {
  searchParams?: { page?: string; when?: string };
}) {
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);
  const when: ProgramsWhen =
    searchParams?.when === "upcoming" || searchParams?.when === "past"
      ? searchParams.when
      : "all";

  const { items: programs, total, totalPages, pageSize } =
    await getProgramsPage(page, PROGRAMS_PAGE_SIZE, when);
  const settings = await getSiteSettings();
  const design = pickPageDesign(settings, "programs");

  const tabHref = (id: ProgramsWhen) =>
    id === "all" ? "/programs" : `/programs?when=${id}`;

  return (
    <SystemPage slug="programs">
      <PageHero
        eyebrow="Programs & Events"
        title={`Upcoming programs at ${settings.schoolName}`}
        subtitle="Stay updated with our events, activities and celebrations throughout the academic year."
      />

      <section className="section">
        <div className="container-page">
          <div className="mb-8 flex flex-wrap justify-center gap-2">
            {WHEN_TABS.map((t) => (
              <Link
                key={t.id}
                href={tabHref(t.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  when === t.id
                    ? "bg-brand text-white"
                    : "border border-black/10 text-ink/70 hover:bg-black/5"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </div>

          {total === 0 ? (
            <p className="text-center text-ink/60">
              No programs have been announced yet. Please check back soon.
            </p>
          ) : (
            <>
              {renderProgramsPage(programs, design)}

              <Pagination
                basePath="/programs"
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                params={when === "all" ? {} : { when }}
              />
            </>
          )}
        </div>
      </section>
    </SystemPage>
  );
}
