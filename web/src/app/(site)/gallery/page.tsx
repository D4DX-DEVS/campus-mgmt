import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import SystemPage from "@/components/SystemPage";
import GalleryGrid from "@/components/GalleryGrid";
import Pagination from "@/components/Pagination";
import { getGalleryPage, getGalleryCategories, getSiteSettings, GALLERY_PAGE_SIZE } from "@/lib/data";
import { pickPageDesign } from "../sections";

export async function generateMetadata(): Promise<Metadata> {
  const { schoolName } = await getSiteSettings();
  return {
    title: "Gallery",
    description:
      `A glimpse of life at ${schoolName} — events, activities and memorable moments from our vibrant campus community.`,
    alternates: { canonical: "/gallery" },
    openGraph: {
      title: `Gallery — ${schoolName}`,
      description: `Events, activities and memorable moments from life at ${schoolName}.`,
      url: "/gallery",
      type: "website",
    },
  };
}

export default async function GalleryPage({
  searchParams,
}: {
  searchParams?: { page?: string; category?: string };
}) {
  const page = Math.max(1, parseInt(searchParams?.page ?? "1", 10) || 1);
  const categories = await getGalleryCategories();
  const activeCategory =
    searchParams?.category && categories.includes(searchParams.category)
      ? searchParams.category
      : null;

  const { items, total, totalPages, pageSize } = await getGalleryPage(
    page,
    GALLERY_PAGE_SIZE,
    activeCategory
  );
  const settings = await getSiteSettings();
  const galleryDesign = pickPageDesign(settings, "gallery");

  const catHref = (c: string | null) =>
    c ? `/gallery?category=${encodeURIComponent(c)}` : "/gallery";

  return (
    <SystemPage slug="gallery">
      <PageHero
        eyebrow="Gallery"
        title={`Moments from life at ${settings.schoolName}`}
        subtitle="A glimpse into our classrooms, campus, events and the everyday joy of learning."
      />

      <section className="section">
        <div className="container-page">
          {categories.length > 0 && (
            <div className="mb-8 flex flex-wrap justify-center gap-2">
              <Link
                href={catHref(null)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  activeCategory === null
                    ? "bg-brand text-white"
                    : "border border-black/10 text-ink/70 hover:bg-black/5"
                }`}
              >
                All
              </Link>
              {categories.map((c) => (
                <Link
                  key={c}
                  href={catHref(c)}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                    activeCategory === c
                      ? "bg-brand text-white"
                      : "border border-black/10 text-ink/70 hover:bg-black/5"
                  }`}
                >
                  {c}
                </Link>
              ))}
            </div>
          )}

          {total === 0 ? (
            <p className="text-center text-ink/60">
              Photos will be added soon. Please check back later.
            </p>
          ) : (
            <>
              <GalleryGrid
                layout={galleryDesign}
                items={items.map((i) => ({
                  id: i.id,
                  title: i.title,
                  category: i.category,
                  imageUrl: i.imageUrl,
                }))}
              />

              <Pagination
                basePath="/gallery"
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                params={activeCategory ? { category: activeCategory } : {}}
              />
            </>
          )}
        </div>
      </section>
    </SystemPage>
  );
}
