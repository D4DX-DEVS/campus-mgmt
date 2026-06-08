import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import SafeImage from "@/components/SafeImage";
import Pagination from "@/components/Pagination";
import { getProgramsPage, PROGRAMS_PAGE_SIZE, type ProgramsWhen } from "@/lib/data";

export const metadata: Metadata = {
  title: "Upcoming Programs",
  description:
    "Stay updated with upcoming programs and events at Zenithia Global School — academic, cultural and co-curricular activities throughout the year.",
  alternates: { canonical: "/programs" },
  openGraph: {
    title: "Programs & Events — Zenithia Global School",
    description:
      "Upcoming academic, cultural and co-curricular programs and events at Zenithia.",
    url: "/programs",
    type: "website",
  },
};

function formatDate(d: Date | null) {
  if (!d) return null;
  return new Date(d).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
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

  const tabHref = (id: ProgramsWhen) =>
    id === "all" ? "/programs" : `/programs?when=${id}`;

  return (
    <>
      <PageHero
        eyebrow="Programs & Events"
        title="Upcoming programs at Zenithia"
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
              <div className="grid gap-8 lg:grid-cols-2">
                {programs.map((p) => (
                  <article
                    key={p.id}
                    className="overflow-hidden rounded-3xl border border-black/5 bg-white shadow-sm"
                  >
                    <div className="relative aspect-[16/9]">
                      <SafeImage
                        src={p.imageUrl}
                        alt={p.title}
                        fill
                        className="object-cover"
                        sizes="(max-width: 1024px) 100vw, 50vw"
                      />
                      {formatDate(p.date) && (
                        <span className="absolute left-4 top-4 rounded-full bg-brand px-4 py-1.5 text-xs font-semibold text-white">
                          {formatDate(p.date)}
                        </span>
                      )}
                    </div>
                    <div className="p-6">
                      <h2 className="font-display text-xl font-bold text-ink">
                        {p.title}
                      </h2>
                      {p.location && (
                        <p className="mt-1 text-sm font-medium text-brand">
                          📍 {p.location}
                        </p>
                      )}
                      <p className="mt-3 text-sm text-ink/65">{p.description}</p>
                    </div>
                  </article>
                ))}
              </div>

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
    </>
  );
}
