import { cn } from '@/lib/utils';
import type { StatTone } from '@/components/common/StatCard';

const TONE_STYLES: Record<StatTone, string> = {
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-400/30',
  purple: 'bg-purple-50 text-purple-700 ring-purple-600/20 dark:bg-purple-500/10 dark:text-purple-300 dark:ring-purple-400/30',
  orange: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-400/30',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/30',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/30',
  red: 'bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/30',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-500/10 dark:text-indigo-300 dark:ring-indigo-400/30',
  pink: 'bg-pink-50 text-pink-700 ring-pink-600/20 dark:bg-pink-500/10 dark:text-pink-300 dark:ring-pink-400/30',
  gray: 'bg-slate-100 text-slate-700 ring-slate-600/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/30',
};

const DOT_STYLES: Record<StatTone, string> = {
  blue: 'bg-blue-500',
  purple: 'bg-purple-500',
  orange: 'bg-orange-500',
  green: 'bg-emerald-500',
  yellow: 'bg-amber-500',
  red: 'bg-red-500',
  indigo: 'bg-indigo-500',
  pink: 'bg-pink-500',
  gray: 'bg-slate-400',
};

/** Common status → tone mapping so all pages render statuses consistently. */
export const STATUS_TONES: Record<string, StatTone> = {
  active: 'green',
  inactive: 'gray',
  pending: 'yellow',
  approved: 'green',
  rejected: 'red',
  paid: 'green',
  unpaid: 'red',
  partial: 'yellow',
  overdue: 'red',
  draft: 'gray',
  sent: 'green',
  published: 'green',
  archived: 'gray',
  open: 'blue',
  closed: 'gray',
  completed: 'green',
  cancelled: 'red',
  'in progress': 'blue',
  suspended: 'red',
  promoted: 'blue',
  graduated: 'purple',
  present: 'green',
  absent: 'red',
  late: 'yellow',
  'half day': 'orange',
  current: 'green',
  converted: 'green',
  new: 'blue',
  contacted: 'yellow',
  qualified: 'purple',
  spam: 'gray',
  issued: 'blue',
  returned: 'green',
};

interface StatusChipProps {
  /** Status text (e.g. "pending"). Used for tone lookup when `tone` not given. */
  status: string;
  /** Override display label; defaults to capitalized status. */
  label?: string;
  tone?: StatTone;
  className?: string;
}

/** Pastel pill with a leading dot, matching the reference status badges. */
export const StatusChip = ({ status, label, tone, className }: StatusChipProps) => {
  const resolvedTone = tone || STATUS_TONES[status?.toLowerCase?.() || ''] || 'gray';
  const display = label || (status ? status.charAt(0).toUpperCase() + status.slice(1) : '');
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        TONE_STYLES[resolvedTone],
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', DOT_STYLES[resolvedTone])} />
      {display}
    </span>
  );
};
