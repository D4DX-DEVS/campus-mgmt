import type { ReactNode } from 'react';

/**
 * Uniform Design Studio page layout: controls column on the left, live
 * preview (sticky) on the right. Keeps every maker visually consistent.
 */
export function MakerShell({
  title,
  description,
  controls,
  preview,
}: {
  title?: string;
  description?: string;
  controls: ReactNode;
  preview: ReactNode;
}) {
  return (
    <div>
      {(title || description) && (
        <header className="mb-6">
          {title && <h1 className="font-display text-2xl text-brand">{title}</h1>}
          {description && <p className="mt-1 text-sm text-ink/55">{description}</p>}
        </header>
      )}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,440px)_1fr] lg:items-start">
        <div className="space-y-6">{controls}</div>
        {preview}
      </div>
    </div>
  );
}

/** Card section used inside the editor panel drawer. */
export function MakerSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink/80">{title}</h2>
      {hint && <p className="mt-1 text-xs leading-relaxed text-ink/45">{hint}</p>}
      {children}
    </section>
  );
}

/** Shared input class used across maker forms. */
export const makerInputCls =
  'w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none transition placeholder:text-ink/30 focus:border-brand focus:ring-2 focus:ring-brand/15';

/** Primary full-width action button (download etc.). */
export function MakerPrimaryButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
    >
      {children}
    </button>
  );
}
