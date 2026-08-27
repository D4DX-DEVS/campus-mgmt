import { useState, useMemo, useId } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DatePicker, DateRangePicker } from '@/components/ui/date-picker';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Search, SlidersHorizontal, X, ArrowUp, ArrowDown, ChevronsUpDown, Columns3 } from 'lucide-react';
import { ExportButton } from '@/components/ui/export-button';
import { FilterOption, FilterValues } from '@/components/ui/data-filters';
import { EnhancedPagination } from '@/components/ui/enhanced-pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Column definition for the structured table mode.
 * Provide `columns` (and optionally `selection`) to let DataTable render the
 * table itself with sorting, column visibility and row selection built in.
 * Omit `columns` and pass `children` for the legacy free-form mode.
 */
export interface DataTableColumn<T = any> {
  key: string;
  header: React.ReactNode;
  cell: (row: T, index: number) => React.ReactNode;
  /** Presence makes the column sortable (client-side, current page). */
  sortValue?: (row: T) => string | number | null | undefined;
  align?: 'left' | 'right' | 'center';
  /** Set false to pin the column (excluded from the Columns menu). Default true. */
  hideable?: boolean;
  defaultHidden?: boolean;
  headerClassName?: string;
  cellClassName?: string;
}

export interface DataTableSelection<T = any> {
  rowKey: (row: T) => string;
  selectedKeys: string[];
  onChange: (keys: string[]) => void;
  /** Rendered in the bulk bar when at least one row is selected. */
  bulkActions?: (selectedKeys: string[]) => React.ReactNode;
}

interface DataTableProps {
  title?: string;
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  filters?: FilterOption[];
  filterValues?: FilterValues;
  onFilterChange?: (values: FilterValues) => void;
  onFilterReset?: () => void;
  exportConfig?: {
    filename: string;
    columns: any[];
    fetchAllData?: () => Promise<any[]>;
  };
  pagination?: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange?: (itemsPerPage: number) => void;
    /** Render only Previous/Next controls — no page numbers, no items-per-page selector. */
    simple?: boolean;
  };
  data: any[];
  isLoading?: boolean;
  error?: any;
  emptyState?: {
    icon?: React.ReactNode;
    message: string;
  };
  /** Structured table mode: DataTable renders the table with sort/visibility/selection. */
  columns?: DataTableColumn[];
  selection?: DataTableSelection;
  /** Legacy free-form mode: page renders its own table markup. */
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

type SortState = { key: string; dir: 'asc' | 'desc' } | null;

/** Select filters with at most this many options render as pill chips. */
const CHIP_OPTION_LIMIT = 4;

export const DataTable = ({
  title,
  searchPlaceholder = "Search...",
  searchValue,
  onSearchChange,
  filters = [],
  filterValues = {},
  onFilterChange,
  onFilterReset,
  exportConfig,
  pagination,
  data,
  isLoading,
  error,
  emptyState,
  columns,
  selection,
  children,
  actions
}: DataTableProps) => {
  const instanceId = useId();
  const searchFieldId = `${instanceId}-search`;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState<SortState>(null);
  const [hiddenColumns, setHiddenColumns] = useState<string[]>(
    () => (columns ?? []).filter((c) => c.defaultHidden).map((c) => c.key)
  );

  const activeFiltersCount = useMemo(() => {
    return Object.values(filterValues).filter(value =>
      value !== '' && value !== null && value !== undefined
    ).length;
  }, [filterValues]);

  const hasActiveFilters = activeFiltersCount > 0;
  const hasFilters = filters.length > 0 && !!onFilterChange && !!onFilterReset;
  const showFilterBar = hasFilters && (filtersOpen || hasActiveFilters);

  const visibleColumns = useMemo(
    () => (columns ?? []).filter((c) => !hiddenColumns.includes(c.key)),
    [columns, hiddenColumns]
  );

  const sortedData = useMemo(() => {
    if (!columns || !sort) return data;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return data;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...data].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [columns, data, sort]);

  const toggleSort = (key: string) => {
    setSort((prev) => {
      if (prev?.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return null;
    });
  };

  const allKeys = useMemo(
    () => (selection ? sortedData.map((row) => selection.rowKey(row)) : []),
    [selection, sortedData]
  );
  const selectedOnPage = selection ? allKeys.filter((k) => selection.selectedKeys.includes(k)) : [];
  const allSelected = selection ? allKeys.length > 0 && selectedOnPage.length === allKeys.length : false;

  const toggleSelectAll = () => {
    if (!selection) return;
    if (allSelected) {
      selection.onChange(selection.selectedKeys.filter((k) => !allKeys.includes(k)));
    } else {
      selection.onChange([...new Set([...selection.selectedKeys, ...allKeys])]);
    }
  };

  const toggleSelectRow = (key: string) => {
    if (!selection) return;
    selection.onChange(
      selection.selectedKeys.includes(key)
        ? selection.selectedKeys.filter((k) => k !== key)
        : [...selection.selectedKeys, key]
    );
  };

  const setFilter = (key: string, value: any) => {
    if (!onFilterChange) return;
    const processedValue = value === '__all__' ? '' : value;
    onFilterChange({ ...filterValues, [key]: processedValue });
  };

  const renderChipFilter = (filter: FilterOption) => {
    const current = filterValues[filter.key] ?? '';
    return (
      <div key={filter.key} className="flex flex-wrap items-center gap-1.5" role="group" aria-label={filter.label}>
        <button
          type="button"
          aria-label={`All ${filter.label}`}
          aria-pressed={current === ''}
          onClick={() => setFilter(filter.key, '')}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            current === ''
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card text-foreground hover:bg-muted'
          )}
        >
          All
        </button>
        {filter.options?.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={current === option.value}
            onClick={() => setFilter(filter.key, option.value)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              current === option.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:bg-muted'
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    );
  };

  const renderControlFilter = (filter: FilterOption) => {
    const value = filterValues[filter.key] || '';
    const filterId = `${instanceId}-filter-${filter.key}`;
    switch (filter.type) {
      case 'select':
        return (
          <div key={filter.key} className="flex items-center gap-2">
            <Label htmlFor={filterId} className="sr-only">{filter.label}</Label>
            <Select
              value={value || '__all__'}
              onValueChange={(val) => setFilter(filter.key, val)}
            >
              <SelectTrigger id={filterId} name={filter.key} className="h-8 w-auto min-w-[10rem] rounded-full bg-card text-xs">
                <SelectValue placeholder={filter.placeholder || `All ${filter.label}`} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{`All ${filter.label}`}</SelectItem>
                {filter.options?.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      case 'date':
        return (
          <div key={filter.key} className="w-44" role="group" aria-label={filter.label}>
            <DatePicker
              value={value}
              onChange={(val) => setFilter(filter.key, val)}
              placeholder={filter.placeholder || filter.label}
            />
          </div>
        );
      case 'dateRange':
        return (
          <div key={filter.key} role="group" aria-label={filter.label}>
            <DateRangePicker
              fromValue={filterValues[`${filter.key}_from`] || ''}
              toValue={filterValues[`${filter.key}_to`] || ''}
              onFromChange={(val) => setFilter(`${filter.key}_from`, val)}
              onToChange={(val) => setFilter(`${filter.key}_to`, val)}
            />
          </div>
        );
      case 'number':
        return (
          <div key={filter.key}>
            <Label htmlFor={filterId} className="sr-only">{filter.label}</Label>
            <Input
              id={filterId}
              name={filter.key}
              type="number"
              autoComplete="off"
              placeholder={filter.placeholder || filter.label}
              value={value}
              onChange={(e) => setFilter(filter.key, e.target.value)}
              className="h-8 w-32 rounded-full bg-card text-xs"
            />
          </div>
        );
      case 'text':
      default:
        return (
          <div key={filter.key}>
            <Label htmlFor={filterId} className="sr-only">{filter.label}</Label>
            <Input
              id={filterId}
              name={filter.key}
              type="text"
              autoComplete="off"
              placeholder={filter.placeholder || filter.label}
              value={value}
              onChange={(e) => setFilter(filter.key, e.target.value)}
              className="h-8 w-40 rounded-full bg-card text-xs"
            />
          </div>
        );
    }
  };

  const chipFilters = filters.filter(
    (f) => f.type === 'select' && (f.options?.length || 0) > 0 && (f.options?.length || 0) <= CHIP_OPTION_LIMIT
  );
  const controlFilters = filters.filter((f) => !chipFilters.includes(f));

  const renderStructuredTable = () => {
    if (!columns) return null;
    const alignClass = (align?: 'left' | 'right' | 'center') =>
      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

    return (
      <div className="overflow-x-auto">
        {selection && selection.selectedKeys.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
            <span className="text-sm font-medium">
              {selection.selectedKeys.length} selected
            </span>
            <div className="flex items-center gap-2">
              {selection.bulkActions?.(selection.selectedKeys)}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => selection.onChange([])}
              >
                <X className="mr-1 h-3 w-3" /> Clear
              </Button>
            </div>
          </div>
        )}
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b bg-muted/50">
              {selection && (
                <th className="w-10 p-3">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleSelectAll}
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {visibleColumns.map((col) => {
                const sortable = !!col.sortValue;
                const active = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('p-3 font-semibold', alignClass(col.align), col.headerClassName)}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-foreground',
                          active ? 'text-foreground' : 'text-foreground/90'
                        )}
                      >
                        {col.header}
                        {active ? (
                          sort!.dir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground/60" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedData.map((row, index) => {
              const key = selection ? selection.rowKey(row) : String(index);
              const isSelected = selection ? selection.selectedKeys.includes(key) : false;
              return (
                <tr
                  key={key}
                  data-state={isSelected ? 'selected' : undefined}
                  className={cn('border-b transition-colors hover:bg-muted/30', isSelected && 'bg-primary/5')}
                >
                  {selection && (
                    <td className="w-10 p-3">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectRow(key)}
                        aria-label="Select row"
                      />
                    </td>
                  )}
                  {visibleColumns.map((col) => (
                    <td key={col.key} className={cn('p-3', alignClass(col.align), col.cellClassName)}>
                      {col.cell(row, index)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <Card className="min-w-0 rounded-xl shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex flex-col gap-3">
          {title && <h2 className="text-lg font-semibold tracking-tight">{title}</h2>}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {(searchOpen || searchValue) && (
              <div className="relative flex-1 min-w-0">
                <label htmlFor={searchFieldId} className="sr-only">{searchPlaceholder}</label>
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={searchFieldId}
                  name="search"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  placeholder={searchPlaceholder}
                  value={searchValue}
                  onChange={e => onSearchChange(e.target.value)}
                  onBlur={() => { if (!searchValue) setSearchOpen(false); }}
                  className="rounded-lg pl-10 pr-9"
                />
                {searchValue && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => { onSearchChange(''); setSearchOpen(false); }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            <div className={cn('flex flex-shrink-0 items-center gap-2', !(searchOpen || searchValue) && 'ml-auto')}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Toggle search"
                onClick={() => setSearchOpen((open) => !open)}
                className={cn(
                  'h-10 w-10 rounded-lg',
                  (searchOpen || searchValue) && 'border-primary/50 bg-accent text-accent-foreground'
                )}
              >
                <Search className="h-4 w-4" />
              </Button>

              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Toggle filters"
                  onClick={() => setFiltersOpen((open) => !open)}
                  className={cn(
                    'relative h-10 w-10 rounded-lg',
                    (filtersOpen || hasActiveFilters) && 'border-primary/50 bg-accent text-accent-foreground'
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  {hasActiveFilters && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                      {activeFiltersCount}
                    </span>
                  )}
                </Button>
              )}

              {exportConfig && (
                <ExportButton
                  data={data}
                  columns={exportConfig.columns}
                  filename={exportConfig.filename}
                  disabled={isLoading}
                  fetchAllData={exportConfig.fetchAllData}
                />
              )}

              {columns && columns.some((c) => c.hideable !== false) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Toggle columns"
                      className="h-10 w-10 rounded-lg"
                    >
                      <Columns3 className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {columns
                      .filter((c) => c.hideable !== false)
                      .map((col) => (
                        <DropdownMenuCheckboxItem
                          key={col.key}
                          checked={!hiddenColumns.includes(col.key)}
                          onCheckedChange={(checked) =>
                            setHiddenColumns((prev) =>
                              checked ? prev.filter((k) => k !== col.key) : [...prev, col.key]
                            )
                          }
                        >
                          {typeof col.header === 'string' ? col.header : col.key}
                        </DropdownMenuCheckboxItem>
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {actions}
            </div>
          </div>

          {showFilterBar && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2.5" role="region" aria-label="Filters">
              {chipFilters.map(renderChipFilter)}
              {controlFilters.map(renderControlFilter)}
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onFilterReset}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  <X className="mr-1 h-3 w-3" /> Reset
                </Button>
              )}
            </div>
          )}
        </div>
      </CardHeader>
      
      <CardContent>
        {error ? (
          <div className="text-center py-12">
            <p className="text-destructive mb-4">Failed to load data</p>
            <p className="text-sm text-muted-foreground">
              {error?.response?.data?.message || error?.message || 'Unknown error occurred'}
            </p>
          </div>
        ) : isLoading ? (
          <div role="status" aria-label="Loading data" className="space-y-3 py-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-4 w-1/5" />
                <Skeleton className="h-4 w-1/6" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
            <span className="sr-only">Loading...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="text-center py-14">
            {emptyState?.icon && <div className="mb-3 flex justify-center">{emptyState.icon}</div>}
            <p className="text-muted-foreground">{emptyState?.message || 'No data found'}</p>
            {hasActiveFilters && (
              <p className="text-sm text-muted-foreground mt-2">
                Try adjusting your filters or search terms
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {columns ? renderStructuredTable() : children}
            
            {pagination && pagination.totalPages > 1 && (
              <EnhancedPagination
                currentPage={pagination.currentPage}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                itemsPerPage={pagination.itemsPerPage}
                onPageChange={pagination.onPageChange}
                onItemsPerPageChange={pagination.onItemsPerPageChange}
                simple={pagination.simple}
                className="mt-6"
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};