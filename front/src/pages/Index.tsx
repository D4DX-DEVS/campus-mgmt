import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import {
  GraduationCap,
  ArrowRight,
  Building2,
  GitBranch,
  Wallet,
  CalendarCheck,
  BookOpenCheck,
  ShieldCheck,
  BarChart3,
  Users,
  Globe,
  Sparkles,
  Download,
  Menu,
  X,
  Check,
  LayoutDashboard,
  Receipt,
  Palette,
  MessageCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';

const FEATURES = [
  {
    icon: Building2,
    title: 'Multiple Institutions',
    desc: 'Run unlimited schools, colleges and academies from one unified console with fully isolated data.',
  },
  {
    icon: GitBranch,
    title: 'Branch Management',
    desc: 'Create and manage branches under each organization with centralized control and per-branch reporting.',
  },
  {
    icon: Users,
    title: 'Students & Staff',
    desc: 'Complete records, admissions, promotions, roles and permissions for every member of your campus.',
  },
  {
    icon: Wallet,
    title: 'Fees & Accounting',
    desc: 'Fee structures, collection, payroll, expenses, day book, ledger and balance sheet — all built in.',
  },
  {
    icon: CalendarCheck,
    title: 'Attendance & Exams',
    desc: 'Daily attendance, mark entry, progress cards, timetables and leave management in one place.',
  },
  {
    icon: BookOpenCheck,
    title: 'Learning Management',
    desc: 'Chapters, content library, assessments, question pools and student progress dashboards.',
  },
  {
    icon: Palette,
    title: 'Design Studio',
    desc: 'Generate certificates, ID cards, posters, notice boards and TC letters in seconds.',
  },
  {
    icon: Globe,
    title: 'Website Builder',
    desc: 'Publish a public website for every institution with themes, banners, programs and galleries.',
  },
  {
    icon: MessageCircle,
    title: 'Communication',
    desc: 'Announcements, chat, notifications and parent portal to keep everyone connected.',
  },
];

const STATS = [
  { value: '50+', label: 'Modules' },
  { value: 'Multi', label: 'Institution' },
  { value: '∞', label: 'Branches' },
  { value: '24/7', label: 'Cloud Access' },
];

const HIGHLIGHTS = [
  'Role-based access for platform, org, branch admins, teachers, students & parents',
  'Per-branch fee structures, reports and accounting',
  'Real-time dashboards and analytics across every institution',
  'Mobile-ready PWA — install and use it like a native app',
];

const Index = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    if (user) {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleDownload = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      navigate('/login');
    }
  };

  const scrollTo = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Header ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button onClick={() => scrollTo('top')} className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">CampusWise</span>
          </button>

          <nav className="hidden items-center gap-7 md:flex">
            <button onClick={() => scrollTo('features')} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Features</button>
            <button onClick={() => scrollTo('platform')} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Platform</button>
            <button onClick={() => scrollTo('showcase')} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Screens</button>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
              Sign In
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => navigate('/login')}>
              Sign Up <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <button className="md:hidden" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-border/60 bg-background px-4 py-4 md:hidden">
            <div className="flex flex-col gap-2">
              <button onClick={() => scrollTo('features')} className="py-2 text-left text-sm font-medium">Features</button>
              <button onClick={() => scrollTo('platform')} className="py-2 text-left text-sm font-medium">Platform</button>
              <button onClick={() => scrollTo('showcase')} className="py-2 text-left text-sm font-medium">Screens</button>
              <div className="mt-2 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => navigate('/login')}>Sign In</Button>
                <Button className="flex-1" onClick={() => navigate('/login')}>Sign Up</Button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* ── Hero ───────────────────────────────────────────── */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-secondary/10" />
          <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
            <div className="mx-auto max-w-3xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Multi-Institution Campus Management
              </span>
              <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight sm:text-5xl md:text-6xl">
                Run every campus from{' '}
                <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                  one powerful platform
                </span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
                CampusWise unifies institutions, branches, students, staff, fees, academics,
                LMS and websites — giving management complete control and clarity across the
                entire organization.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button size="lg" className="w-full gap-2 sm:w-auto" onClick={() => navigate('/login')}>
                  Get Started <ArrowRight className="h-4 w-4" />
                </Button>
                <Button size="lg" variant="outline" className="w-full gap-2 sm:w-auto" onClick={handleDownload}>
                  <Download className="h-4 w-4" /> Download App
                </Button>
              </div>

              <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {STATS.map((s) => (
                  <div key={s.label} className="rounded-2xl border border-border/60 bg-card/60 p-4 backdrop-blur">
                    <div className="text-2xl font-bold text-primary">{s.value}</div>
                    <div className="mt-1 text-xs font-medium text-muted-foreground">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dashboard mockup */}
            <div className="mx-auto mt-16 max-w-5xl">
              <DashboardMockup />
            </div>
          </div>
        </section>

        {/* ── Features ───────────────────────────────────────── */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Everything your campus needs</h2>
            <p className="mt-4 text-muted-foreground">
              A complete, integrated suite — no more juggling separate tools for each department.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="group rounded-2xl border border-border/60 bg-card p-6 transition-all hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Platform / multi-institution ───────────────────── */}
        <section id="platform" className="border-y border-border/60 bg-muted/30">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-secondary/30 bg-secondary/10 px-3 py-1 text-xs font-medium text-secondary">
                <Building2 className="h-3.5 w-3.5" /> Built for scale
              </span>
              <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
                One organization. <br /> Unlimited branches.
              </h2>
              <p className="mt-4 text-muted-foreground">
                Designed from the ground up for multi-institution management. Platform admins
                oversee everything, org admins run their schools, and branch admins manage day
                to day — each with the right level of access.
              </p>
              <ul className="mt-6 space-y-3">
                {HIGHLIGHTS.map((h) => (
                  <li key={h} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-sm text-foreground/90">{h}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex gap-3">
                <Button onClick={() => navigate('/login')} className="gap-2">
                  Sign In <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="outline" onClick={() => navigate('/admin/login')} className="gap-2">
                  <ShieldCheck className="h-4 w-4" /> Admin Console
                </Button>
              </div>
            </div>

            <div className="relative">
              <OrgTreeMockup />
            </div>
          </div>
        </section>

        {/* ── Screenshot showcase ────────────────────────────── */}
        <section id="showcase" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">A look inside the platform</h2>
            <p className="mt-4 text-muted-foreground">
              Clean, fast and intuitive interfaces that your team will actually enjoy using.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <ScreenCard icon={LayoutDashboard} title="Dashboard" tint="primary">
              Live overview of students, collections, attendance and activity across branches.
            </ScreenCard>
            <ScreenCard icon={Receipt} title="Fees & Accounting" tint="secondary">
              Collect fees, track expenses and generate day books, ledgers and balance sheets.
            </ScreenCard>
            <ScreenCard icon={BarChart3} title="Reports" tint="primary">
              Powerful reports and analytics to make confident management decisions.
            </ScreenCard>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────── */}
        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary to-secondary px-6 py-14 text-center text-primary-foreground sm:px-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-white/10 blur-3xl" />
            <h2 className="relative text-3xl font-bold sm:text-4xl">Ready to manage your campus better?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-primary-foreground/90">
              Sign in to your organization or create your account and bring every institution
              under one roof.
            </p>
            <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="lg" variant="secondary" className="w-full gap-2 bg-white text-primary hover:bg-white/90 sm:w-auto" onClick={() => navigate('/login')}>
                Sign Up Free <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" className="w-full gap-2 border-white/40 bg-transparent text-white hover:bg-white/10 sm:w-auto" onClick={handleDownload}>
                <Download className="h-4 w-4" /> Download App
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-semibold">CampusWise</span>
            <span className="text-sm text-muted-foreground">by D4Media</span>
          </div>
          <div className="flex flex-col items-center gap-1 sm:items-end">
            <p className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} CampusWise. All rights reserved.
            </p>
            <p className="text-xs text-muted-foreground">
              Published by{' '}
              <a
                href="https://d4dx.co/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                d4dx.co
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

/* ── Mockup components ──────────────────────────────────────── */

const DashboardMockup = () => (
  <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-2xl shadow-primary/10">
    {/* browser bar */}
    <div className="flex items-center gap-2 border-b border-border/60 bg-muted/40 px-4 py-3">
      <span className="h-3 w-3 rounded-full bg-destructive/60" />
      <span className="h-3 w-3 rounded-full bg-warning/70" />
      <span className="h-3 w-3 rounded-full bg-success/70" />
      <div className="ml-3 hidden flex-1 rounded-md bg-background/60 px-3 py-1 text-xs text-muted-foreground sm:block">
        app.campuswise.com/dashboard
      </div>
    </div>
    <div className="flex">
      {/* sidebar */}
      <div className="hidden w-48 flex-shrink-0 border-r border-border/60 bg-sidebar p-3 sm:block">
        <div className="flex items-center gap-2 px-1 pb-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold">CampusWise</span>
        </div>
        {[
          { icon: LayoutDashboard, label: 'Dashboard', active: true },
          { icon: Building2, label: 'Organizations' },
          { icon: GitBranch, label: 'Branches' },
          { icon: Users, label: 'Students' },
          { icon: Wallet, label: 'Fees' },
          { icon: BarChart3, label: 'Reports' },
        ].map((i) => {
          const Icon = i.icon;
          return (
            <div
              key={i.label}
              className={`mt-1 flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium ${
                i.active ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {i.label}
            </div>
          );
        })}
      </div>
      {/* content */}
      <div className="flex-1 p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Students', value: '12,480', tint: 'bg-primary/10 text-primary' },
            { label: 'Branches', value: '24', tint: 'bg-secondary/10 text-secondary' },
            { label: 'Collected', value: '₹4.2Cr', tint: 'bg-success/10 text-success' },
            { label: 'Attendance', value: '96%', tint: 'bg-info/10 text-info' },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-border/60 bg-background p-3">
              <div className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-medium ${c.tint}`}>{c.label}</div>
              <div className="mt-2 text-lg font-bold sm:text-xl">{c.value}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <div className="rounded-xl border border-border/60 bg-background p-4 lg:col-span-2">
            <div className="text-xs font-semibold text-muted-foreground">Collections overview</div>
            <div className="mt-4 flex h-28 items-end gap-2">
              {[40, 65, 50, 80, 60, 95, 70, 88].map((h, idx) => (
                <div key={idx} className="flex-1 rounded-t-md bg-gradient-to-t from-primary/40 to-primary" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border/60 bg-background p-4">
            <div className="text-xs font-semibold text-muted-foreground">Top branches</div>
            {['North Campus', 'City School', 'Green Valley'].map((b, i) => (
              <div key={b} className="mt-3 flex items-center justify-between">
                <span className="text-xs">{b}</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-secondary" style={{ width: `${90 - i * 20}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

const OrgTreeMockup = () => (
  <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-xl">
    <div className="flex items-center gap-3 rounded-xl bg-primary/10 p-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Building2 className="h-5 w-5" />
      </div>
      <div>
        <div className="text-sm font-semibold">D4Media Group</div>
        <div className="text-xs text-muted-foreground">Organization</div>
      </div>
    </div>
    <div className="ml-5 mt-3 space-y-3 border-l-2 border-dashed border-border pl-5">
      {['North Campus', 'City School', 'Green Valley Academy'].map((b) => (
        <div key={b} className="relative">
          <span className="absolute -left-[27px] top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-secondary" />
          <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-background p-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-secondary/15 text-secondary">
              <GitBranch className="h-4 w-4" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-medium">{b}</div>
              <div className="text-xs text-muted-foreground">Branch</div>
            </div>
            <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success">Active</span>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const ScreenCard = ({
  icon: Icon,
  title,
  children,
  tint,
}: {
  icon: typeof GraduationCap;
  title: string;
  children: React.ReactNode;
  tint: 'primary' | 'secondary';
}) => (
  <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-shadow hover:shadow-lg">
    <div className={`flex h-40 items-center justify-center ${tint === 'primary' ? 'bg-gradient-to-br from-primary/15 to-primary/5' : 'bg-gradient-to-br from-secondary/15 to-secondary/5'}`}>
      <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${tint === 'primary' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>
        <Icon className="h-8 w-8" />
      </div>
    </div>
    <div className="p-5">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>
    </div>
  </div>
);

export default Index;
