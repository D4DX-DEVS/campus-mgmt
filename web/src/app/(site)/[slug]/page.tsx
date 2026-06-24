import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero";
import PageSegments from "@/components/PageSegments";
import { getPageBySlug } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const page = await getPageBySlug(params.slug);
  if (!page) return { title: "Not found" };
  return {
    title: page.title,
    alternates: { canonical: `/${page.slug}` },
  };
}

export default async function CustomPage({
  params,
}: {
  params: { slug: string };
}) {
  const page = await getPageBySlug(params.slug);
  if (!page) notFound();

  const hasSegments = Array.isArray(page.segments) && page.segments.length > 0;

  return (
    <>
      <PageHero title={page.title} />
      {hasSegments ? (
        <PageSegments segments={page.segments} />
      ) : (
        <section className="section">
          <div className="container-page">
            <article
              className="prose prose-lg mx-auto max-w-3xl prose-headings:font-display prose-a:text-brand"
              // Content is sanitized server-side on save (api sanitize-html).
              dangerouslySetInnerHTML={{ __html: page.content }}
            />
          </div>
        </section>
      )}
    </>
  );
}
