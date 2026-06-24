import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Loader2, LayoutDashboard, LogIn, ChevronLeft, ChevronRight, MapPin, Phone, Mail, Star, Users, BookOpen, Award, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Types (mirror the API response shape) ───────────────────────────────

interface Branding {
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  logo?: string | null;
  tagline?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  bgColor?: string;
  textColor?: string;
  themePreset?: number;
  socialLinks?: Record<string, string>;
}

interface Content {
  schoolName?: string;
  tagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  bannerImages?: string[];
  aboutTitle?: string;
  aboutBody?: string;
  visionBody?: string;
  missionBody?: string;
  statStudents?: number | string;
  statTeachers?: number | string;
  statYears?: number | string;
  statAwards?: number | string;
  address?: string;
  phone?: string;
  email?: string;
  facebook?: string;
  instagram?: string;
  youtube?: string;
  sectionOrder?: string[];
  navItems?: { label: string; href: string }[];
}

interface Facility  { _id: string; title: string; description?: string; imageUrl?: string; icon?: string }
interface Feature   { _id: string; title: string; description?: string; icon?: string }
interface Program   { _id: string; title: string; description?: string; imageUrl?: string; date?: string; location?: string }
interface Gallery   { _id: string; imageUrl: string; caption?: string; category?: string }
interface Testimonial { _id: string; name: string; role?: string; content: string; rating?: number; imageUrl?: string }

interface LandingData {
  websiteEnabled: boolean;
  branding: Branding;
  content: Content | null;
  facilities: Facility[];
  features: Feature[];
  programs: Program[];
  gallery: Gallery[];
  testimonials: Testimonial[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function resolveImage(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/')) return url;
  const base = (import.meta.env.VITE_API_URL as string || '/api').replace(/\/api$/, '');
  return `${base}/${url}`;
}

/** Convert a hex colour to an rgb() value usable in CSS. */
function hexToRgb(hex: string | undefined): string {
  if (!hex) return '110 30 60';
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────

function HeroBanner({ images, title, subtitle }: { images: string[]; title?: string; subtitle?: string }) {
  const [idx, setIdx] = useState(0);
  const prev = useCallback(() => setIdx((i) => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIdx((i) => (i + 1) % images.length), [images.length]);

  useEffect(() => {
    if (images.length <= 1) return;
    const t = setInterval(next, 5000);
    return () => clearInterval(t);
  }, [next, images.length]);

  const img = resolveImage(images[idx]);

  return (
    <div className="relative overflow-hidden bg-gray-900 h-[70vh] min-h-[420px]">
      {img && (
        <img
          src={img}
          alt={title || 'Banner'}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
          style={{ opacity: 0.55 }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
      <div className="relative h-full flex flex-col items-center justify-center text-center px-6 text-white">
        {title && <h1 className="text-4xl md:text-5xl font-bold drop-shadow-lg mb-4 max-w-3xl">{title}</h1>}
        {subtitle && <p className="text-lg md:text-xl text-white/80 max-w-2xl">{subtitle}</p>}
      </div>
      {images.length > 1 && (
        <>
          <button onClick={prev} className="absolute left-4 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 rounded-full p-2 text-white transition">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button onClick={next} className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/30 hover:bg-black/50 rounded-full p-2 text-white transition">
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5">
            {images.map((_, i) => (
              <button key={i} onClick={() => setIdx(i)} className={`w-2 h-2 rounded-full transition ${i === idx ? 'bg-white' : 'bg-white/40'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatBar({ c }: { c: Content }) {
  const stats = [
    { icon: Users, label: 'Students', value: c.statStudents },
    { icon: BookOpen, label: 'Teachers', value: c.statTeachers },
    { icon: Calendar, label: 'Years', value: c.statYears },
    { icon: Award, label: 'Awards', value: c.statAwards },
  ].filter((s) => s.value);
  if (!stats.length) return null;
  return (
    <div className="bg-white border-b">
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 py-8 px-6">
        {stats.map((s) => (
          <div key={s.label} className="text-center">
            <s.icon className="w-6 h-6 mx-auto mb-1 text-[rgb(var(--brand))]" />
            <div className="text-3xl font-bold text-[rgb(var(--brand))]">{s.value}</div>
            <div className="text-sm text-gray-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="py-16 px-6">
      <div className="max-w-6xl mx-auto">
        {title && <h2 className="text-3xl font-bold text-center mb-10 text-gray-800">{title}</h2>}
        {children}
      </div>
    </section>
  );
}

function FacilitiesGrid({ items }: { items: Facility[] }) {
  if (!items.length) return null;
  return (
    <Section title="Our Facilities">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((f) => (
          <div key={f._id} className="rounded-xl border bg-white shadow-sm overflow-hidden">
            {resolveImage(f.imageUrl) && (
              <img src={resolveImage(f.imageUrl)!} alt={f.title} className="w-full h-44 object-cover" />
            )}
            <div className="p-4">
              <h3 className="font-semibold text-gray-800">{f.title}</h3>
              {f.description && <p className="text-sm text-gray-500 mt-1">{f.description}</p>}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function ProgramsGrid({ items }: { items: Program[] }) {
  if (!items.length) return null;
  return (
    <Section title="Programs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((p) => (
          <div key={p._id} className="rounded-xl border bg-white shadow-sm overflow-hidden">
            {resolveImage(p.imageUrl) && (
              <img src={resolveImage(p.imageUrl)!} alt={p.title} className="w-full h-40 object-cover" />
            )}
            <div className="p-4">
              <h3 className="font-semibold text-gray-800">{p.title}</h3>
              {p.description && <p className="text-sm text-gray-500 mt-1 line-clamp-2">{p.description}</p>}
              {(p.date || p.location) && (
                <div className="mt-2 text-xs text-gray-400 flex gap-3 flex-wrap">
                  {p.date && <span><Calendar className="w-3 h-3 inline mr-1" />{new Date(p.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                  {p.location && <span><MapPin className="w-3 h-3 inline mr-1" />{p.location}</span>}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function GalleryGrid({ items }: { items: Gallery[] }) {
  if (!items.length) return null;
  return (
    <Section title="Gallery">
      <div className="columns-2 sm:columns-3 lg:columns-4 gap-3 space-y-3">
        {items.map((g) => {
          const src = resolveImage(g.imageUrl);
          if (!src) return null;
          return (
            <div key={g._id} className="break-inside-avoid rounded-lg overflow-hidden">
              <img src={src} alt={g.caption || 'Gallery'} className="w-full object-cover" />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function TestimonialsGrid({ items }: { items: Testimonial[] }) {
  if (!items.length) return null;
  return (
    <Section title="What People Say">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((t) => (
          <div key={t._id} className="rounded-xl border bg-white shadow-sm p-5">
            <div className="flex gap-0.5 mb-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className={`w-4 h-4 ${i < (t.rating ?? 5) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200 fill-gray-200'}`} />
              ))}
            </div>
            <p className="text-gray-600 text-sm leading-relaxed mb-4">&ldquo;{t.content}&rdquo;</p>
            <div className="flex items-center gap-3">
              {resolveImage(t.imageUrl)
                ? <img src={resolveImage(t.imageUrl)!} alt={t.name} className="w-9 h-9 rounded-full object-cover" />
                : <div className="w-9 h-9 rounded-full bg-[rgb(var(--brand))] text-white flex items-center justify-center text-sm font-bold">{t.name[0]}</div>
              }
              <div>
                <p className="text-sm font-semibold text-gray-800">{t.name}</p>
                {t.role && <p className="text-xs text-gray-400">{t.role}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

// ─── Admin Panel Floating Button ──────────────────────────────────────────

function AdminPanelButton({ orgCode }: { orgCode: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2">
      {open && (
        <div className="flex flex-col gap-2 mb-1">
          <Link
            to={`/org/${orgCode}/login`}
            className="flex items-center gap-2 bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-50 transition whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 text-[rgb(var(--brand))]" />
            Org Admin Login
          </Link>
          <Link
            to="/admin/login"
            className="flex items-center gap-2 bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-50 transition whitespace-nowrap"
          >
            <LayoutDashboard className="w-4 h-4 text-gray-500" />
            Platform Admin Login
          </Link>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 bg-[rgb(var(--brand))] hover:opacity-90 text-white rounded-full px-5 py-3 shadow-xl font-medium text-sm transition"
      >
        <LayoutDashboard className="w-4 h-4" />
        Admin Panel
      </button>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────

export default function OrgLanding() {
  const { orgCode = '' } = useParams<{ orgCode: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<LandingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgCode) return;
    setLoading(true);
    const base = (import.meta.env.VITE_API_URL as string || '/api');
    fetch(`${base}/public/landing/${orgCode.toUpperCase()}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setData(json.data);
        } else {
          setError(json.message || 'Organization not found.');
        }
      })
      .catch(() => setError('Could not load the page. Please try again.'))
      .finally(() => setLoading(false));
  }, [orgCode]);

  // Apply org theme via CSS vars on the landing wrapper
  const themeStyle = data ? {
    '--brand': hexToRgb(data.branding.primaryColor),
    '--brand-700': hexToRgb(data.branding.secondaryColor),
    '--accent': hexToRgb(data.branding.accentColor),
  } as React.CSSProperties : {};

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 bg-gray-50 p-8 text-center">
        <p className="text-gray-500">{error || 'Organization not found.'}</p>
        <Button variant="outline" onClick={() => navigate(-1)}>Go back</Button>
      </div>
    );
  }

  if (!data.websiteEnabled) {
    return (
      <div style={themeStyle} className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <h1 className="text-3xl font-bold text-[rgb(var(--brand))]">{data.content?.schoolName || orgCode}</h1>
        <p className="mt-3 max-w-md text-gray-500">Our website is coming soon. Please check back later.</p>
        <AdminPanelButton orgCode={orgCode.toLowerCase()} />
      </div>
    );
  }

  const c = data.content || {};
  const schoolName = c.schoolName || data.branding.organizationName;
  const banners = (c.bannerImages && c.bannerImages.length > 0) ? c.bannerImages : (c.heroImageUrl ? [c.heroImageUrl] : []);
  const logoSrc = resolveImage(data.branding.logo);

  const DEFAULT_ORDER = ['hero', 'stats', 'about', 'facilities', 'programs', 'gallery', 'testimonials', 'contact'];
  const order = (c.sectionOrder && c.sectionOrder.length > 0) ? c.sectionOrder : DEFAULT_ORDER;

  const sectionMap: Record<string, React.ReactNode> = {
    hero: banners.length > 0 ? (
      <HeroBanner images={banners} title={c.heroTitle || schoolName} subtitle={c.heroSubtitle || c.tagline} />
    ) : null,
    stats: <StatBar c={c} />,
    about: (c.aboutTitle || c.aboutBody) ? (
      <Section title={c.aboutTitle || 'About Us'}>
        <div className="max-w-3xl mx-auto text-center space-y-4 text-gray-600">
          {c.aboutBody && <p className="text-base leading-relaxed">{c.aboutBody}</p>}
          {(c.visionBody || c.missionBody) && (
            <div className="grid sm:grid-cols-2 gap-6 mt-8 text-left">
              {c.visionBody && (
                <div className="p-5 rounded-xl bg-gray-50 border">
                  <h3 className="font-semibold text-gray-800 mb-2">Our Vision</h3>
                  <p className="text-sm">{c.visionBody}</p>
                </div>
              )}
              {c.missionBody && (
                <div className="p-5 rounded-xl bg-gray-50 border">
                  <h3 className="font-semibold text-gray-800 mb-2">Our Mission</h3>
                  <p className="text-sm">{c.missionBody}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </Section>
    ) : null,
    facilities: <FacilitiesGrid items={data.facilities} />,
    programs: <ProgramsGrid items={data.programs} />,
    gallery: <GalleryGrid items={data.gallery} />,
    testimonials: <TestimonialsGrid items={data.testimonials} />,
    contact: (c.address || c.phone || c.email) ? (
      <section className="py-16 px-6 bg-gray-50">
        <div className="max-w-3xl mx-auto text-center space-y-3">
          <h2 className="text-3xl font-bold text-gray-800 mb-6">Contact Us</h2>
          {c.address && <p className="flex items-center justify-center gap-2 text-gray-600"><MapPin className="w-4 h-4 shrink-0" />{c.address}</p>}
          {c.phone && <p className="flex items-center justify-center gap-2 text-gray-600"><Phone className="w-4 h-4 shrink-0" /><a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a></p>}
          {c.email && <p className="flex items-center justify-center gap-2 text-gray-600"><Mail className="w-4 h-4 shrink-0" /><a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a></p>}
        </div>
      </section>
    ) : null,
  };

  return (
    <div style={themeStyle} className="min-h-screen bg-white text-gray-800">
      {/* Navbar */}
      <nav className="sticky top-0 z-40 bg-white border-b shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3">
            {logoSrc
              ? <img src={logoSrc} alt={schoolName} className="h-10 w-auto object-contain" />
              : <span className="text-xl font-bold text-[rgb(var(--brand))]">{schoolName}</span>
            }
            {logoSrc && <span className="hidden sm:block font-semibold text-gray-700">{schoolName}</span>}
          </div>
          {c.navItems && c.navItems.length > 0 && (
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
              {c.navItems.map((item) => (
                <a key={item.href} href={item.href} className="hover:text-[rgb(var(--brand))] transition">{item.label}</a>
              ))}
            </div>
          )}
          <Link
            to={`/org/${orgCode.toLowerCase()}/login`}
            className="text-sm font-medium text-[rgb(var(--brand))] border border-[rgb(var(--brand))] rounded-lg px-3 py-1.5 hover:bg-[rgb(var(--brand))]/5 transition"
          >
            Login
          </Link>
        </div>
      </nav>

      {/* Sections in configured order */}
      {order.map((key) =>
        sectionMap[key] ? <div key={key}>{sectionMap[key]}</div> : null
      )}

      {/* Footer */}
      <footer className="bg-gray-900 text-white/70 py-8 px-6 mt-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-3">
            {logoSrc && <img src={logoSrc} alt={schoolName} className="h-8 w-auto object-contain brightness-0 invert opacity-80" />}
            <span>{schoolName}</span>
          </div>
          <p className="text-white/40">© {new Date().getFullYear()} {schoolName}. All rights reserved.</p>
        </div>
      </footer>

      {/* Admin Panel floating button */}
      <AdminPanelButton orgCode={orgCode.toLowerCase()} />
    </div>
  );
}
