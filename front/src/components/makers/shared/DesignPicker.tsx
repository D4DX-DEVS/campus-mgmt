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
            className={`rounded-lg border px-3 py-2 text-left transition ${
              active ? 'border-brand bg-brand/5 ring-2 ring-brand/20' : 'border-black/15 hover:bg-black/5'
            }`}
          >
            <span className="flex items-center gap-2">
              {d.swatch && d.swatch.length > 0 && (
                <span className="flex shrink-0 gap-1">
                  {d.swatch.slice(0, 3).map((c, i) => (
                    <span key={i} className="h-4 w-4 rounded-sm ring-1 ring-black/10" style={{ background: c }} />
                  ))}
                </span>
              )}
              <span className="block text-sm font-semibold text-ink">{d.name}</span>
            </span>
            {d.hint && <span className="block text-xs text-ink/50">{d.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
