import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type StatTone =
  | 'blue'
  | 'purple'
  | 'orange'
  | 'green'
  | 'yellow'
  | 'red'
  | 'indigo'
  | 'pink'
  | 'gray';

const TONE_STYLES: Record<StatTone, string> = {
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
  purple: 'bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400',
  orange: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
  green: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
  yellow: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
  red: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400',
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
  pink: 'bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400',
  gray: 'bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-400',
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  tone?: StatTone;
  /** Optional small line below the value, e.g. "12 transactions". */
  sub?: ReactNode;
  className?: string;
}

/**
 * Stat card matching the reference design:
 * muted label top-left, pastel icon chip top-right, big bold value below.
 */
export const StatCard = ({ label, value, icon: Icon, tone = 'gray', sub, className }: StatCardProps) => (
  <Card
    className={cn(
      'rounded-xl border bg-card p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
      className
    )}
  >
    <div className="flex items-start justify-between gap-2">
      <p className="truncate text-sm font-medium text-muted-foreground">{label}</p>
      {Icon && (
        <span className={cn('flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg', TONE_STYLES[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      )}
    </div>
    <div className="mt-2 text-2xl font-bold tracking-tight text-foreground">{value}</div>
    {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
  </Card>
);

interface StatGridProps {
  children: ReactNode;
  /** Max columns on large screens. Defaults to 4. */
  columns?: 2 | 3 | 4 | 5 | 6;
  className?: string;
}

const COLUMN_CLASSES: Record<NonNullable<StatGridProps['columns']>, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
};

/** Responsive grid wrapper for StatCard rows. */
export const StatGrid = ({ children, columns = 4, className }: StatGridProps) => (
  <div className={cn('grid animate-fade-slide-up gap-4', COLUMN_CLASSES[columns], className)}>{children}</div>
);
