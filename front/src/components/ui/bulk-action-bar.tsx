import React from 'react';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

/**
 * Bulk-action toolbar shown above a listing when one or more rows are selected.
 * Matches the DataTable structured-mode selection bar so hand-rolled tables and
 * card lists get a consistent bulk-action UX. Pass bulk buttons as children.
 */
export const BulkActionBar = ({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children?: React.ReactNode;
}) => {
  if (count === 0) return null;
  return (
    <div className="sticky top-14 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-background px-3 py-2 shadow-md">
      <span className="text-sm font-medium">{count} selected</span>
      <div className="flex items-center gap-2">
        {children}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground"
          onClick={onClear}
        >
          <X className="mr-1 h-3 w-3" /> Clear
        </Button>
      </div>
    </div>
  );
};

export default BulkActionBar;
