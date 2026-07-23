import { Check } from 'lucide-react';

export interface DesignOption<Id extends string | number = string | number> {
  id: Id;
  name: string;
  hint?: string;
  /** Optional swatch colours rendered as small chips. */
  swatch?: string[];
}

/**
 * Template/design selector grid shared by the makers (and reusable for
 * website section designs). Replaces the per-maker copy-pasted button grids.
 */
export function DesignPicker<Id extends string | number>({
  options,
  value,
  onChange,
  columns = 2,
}: {
  options: DesignOption<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  columns?: 1 | 2 | 3;
}) {
  const cols = columns === 3 ? 'grid-cols-3' : columns === 1 ? 'grid-cols-1' : 'grid-cols-2';
  return (
    <div className={`grid ${cols} gap-2`}>
      {options.map((d) => {
        const active = d.id === value;
        return (
          <button
            key={String(d.id)}
            type="button"
            onClick={() => onChange(d.id)}
            aria-pressed={active}
            className={`group relative rounded-xl border p-3 text-left transition-all ${
              active
                ? 'border-brand bg-brand/[0.05] shadow-[0_1px_3px_rgba(16,24,40,0.08)] ring-1 ring-brand/25'
                : 'border-black/10 bg-white hover:-translate-y-px hover:border-brand/30 hover:shadow-[0_2px_6px_rgba(16,24,40,0.07)]'
            }`}
          >
            {active && (
              <span className="absolute right-2 top-2 grid h-4 w-4 place-items-center rounded-full bg-brand text-white">
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
            )}
            <span className="flex items-center gap-2 pr-4">
              {d.swatch && d.swatch.length > 0 && (
                <span className="flex shrink-0 gap-1">
                  {d.swatch.slice(0, 3).map((c, i) => (
                    <span key={i} className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10" style={{ background: c }} />
                  ))}
                </span>
              )}
              <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
            </span>
            {d.hint && <span className="mt-0.5 block text-[11px] leading-snug text-ink/45">{d.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
