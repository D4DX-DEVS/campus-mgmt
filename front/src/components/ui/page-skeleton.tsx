import { Skeleton } from '@/components/ui/skeleton';

/**
 * Standard full-page loading placeholder. Mirrors the common page shape —
 * a PageHeader (title + subtitle + action) followed by a card containing a
 * toolbar and a list of rows — so every page shows a consistent skeleton
 * while its data loads instead of a mix of spinners.
 *
 * Render inside <AppLayout> in a page's `isLoading` gate.
 */
export const PageSkeleton = ({ rows = 6 }: { rows?: number }) => {
  return (
    <div className="space-y-6" role="status" aria-label="Loading page">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-32 rounded-lg" />
      </div>

      {/* Card with toolbar + rows */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Skeleton className="h-10 w-full max-w-sm rounded-lg" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-10 w-10 rounded-lg" />
          </div>
        </div>
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-4 w-1/5" />
              <Skeleton className="h-4 w-1/6" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Loading...</span>
    </div>
  );
};

export default PageSkeleton;
