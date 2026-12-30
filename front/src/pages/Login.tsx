import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgBranding } from '@/contexts/OrgBrandingContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Smartphone,
  Lock,
  Building2,
  ChevronRight,
  ShieldCheck,
  CalendarCheck,
  Wallet,
  GraduationCap,
} from 'lucide-react';
import { AccessibleOrg } from '@/services/authService';

const Login = () => {
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [orgChoices, setOrgChoices] = useState<AccessibleOrg[] | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const { login, switchOrg, organizations, user } = useAuth();
  const { branding, resolveBySlug } = useOrgBranding();
  const navigate = useNavigate();
  const { orgSlug } = useParams<{ orgSlug?: string }>();

  // Already authenticated → go to dashboard
  useEffect(() => {
    if (user && !orgChoices) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, orgChoices]);

  useEffect(() => {
    if (orgSlug) {
      resolveBySlug(orgSlug);
    }
  }, [orgSlug]);

  const redirectAfterLogin = () => {
    const storedUser = localStorage.getItem('auth_user');
    if (storedUser) {
      const userData = JSON.parse(storedUser);
      if (userData.role === 'platform_admin') {
        navigate('/organization-management');
        return;
      }
    }
    navigate('/dashboard');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    const success = await login({ mobile, pin });
    if (success) {
      // After login, organizations is updated in context — read fresh from storage
      const stored = localStorage.getItem('auth_orgs');
      const orgs: AccessibleOrg[] = stored ? JSON.parse(stored) : [];
      if (orgs.length > 1) {
        // Show org picker
        setOrgChoices(orgs);
      } else {
        redirectAfterLogin();
      }
    }

    setIsLoading(false);
  };

  const handleOrgSelect = async (org: AccessibleOrg) => {
    setIsSwitching(true);
    const ok = await switchOrg(org.organizationId);
    if (ok) {
      // switchOrg does window.location.reload(), so navigate is not needed
      redirectAfterLogin();
    }
    setIsSwitching(false);
  };

  const orgName = branding.organizationName || 'Campus Management';
  const tagline = branding.tagline || 'Institution Management System';
  const logoSrc = branding.organizationLogo || '/icons/icon-192x192.png';

  const highlights = [
    { icon: GraduationCap, title: 'Students & Admissions', text: 'Manage enrolments, classes and records in one place.' },
    { icon: CalendarCheck, title: 'Attendance & Exams', text: 'Track daily attendance and publish results with ease.' },
    { icon: Wallet, title: 'Fees & Accounts', text: 'Collect fees and keep your finances organised.' },
  ];

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-2">
      {/* ── Left: branding / showcase panel (hidden on small screens) ── */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-primary via-primary to-primary/80 lg:flex lg:flex-col lg:justify-between lg:p-12 text-primary-foreground">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 -left-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <img src={logoSrc} alt={orgName} className="h-9 w-9 rounded-lg object-contain" />
          </div>
          <span className="text-lg font-semibold tracking-tight">{orgName}</span>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-bold leading-tight xl:text-4xl">
            Run your entire campus from a single dashboard.
          </h1>
          <p className="mt-4 text-base text-primary-foreground/80">
            Everything you need to manage students, staff, fees and academics —
            simple, fast and secure.
          </p>

          <div className="mt-10 space-y-5">
            {highlights.map((h) => (
              <div key={h.title} className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                  <h.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{h.title}</p>
                  <p className="text-sm text-primary-foreground/75">{h.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-sm text-primary-foreground/75">
          <ShieldCheck className="h-4 w-4" />
          Protected by enterprise-grade security &amp; encryption.
        </div>
      </div>

      {/* ── Right: login form ── */}
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary/5 via-background to-secondary/5 p-6 lg:min-h-0">
        <div className="w-full max-w-sm">
          {/* Logo for small screens */}
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <img src={logoSrc} alt={orgName} className="h-16 w-auto object-contain" />
          </div>

          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {orgChoices ? 'Choose your organisation' : `Welcome to ${orgName}`}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {orgChoices
                ? 'Select where you want to sign in.'
                : `${tagline} — sign in to continue.`}
            </p>
          </div>

          {orgChoices ? (
            <div className="space-y-3">
              {orgChoices.map((org) => (
                <button
                  key={org.organizationId}
                  onClick={() => handleOrgSelect(org)}
                  disabled={isSwitching}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    {org.logo ? (
                      <img src={org.logo} alt={org.name} className="h-10 w-10 rounded-full border object-contain" />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold">{org.name}</p>
                      <p className="text-xs capitalize text-muted-foreground">{org.role.replace(/_/g, ' ')}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
              <Button
                variant="ghost"
                className="mt-2 w-full"
                onClick={() => setOrgChoices(null)}
                disabled={isSwitching}
              >
                Back
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="mobile">Mobile Number</Label>
                <div className="relative">
                  <Smartphone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="mobile"
                    type="tel"
                    placeholder="Enter 10-digit mobile number"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    required
                    className="h-11 pl-10"
                    maxLength={10}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pin">PIN</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="pin"
                    type="password"
                    placeholder="Enter 4-6 digit PIN"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    required
                    className="h-11 pl-10"
                    maxLength={6}
                  />
                </div>
              </div>
              <Button
                type="submit"
                className="h-11 w-full text-base"
                disabled={isLoading || mobile.length !== 10 || pin.length < 4}
              >
                {isLoading ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          )}

          <p className="mt-8 text-center text-xs text-muted-foreground">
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
    </div>
  );
};

export default Login;
