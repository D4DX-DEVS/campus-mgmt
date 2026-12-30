import Link from "next/link";
import SafeImage from "@/components/SafeImage";
import type {
  SiteContent,
  FacilityItem,
  FeatureItem,
  ProgramItem,
  GalleryItem,
  TestimonialItem,
} from "@/lib/data";

export type DesignId = "design1" | "design2" | "design3" | "design4";

/** Catalog of available designs per section (id + human label). */
export const SECTION_DESIGNS: Record<
  string,
  { id: DesignId; label: string }[]
> = {
  about: [
    { id: "design1", label: "Image Left" },
    { id: "design2", label: "Image Right" },
    { id: "design3", label: "Centered" },
    { id: "design4", label: "Banner Top" },
  ],
  facilities: [
    { id: "design1", label: "Cards" },
    { id: "design2", label: "Showcase" },
    { id: "design3", label: "Compact List" },
    { id: "design4", label: "Image Overlay" },
  ],
  programs: [
    { id: "design1", label: "Dark Cards" },
    { id: "design2", label: "Timeline" },
    { id: "design3", label: "Side Image" },
    { id: "design4", label: "Minimal List" },
  ],
  gallery: [
    { id: "design1", label: "Grid" },
    { id: "design2", label: "Masonry" },
    { id: "design3", label: "Two Column" },
    { id: "design4", label: "Tight Strip" },
  ],
  testimonials: [
    { id: "design1", label: "Cards" },
    { id: "design2", label: "Spotlight" },
    { id: "design3", label: "Two Column" },
    { id: "design4", label: "Minimal List" },
  ],
};

export function pickDesign(
  s: SiteContent,
  key: string,
  fallback: DesignId = "design1"
): DesignId {
  const v = s.sectionDesigns?.[key] as DesignId | undefined;
  const allowed = SECTION_DESIGNS[key]?.some((d) => d.id === v);
  return allowed ? (v as DesignId) : fallback;
}

/** Like {@link pickDesign} but for the dedicated list pages (separate choice). */
export function pickPageDesign(
  s: SiteContent,
  key: string,
  fallback: DesignId = "design1"
): DesignId {
  const v = s.pageDesigns?.[key] as DesignId | undefined;
  const allowed = SECTION_DESIGNS[key]?.some((d) => d.id === v);
  return allowed ? (v as DesignId) : fallback;
}

/** Coerce an arbitrary string into a valid DesignId for a section, else fallback. */
export function asDesign(
  key: string,
  value: string | undefined | null,
  fallback: DesignId = "design1"
): DesignId {
  return SECTION_DESIGNS[key]?.some((d) => d.id === value)
    ? (value as DesignId)
    : fallback;
}

function formatDate(d: Date | null) {
  if (!d) return "Date to be announced";
  return new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function SectionHeading({
  eyebrow,
  title,
  href,
  cta,
  light,
}: {
  eyebrow: string;
  title: string;
  href?: string;
  cta?: string;
  light?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-xl">
        <span className={`eyebrow${light ? " text-gold-300" : ""}`}>{eyebrow}</span>
        <h2
          className={`mt-3 ${
            light ? "font-display text-3xl font-bold md:text-4xl" : "h-title"
          }`}
        >
          {title}
        </h2>
      </div>
      {href && cta ? (
        <Link
          href={href}
          className={`btn-outline${
            light ? " border-white/30 text-white hover:bg-white hover:text-brand" : ""
          }`}
        >
          {cta}
        </Link>
      ) : null}
    </div>
  );
}

/* ─── FEATURES ───────────────────────────────────────────────────────────── */

export function renderFeatures(features: FeatureItem[]) {
  if (features.length === 0) return null;
  return (
    <section className="section">
      <div className="container-page">
        <SectionHeading eyebrow="Our strengths" title="Why choose us" />
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <article key={f.id} className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
              {/* The admin's icon is free text: show emoji, not plain words */}
              {f.icon && /[^\x00-\x7F]/.test(f.icon) ? <div className="text-3xl">{f.icon}</div> : null}
              <h3 className="mt-3 font-display text-lg font-bold text-ink">{f.title}</h3>
              <p className="mt-2 text-sm text-ink/65">{f.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── ABOUT ──────────────────────────────────────────────────────────────── */

function AboutImage({ s }: { s: SiteContent }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-3xl">
      <SafeImage
        src={s.heroImageUrl || "/brand/banner-2.png"}
        alt={s.aboutTitle || s.schoolName}
        fill
        className="object-cover"
        sizes="(max-width: 1024px) 100vw, 50vw"
      />
      {s.statYears && (
        <div className="absolute bottom-4 left-4 rounded-2xl bg-white/95 px-5 py-4 shadow-lg">
          <div className="font-display text-2xl font-bold text-brand">{s.statYears}</div>
          <div className="text-xs text-ink/60">Years shaping futures</div>
        </div>
      )}
    </div>
  );
}

function VisionMission({ s }: { s: SiteContent }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div className="rounded-2xl border border-black/5 bg-gold-50 p-5">
        <h3 className="font-display text-lg font-bold text-brand">Our Vision</h3>
        <p className="mt-2 text-sm text-ink/70 line-clamp-4">
          {s.visionBody || "To be a beacon of holistic education."}
        </p>
      </div>
      <div className="rounded-2xl border border-black/5 bg-brand-50 p-5">
        <h3 className="font-display text-lg font-bold text-brand">Our Mission</h3>
        <p className="mt-2 text-sm text-ink/70 line-clamp-4">
          {s.missionBody || "To nurture confident, compassionate leaders."}
        </p>
      </div>
    </div>
  );
}

export function renderAbout(s: SiteContent, design: DesignId) {
  const body = (
    <div>
      <span className="eyebrow">Who we are</span>
      <h2 className="mt-3 h-title">{s.aboutTitle}</h2>
      <p className="mt-4 text-ink/70">{s.aboutBody || s.heroSubtitle}</p>
      <div className="mt-8">
        <VisionMission s={s} />
      </div>
      <Link href="/about" className="btn-primary mt-8">
        Read More
      </Link>
    </div>
  );

  if (design === "design2") {
    return (
      <section className="section">
        <div className="container-page grid items-center gap-12 lg:grid-cols-2">
          {body}
          <AboutImage s={s} />
        </div>
      </section>
    );
  }

  if (design === "design3") {
    return (
      <section className="section">
        <div className="container-page mx-auto max-w-3xl text-center">
          <span className="eyebrow">Who we are</span>
          <h2 className="mt-3 h-title">{s.aboutTitle}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-ink/70">
            {s.aboutBody || s.heroSubtitle}
          </p>
          <div className="mt-10 text-left">
            <VisionMission s={s} />
          </div>
          <Link href="/about" className="btn-primary mt-8">
            Read More
          </Link>
        </div>
      </section>
    );
  }

  if (design === "design4") {
    return (
      <section className="section">
        <div className="container-page">
          <div className="relative aspect-[16/6] overflow-hidden rounded-3xl">
            <SafeImage
              src={s.heroImageUrl || "/brand/banner-2.png"}
              alt={s.aboutTitle || s.schoolName}
              fill
              className="object-cover"
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute bottom-6 left-6">
              <span className="eyebrow text-gold-300">Who we are</span>
              <h2 className="mt-2 font-display text-3xl font-bold text-white md:text-4xl">
                {s.aboutTitle}
              </h2>
            </div>
          </div>
          <div className="mt-10 grid gap-10 lg:grid-cols-3">
            <p className="text-ink/70 lg:col-span-1">{s.aboutBody || s.heroSubtitle}</p>
            <div className="lg:col-span-2">
              <VisionMission s={s} />
            </div>
          </div>
          <Link href="/about" className="btn-primary mt-8">
            Read More
          </Link>
        </div>
      </section>
    );
  }

  // design1 — image left (default)
  return (
    <section className="section">
      <div className="container-page grid items-center gap-12 lg:grid-cols-2">
        <AboutImage s={s} />
        {body}
      </div>
    </section>
  );
}

/* ─── FACILITIES ─────────────────────────────────────────────────────────── */

export function renderFacilities(facilities: FacilityItem[], design: DesignId) {
  if (facilities.length === 0) return null;
  const items = facilities.slice(0, 6);

  if (design === "design2") {
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Campus" title="World-class facilities" href="/facilities" cta="View all facilities" />
          <div className="mt-12 space-y-10">
            {items.slice(0, 4).map((f, i) => (
              <div key={f.id} className="grid items-center gap-8 lg:grid-cols-2">
                <div className={`relative aspect-[16/10] overflow-hidden rounded-3xl ${i % 2 ? "lg:order-2" : ""}`}>
                  <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 50vw" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-ink">{f.title}</h3>
                  <p className="mt-3 text-ink/65">{f.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design3") {
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Campus" title="World-class facilities" href="/facilities" cta="View all facilities" />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {items.map((f) => (
              <article key={f.id} className="flex items-center gap-4 rounded-2xl border border-black/5 bg-white p-3">
                <div className="relative h-20 w-28 flex-shrink-0 overflow-hidden rounded-xl">
                  <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="112px" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink">{f.title}</h3>
                  <p className="mt-1 text-sm text-ink/60 line-clamp-2">{f.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design4") {
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Campus" title="World-class facilities" href="/facilities" cta="View all facilities" />
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => (
              <article key={f.id} className="group relative aspect-[4/5] overflow-hidden rounded-2xl">
                <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover transition duration-500 group-hover:scale-105" sizes="(max-width: 768px) 100vw, 33vw" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <div className="absolute bottom-0 p-5 text-white">
                  <h3 className="font-display text-lg font-bold">{f.title}</h3>
                  <p className="mt-1 text-sm text-white/80 line-clamp-2">{f.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // design1 — cards (default)
  return (
    <section className="section">
      <div className="container-page">
        <SectionHeading eyebrow="Campus" title="World-class facilities" href="/facilities" cta="View all facilities" />
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((f) => (
            <article key={f.id} className="card overflow-hidden">
              <div className="relative aspect-[16/10]">
                <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 33vw" />
              </div>
              <div className="p-5">
                <h3 className="font-display text-lg font-bold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm text-ink/65 line-clamp-3">{f.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── PROGRAMS ───────────────────────────────────────────────────────────── */

export function renderPrograms(programs: ProgramItem[], design: DesignId) {
  if (programs.length === 0) return null;

  if (design === "design2") {
    const items = programs.slice(0, 5);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="What's on" title="Upcoming programs & events" href="/programs" cta="See all" />
          <div className="mt-12 border-l-2 border-brand/20 pl-6">
            {items.map((p) => (
              <div key={p.id} className="relative pb-8 last:pb-0">
                <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-2 border-brand bg-white" />
                <div className="text-xs font-semibold uppercase tracking-wide text-brand">{formatDate(p.date)}</div>
                <h3 className="mt-1 font-display text-lg font-bold text-ink">{p.title}</h3>
                <p className="mt-1 text-sm text-ink/65 line-clamp-2">{p.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design3") {
    const items = programs.slice(0, 4);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="What's on" title="Upcoming programs & events" href="/programs" cta="See all" />
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {items.map((p) => (
              <article key={p.id} className="flex overflow-hidden rounded-2xl border border-black/5 bg-white">
                <div className="relative aspect-square w-32 flex-shrink-0">
                  <SafeImage src={p.imageUrl} alt={p.title} fill className="object-cover" sizes="128px" />
                </div>
                <div className="p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-brand">{formatDate(p.date)}</div>
                  <h3 className="mt-1 font-display text-base font-bold text-ink">{p.title}</h3>
                  <p className="mt-1 text-sm text-ink/60 line-clamp-2">{p.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design4") {
    const items = programs.slice(0, 6);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="What's on" title="Upcoming programs & events" href="/programs" cta="See all" />
          <div className="mt-10 divide-y divide-black/5 rounded-2xl border border-black/5 bg-white">
            {items.map((p) => (
              <div key={p.id} className="flex items-center gap-5 p-5">
                <div className="flex h-14 w-14 flex-shrink-0 flex-col items-center justify-center rounded-xl bg-brand text-white">
                  <span className="text-lg font-bold leading-none">
                    {p.date ? new Date(p.date).getDate() : "–"}
                  </span>
                  <span className="text-[10px] uppercase">
                    {p.date ? new Date(p.date).toLocaleDateString("en-GB", { month: "short" }) : ""}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-ink">{p.title}</h3>
                  <p className="mt-0.5 truncate text-sm text-ink/60">{p.location || p.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // design1 — dark cards (default)
  const items = programs.slice(0, 3);
  return (
    <section className="section bg-brand-900 text-white">
      <div className="container-page">
        <SectionHeading eyebrow="What's on" title="Upcoming programs & events" href="/programs" cta="See all" light />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {items.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
              <div className="relative aspect-[16/9]">
                <SafeImage src={p.imageUrl} alt={p.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 33vw" />
              </div>
              <div className="p-5">
                <div className="text-xs font-semibold uppercase tracking-wide text-gold-300">{formatDate(p.date)}</div>
                <h3 className="mt-2 font-display text-lg font-bold">{p.title}</h3>
                <p className="mt-2 text-sm text-white/70 line-clamp-2">{p.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── GALLERY ────────────────────────────────────────────────────────────── */

function GalleryTile({ g, className }: { g: GalleryItem; className?: string }) {
  return (
    <div className={`group relative overflow-hidden rounded-xl ${className || "aspect-square"}`}>
      <SafeImage
        src={g.imageUrl}
        alt={g.title || "Gallery image"}
        fill
        className="object-cover transition duration-500 group-hover:scale-105"
        sizes="(max-width: 768px) 50vw, 25vw"
      />
    </div>
  );
}

export function renderGallery(gallery: GalleryItem[], design: DesignId) {
  if (gallery.length === 0) return null;

  if (design === "design2") {
    const items = gallery.slice(0, 7);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Life on campus" title="From our gallery" href="/gallery" cta="Open gallery" />
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {items.map((g, i) => (
              <GalleryTile key={g.id} g={g} className={i === 0 ? "aspect-square md:col-span-2 md:row-span-2 md:aspect-auto" : "aspect-square"} />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design3") {
    const items = gallery.slice(0, 4);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Life on campus" title="From our gallery" href="/gallery" cta="Open gallery" />
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {items.map((g) => (
              <GalleryTile key={g.id} g={g} className="aspect-[16/10]" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design4") {
    const items = gallery.slice(0, 12);
    return (
      <section className="section">
        <div className="container-page">
          <SectionHeading eyebrow="Life on campus" title="From our gallery" href="/gallery" cta="Open gallery" />
          <div className="mt-10 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {items.map((g) => (
              <GalleryTile key={g.id} g={g} className="aspect-square" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  // design1 — grid (default)
  const items = gallery.slice(0, 8);
  return (
    <section className="section">
      <div className="container-page">
        <SectionHeading eyebrow="Life on campus" title="From our gallery" href="/gallery" cta="Open gallery" />
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
          {items.map((g) => (
            <GalleryTile key={g.id} g={g} className="aspect-square" />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── TESTIMONIALS ───────────────────────────────────────────────────────── */

function Stars({ rating }: { rating: number }) {
  return (
    <div className="text-gold-500" aria-label={`${rating} out of 5`}>
      {"\u2605".repeat(Math.round(rating))}
      <span className="text-black/15">{"\u2605".repeat(Math.max(0, 5 - Math.round(rating)))}</span>
    </div>
  );
}

function Avatar({ t, size = "h-11 w-11" }: { t: TestimonialItem; size?: string }) {
  if (t.imageUrl) {
    return (
      <span className={`relative ${size} overflow-hidden rounded-full`}>
        <SafeImage src={t.imageUrl} alt={t.name} fill className="object-cover" sizes="64px" />
      </span>
    );
  }
  return (
    <span className={`flex ${size} items-center justify-center rounded-full bg-brand/10 font-semibold text-brand`}>
      {t.name.charAt(0).toUpperCase()}
    </span>
  );
}

export function renderTestimonials(testimonials: TestimonialItem[], design: DesignId) {
  if (testimonials.length === 0) return null;

  if (design === "design2") {
    const t = testimonials[0];
    return (
      <section className="section bg-brand-50/40">
        <div className="container-page mx-auto max-w-3xl text-center">
          <span className="eyebrow">Testimonials</span>
          {t.rating ? (
            <div className="mt-4 flex justify-center">
              <Stars rating={t.rating} />
            </div>
          ) : null}
          <blockquote className="mt-6 font-display text-2xl font-medium leading-relaxed text-ink md:text-3xl">
            &ldquo;{t.message}&rdquo;
          </blockquote>
          <figcaption className="mt-8 flex items-center justify-center gap-3">
            <Avatar t={t} size="h-14 w-14" />
            <div className="text-left">
              <div className="font-semibold text-ink">{t.name}</div>
              {t.role ? <div className="text-sm text-ink/55">{t.role}</div> : null}
            </div>
          </figcaption>
        </div>
      </section>
    );
  }

  if (design === "design3") {
    const items = testimonials.slice(0, 4);
    return (
      <section className="section bg-brand-50/40">
        <div className="container-page">
          <div className="max-w-xl">
            <span className="eyebrow">Testimonials</span>
            <h2 className="mt-3 h-title">What our community says</h2>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {items.map((t) => (
              <figure key={t.id} className="flex gap-5 rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
                <Avatar t={t} size="h-16 w-16" />
                <div>
                  {t.rating ? <Stars rating={t.rating} /> : null}
                  <blockquote className="mt-2 text-sm leading-relaxed text-black/70">{t.message}</blockquote>
                  <figcaption className="mt-3">
                    <div className="font-semibold text-black/80">{t.name}</div>
                    {t.role ? <div className="text-xs text-black/50">{t.role}</div> : null}
                  </figcaption>
                </div>
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (design === "design4") {
    const items = testimonials.slice(0, 5);
    return (
      <section className="section bg-brand-50/40">
        <div className="container-page mx-auto max-w-3xl">
          <div className="max-w-xl">
            <span className="eyebrow">Testimonials</span>
            <h2 className="mt-3 h-title">What our community says</h2>
          </div>
          <div className="mt-10 space-y-4">
            {items.map((t) => (
              <figure key={t.id} className="rounded-2xl border-l-4 border-brand bg-white p-5 shadow-sm">
                <blockquote className="text-sm leading-relaxed text-black/70">{t.message}</blockquote>
                <figcaption className="mt-3 flex items-center gap-3">
                  <Avatar t={t} size="h-9 w-9" />
                  <div className="text-sm">
                    <span className="font-semibold text-black/80">{t.name}</span>
                    {t.role ? <span className="text-black/50"> · {t.role}</span> : null}
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // design1 — cards (default)
  return (
    <section className="section bg-brand-50/40">
      <div className="container-page">
        <div className="max-w-xl">
          <span className="eyebrow">Testimonials</span>
          <h2 className="mt-3 h-title">What our community says</h2>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((t) => (
            <figure key={t.id} className="flex h-full flex-col rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
              {t.rating ? <div className="mb-3"><Stars rating={t.rating} /></div> : null}
              <blockquote className="flex-1 text-sm leading-relaxed text-black/70">{t.message}</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <Avatar t={t} />
                <div>
                  <div className="font-semibold text-black/80">{t.name}</div>
                  {t.role ? <div className="text-xs text-black/50">{t.role}</div> : null}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── DEDICATED PAGE LAYOUTS ──────────────────────────────────────────────── */
/* These render ONLY the item grid for the full (paginated) list pages. The page
   itself supplies the hero, filters, pagination and CTA. They mirror the four
   home variants so the admin's separate "page" design choice is honoured. */

export function renderFacilitiesPage(items: FacilityItem[], design: DesignId) {
  if (design === "design2") {
    // Showcase — alternating image/text rows
    return (
      <div className="space-y-10">
        {items.map((f, i) => (
          <article key={f.id} className="grid items-center gap-8 lg:grid-cols-2">
            <div className={`relative aspect-[16/10] overflow-hidden rounded-3xl ${i % 2 ? "lg:order-2" : ""}`}>
              <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="(max-width: 1024px) 100vw, 50vw" />
            </div>
            <div>
              {f.icon && <div className="mb-2 text-3xl">{f.icon}</div>}
              <h2 className="font-display text-2xl font-bold text-ink">{f.title}</h2>
              <p className="mt-3 text-ink/65">{f.description}</p>
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (design === "design3") {
    // Compact list — small horizontal cards
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((f) => (
          <article key={f.id} className="flex items-center gap-4 rounded-2xl border border-black/5 bg-white p-3 shadow-sm">
            <div className="relative h-24 w-32 flex-shrink-0 overflow-hidden rounded-xl">
              <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="128px" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{f.title}</h2>
              <p className="mt-1 text-sm text-ink/60 line-clamp-2">{f.description}</p>
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (design === "design4") {
    // Image overlay tiles
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((f) => (
          <article key={f.id} className="group relative aspect-[4/5] overflow-hidden rounded-2xl">
            <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover transition duration-500 group-hover:scale-105" sizes="(max-width: 768px) 100vw, 33vw" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
            <div className="absolute bottom-0 p-5 text-white">
              <h2 className="font-display text-lg font-bold">{f.title}</h2>
              <p className="mt-1 text-sm text-white/80 line-clamp-2">{f.description}</p>
            </div>
          </article>
        ))}
      </div>
    );
  }

  // design1 — cards (default), matching the original page layout
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {items.map((f, i) => (
        <article
          key={f.id}
          className={`grid items-center gap-6 rounded-3xl border border-black/5 bg-white p-4 shadow-sm md:grid-cols-2 ${
            i % 2 ? "md:[&>div:first-child]:order-2" : ""
          }`}
        >
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
            <SafeImage src={f.imageUrl} alt={f.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 25vw" />
          </div>
          <div className="p-2 md:p-4">
            {f.icon && <div className="mb-2 text-3xl">{f.icon}</div>}
            <h2 className="font-display text-xl font-bold text-ink">{f.title}</h2>
            <p className="mt-2 text-sm text-ink/65">{f.description}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function renderProgramsPage(items: ProgramItem[], design: DesignId) {
  if (design === "design2") {
    // Timeline
    return (
      <div className="border-l-2 border-brand/20 pl-6">
        {items.map((p) => (
          <div key={p.id} className="relative pb-8 last:pb-0">
            <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-2 border-brand bg-white" />
            <div className="text-xs font-semibold uppercase tracking-wide text-brand">{formatDate(p.date)}</div>
            <h2 className="mt-1 font-display text-lg font-bold text-ink">{p.title}</h2>
            {p.location ? <p className="mt-0.5 text-sm font-medium text-brand">📍 {p.location}</p> : null}
            <p className="mt-1 text-sm text-ink/65">{p.description}</p>
          </div>
        ))}
      </div>
    );
  }

  if (design === "design3") {
    // Side image cards
    return (
      <div className="grid gap-5 md:grid-cols-2">
        {items.map((p) => (
          <article key={p.id} className="flex overflow-hidden rounded-2xl border border-black/5 bg-white shadow-sm">
            <div className="relative aspect-square w-36 flex-shrink-0">
              <SafeImage src={p.imageUrl} alt={p.title} fill className="object-cover" sizes="144px" />
            </div>
            <div className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-brand">{formatDate(p.date)}</div>
              <h2 className="mt-1 font-display text-base font-bold text-ink">{p.title}</h2>
              {p.location ? <p className="mt-0.5 text-xs font-medium text-brand">📍 {p.location}</p> : null}
              <p className="mt-1 text-sm text-ink/60 line-clamp-3">{p.description}</p>
            </div>
          </article>
        ))}
      </div>
    );
  }

  if (design === "design4") {
    // Minimal list
    return (
      <div className="divide-y divide-black/5 rounded-2xl border border-black/5 bg-white">
        {items.map((p) => (
          <div key={p.id} className="flex items-center gap-5 p-5">
            <div className="flex h-16 w-16 flex-shrink-0 flex-col items-center justify-center rounded-xl bg-brand text-white">
              <span className="text-xl font-bold leading-none">{p.date ? new Date(p.date).getDate() : "–"}</span>
              <span className="text-[10px] uppercase">
                {p.date ? new Date(p.date).toLocaleDateString("en-GB", { month: "short" }) : ""}
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-ink">{p.title}</h2>
              <p className="mt-0.5 text-sm text-ink/60 line-clamp-1">{p.location || p.description}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // design1 — dark cards (default)
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {items.map((p) => (
        <article key={p.id} className="overflow-hidden rounded-2xl bg-brand-900 text-white">
          <div className="relative aspect-[16/9]">
            <SafeImage src={p.imageUrl} alt={p.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 33vw" />
          </div>
          <div className="p-5">
            <div className="text-xs font-semibold uppercase tracking-wide text-gold-300">{formatDate(p.date)}</div>
            <h2 className="mt-2 font-display text-lg font-bold">{p.title}</h2>
            {p.location ? <p className="mt-1 text-sm text-gold-200">📍 {p.location}</p> : null}
            <p className="mt-2 text-sm text-white/70 line-clamp-3">{p.description}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function renderGalleryPage(items: GalleryItem[], design: DesignId) {
  if (design === "design2") {
    // Masonry — first tile featured
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((g, i) => (
          <GalleryTile key={g.id} g={g} className={i === 0 ? "aspect-square md:col-span-2 md:row-span-2 md:aspect-auto" : "aspect-square"} />
        ))}
      </div>
    );
  }

  if (design === "design3") {
    // Two column
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map((g) => (
          <GalleryTile key={g.id} g={g} className="aspect-[16/10]" />
        ))}
      </div>
    );
  }

  if (design === "design4") {
    // Tight strip
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {items.map((g) => (
          <GalleryTile key={g.id} g={g} className="aspect-square" />
        ))}
      </div>
    );
  }

  // design1 — grid (default)
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map((g) => (
        <GalleryTile key={g.id} g={g} className="aspect-square" />
      ))}
    </div>
  );
}
