import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero";
import PageSegments from "@/components/PageSegments";
import { getSystemPage } from "@/lib/data";

/**
 * Wraps a built-in page (About, Facilities, …) so the admin's edits to it are
 * honoured: a hidden page is not served, and extra segments are shown around
 * the page's own content, in the order chosen.
 */
export default async function SystemPage({
  slug,
  children,
}: {
  slug: string;
  children: React.ReactNode;
}) {
  const page = await getSystemPage(slug);
  if (page && !page.published) notFound();
  if (!page || page.segments.length === 0) return <>{children}</>;

  const isOwn = (s: { type: string; sectionKey?: string }) =>
    s.type === "section" && s.sectionKey === slug;

  return (
    <>
      {!page.segments.some(isOwn) && <PageHero title={page.title} />}
      {page.segments.map((s) =>
        isOwn(s) ? <div key={s.id}>{children}</div> : <PageSegments key={s.id} segments={[s]} />
      )}
    </>
  );
}
