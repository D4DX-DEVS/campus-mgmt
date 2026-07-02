import Link from "next/link";

/**
 * Server-side pagination control (Prev / page numbers / Next + a results
 * count), mirroring the admin panel. Navigation is plain links that change the
 * `?page=` query param, so each page is generated on the server on demand
 * (lazy, page-by-page) — no client bundle, SEO-friendly. Any extra filter
 * params are preserved across navigation.
 */
export default function Pagination({
  basePath,
  page,
  pageSize,
  total,
  totalPages,
  params = {},
}: {
  basePath: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** Extra query params to preserve on every link (e.g. filters). */
  params?: Record<string, string>;
}) {
  if (total === 0) return null;

  const href = (p: number) => {
    const sp = new URLSearchParams(params);
    if (p > 1) sp.set("page", String(p));
    else sp.delete("page");
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  // Windowed page numbers around the current page.
  const windowSize = 5;
  let from = Math.max(1, page - Math.floor(windowSize / 2));
  const to = Math.min(totalPages, from + windowSize - 1);
  from = Math.max(1, to - windowSize + 1);
  const pages: number[] = [];
  for (let p = from; p <= to; p++) pages.push(p);

  const linkBase =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-3 text-sm font-medium transition";
  const idle = "border-black/10 text-ink/70 hover:bg-black/5";
  const disabled = "pointer-events-none border-black/5 text-ink/30";
  const current = "border-brand bg-brand text-white";

  return (
    <nav
      className="mt-12 flex flex-col items-center gap-4"
      aria-label="Pagination"
    >
      <p className="text-sm text-ink/60">
        Showing <span className="font-semibold text-ink">{start}</span>–
        <span className="font-semibold text-ink">{end}</span> of{" "}
        <span className="font-semibold text-ink">{total}</span>
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {page <= 1 ? (
          <span className={`${linkBase} ${disabled}`} aria-disabled="true">
            ‹ Prev
          </span>
        ) : (
          <Link href={href(page - 1)} className={`${linkBase} ${idle}`} rel="prev">
            ‹ Prev
          </Link>
        )}

        {from > 1 && (
          <>
            <Link href={href(1)} className={`${linkBase} ${idle}`}>
              1
            </Link>
            {from > 2 && <span className="px-1 text-ink/40">…</span>}
          </>
        )}

        {pages.map((p) => (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === page ? "page" : undefined}
            className={`${linkBase} ${p === page ? current : idle}`}
          >
            {p}
          </Link>
        ))}

        {to < totalPages && (
          <>
            {to < totalPages - 1 && <span className="px-1 text-ink/40">…</span>}
            <Link href={href(totalPages)} className={`${linkBase} ${idle}`}>
              {totalPages}
            </Link>
          </>
        )}

        {page >= totalPages ? (
          <span className={`${linkBase} ${disabled}`} aria-disabled="true">
            Next ›
          </span>
        ) : (
          <Link href={href(page + 1)} className={`${linkBase} ${idle}`} rel="next">
            Next ›
          </Link>
        )}
      </div>
    </nav>
  );
}
