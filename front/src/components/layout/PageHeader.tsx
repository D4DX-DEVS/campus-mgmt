import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  /** Main page title. Use Title Case (e.g. "Staff Management"). */
  title: string;
  /** Optional short description shown beneath the title. */
  subtitle?: ReactNode;
  /** Optional icon rendered to the left of the title. */
  icon?: LucideIcon;
  /** Action buttons / controls, rendered right-aligned on the same row. */
  children?: ReactNode;
  /** Extra classes for the wrapper. */
  className?: string;
}

/**
 * Standard page header used across all admin pages.
 *
 * Locks one consistent typography + layout standard:
 *   - Title:    text-2xl font-bold tracking-tight
 *   - Subtitle: text-sm text-muted-foreground
 *   - Title and actions sit on one responsive row (stacks on small screens).
 *
 * Usage:
 *   <PageHeader title="Staff Management" subtitle="Manage staff records" icon={UserCog}>
 *     <Button>Add Staff</Button>
 *   </PageHeader>
 */
export const PageHeader = ({
  title,
  subtitle,
  icon: Icon,
  children,
  className,
}: PageHeaderProps) => {
  return (
    <div
      className={cn(
        'flex animate-fade-slide-up flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && (
            <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>
          )}
        </div>
      </div>
      {children && (
        <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
          {children}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
