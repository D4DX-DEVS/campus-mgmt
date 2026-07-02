import { Check } from 'lucide-react';

/**
 * Tiny CSS wireframe previews for each section design. These are schematic
 * (not real content) so admins can see the shape of each layout before picking.
 * Keyed by `${section}:${designId}`.
 */

const Img = ({ className = '' }: { className?: string }) => (
  <div className={`rounded-[2px] bg-foreground/25 ${className}`} />
);
const Bar = ({ className = '', w = 'w-full' }: { className?: string; w?: string }) => (
  <div className={`h-1 rounded-full bg-foreground/15 ${w} ${className}`} />
);
const Lines = ({ n = 3, className = '' }: { n?: number; className?: string }) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    {Array.from({ length: n }).map((_, i) => (
      <Bar key={i} w={i === n - 1 ? 'w-2/3' : 'w-full'} />
    ))}
  </div>
);
const Card = ({ tall = false, dark = false }: { tall?: boolean; dark?: boolean }) => (
  <div className={`flex flex-col gap-1 rounded-[3px] border p-1 ${dark ? 'bg-foreground/80' : 'bg-background'}`}>
    <Img className={tall ? 'h-7' : 'h-4'} />
    <Bar w="w-3/4" className={dark ? 'bg-background/40' : ''} />
    <Bar w="w-1/2" className={dark ? 'bg-background/30' : ''} />
  </div>
);

function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex aspect-[4/3] w-full flex-col gap-1.5 overflow-hidden rounded-md bg-muted/40 p-2">
      {children}
    </div>
  );
}

function thumb(section: string, design: string): React.ReactNode {
  const key = `${section}:${design}`;
  switch (key) {
    /* ── ABOUT ── */
    case 'about:design1':
      return (
        <Canvas>
          <div className="flex flex-1 items-center gap-2">
            <Img className="h-full w-1/2" />
            <div className="flex-1"><Lines n={4} /></div>
          </div>
        </Canvas>
      );
    case 'about:design2':
      return (
        <Canvas>
          <div className="flex flex-1 items-center gap-2">
            <div className="flex-1"><Lines n={4} /></div>
            <Img className="h-full w-1/2" />
          </div>
        </Canvas>
      );
    case 'about:design3':
      return (
        <Canvas>
          <div className="flex flex-1 flex-col items-center justify-center gap-1">
            <Bar w="w-1/2" className="h-1.5" />
            <Lines n={3} className="w-3/4 items-center" />
          </div>
        </Canvas>
      );
    case 'about:design4':
      return (
        <Canvas>
          <Img className="h-1/2 w-full" />
          <div className="flex flex-1 gap-2">
            <Lines n={2} className="w-1/3" />
            <Lines n={2} className="flex-1" />
          </div>
        </Canvas>
      );

    /* ── FACILITIES ── */
    case 'facilities:design1':
      return (
        <Canvas>
          <Bar w="w-1/3" className="h-1.5" />
          <div className="grid flex-1 grid-cols-3 gap-1">
            <Card /><Card /><Card />
          </div>
        </Canvas>
      );
    case 'facilities:design2':
      return (
        <Canvas>
          <div className="flex flex-1 items-center gap-2">
            <Img className="h-2/3 w-1/2" /><Lines n={3} className="flex-1" />
          </div>
          <div className="flex flex-1 items-center gap-2">
            <Lines n={3} className="flex-1" /><Img className="h-2/3 w-1/2" />
          </div>
        </Canvas>
      );
    case 'facilities:design3':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-2 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-1 rounded-[3px] border bg-background p-1">
                <Img className="h-5 w-7" /><div className="flex-1"><Lines n={2} /></div>
              </div>
            ))}
          </div>
        </Canvas>
      );
    case 'facilities:design4':
      return (
        <Canvas>
          <Bar w="w-1/3" className="h-1.5" />
          <div className="grid flex-1 grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="relative overflow-hidden rounded-[3px] bg-foreground/25">
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-foreground/40" />
              </div>
            ))}
          </div>
        </Canvas>
      );

    /* ── PROGRAMS ── */
    case 'programs:design1':
      return (
        <Canvas>
          <Bar w="w-1/3" className="h-1.5" />
          <div className="grid flex-1 grid-cols-3 gap-1">
            <Card dark /><Card dark /><Card dark />
          </div>
        </Canvas>
      );
    case 'programs:design2':
      return (
        <Canvas>
          <div className="flex flex-1 gap-2 pl-2">
            <div className="relative w-1 rounded bg-foreground/20">
              {[0, 1, 2].map((i) => (
                <div key={i} className="absolute -left-0.5 h-2 w-2 rounded-full bg-foreground/40" style={{ top: `${i * 38}%` }} />
              ))}
            </div>
            <div className="flex flex-1 flex-col justify-around"><Lines n={2} /><Lines n={2} /></div>
          </div>
        </Canvas>
      );
    case 'programs:design3':
      return (
        <Canvas>
          <div className="flex flex-1 items-center gap-2">
            <Img className="h-2/3 w-2/5" /><Lines n={4} className="flex-1" />
          </div>
        </Canvas>
      );
    case 'programs:design4':
      return (
        <Canvas>
          <div className="flex flex-1 flex-col justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-2 border-b pb-1">
                <Bar w="w-1/4" /><Bar w="w-1/2" />
              </div>
            ))}
          </div>
        </Canvas>
      );

    /* ── GALLERY ── */
    case 'gallery:design1':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-3 grid-rows-2 gap-1">
            {Array.from({ length: 6 }).map((_, i) => <Img key={i} />)}
          </div>
        </Canvas>
      );
    case 'gallery:design2':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-3 gap-1">
            <div className="flex flex-col gap-1"><Img className="h-8" /><Img className="h-5" /></div>
            <div className="flex flex-col gap-1"><Img className="h-5" /><Img className="h-8" /></div>
            <div className="flex flex-col gap-1"><Img className="h-7" /><Img className="h-6" /></div>
          </div>
        </Canvas>
      );
    case 'gallery:design3':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-2 gap-1">
            {Array.from({ length: 4 }).map((_, i) => <Img key={i} />)}
          </div>
        </Canvas>
      );
    case 'gallery:design4':
      return (
        <Canvas>
          <div className="flex flex-1 items-center gap-1">
            {Array.from({ length: 5 }).map((_, i) => <Img key={i} className="h-10 flex-1" />)}
          </div>
        </Canvas>
      );

    /* ── TESTIMONIALS ── */
    case 'testimonials:design1':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-1 rounded-[3px] border bg-background p-1">
                <div className="h-3 w-3 rounded-full bg-foreground/25" /><Lines n={2} />
              </div>
            ))}
          </div>
        </Canvas>
      );
    case 'testimonials:design2':
      return (
        <Canvas>
          <div className="flex flex-1 flex-col items-center justify-center gap-1">
            <div className="h-4 w-4 rounded-full bg-foreground/25" />
            <Lines n={2} className="w-3/4 items-center" />
          </div>
        </Canvas>
      );
    case 'testimonials:design3':
      return (
        <Canvas>
          <div className="grid flex-1 grid-cols-2 gap-1">
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-1 rounded-[3px] border bg-background p-1">
                <div className="h-3 w-3 rounded-full bg-foreground/25" /><Lines n={2} />
              </div>
            ))}
          </div>
        </Canvas>
      );
    case 'testimonials:design4':
      return (
        <Canvas>
          <div className="flex flex-1 flex-col justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-2 border-b pb-1">
                <div className="h-2.5 w-2.5 rounded-full bg-foreground/25" /><Bar w="w-2/3" />
              </div>
            ))}
          </div>
        </Canvas>
      );

    default:
      return (
        <Canvas>
          <Lines n={4} className="my-auto" />
        </Canvas>
      );
  }
}

export function DesignThumb({ section, design }: { section: string; design: string }) {
  return thumb(section, design);
}

export interface DesignOption {
  id: string;
  label: string;
}

/** A clickable grid of design thumbnails that acts like a radio group. */
export function DesignPicker({
  section,
  options,
  value,
  onChange,
  columns = 4,
}: {
  section: string;
  options: DesignOption[];
  value: string;
  onChange: (id: string) => void;
  columns?: number;
}) {
  return (
    <div className={`grid gap-2 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
      {options.map((o) => {
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`group relative rounded-lg border p-1.5 text-left transition hover:border-primary/60 ${
              selected ? 'border-primary ring-2 ring-primary/30' : 'border-border'
            }`}
            aria-pressed={selected}
          >
            {selected && (
              <span className="absolute right-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-3 w-3" />
              </span>
            )}
            <DesignThumb section={section} design={o.id} />
            <div className="mt-1 px-0.5 text-[11px] font-medium text-foreground">{o.label}</div>
          </button>
        );
      })}
    </div>
  );
}

export default DesignPicker;
