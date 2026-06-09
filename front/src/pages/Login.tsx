import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgBranding } from '@/contexts/OrgBrandingContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, Lock, Building2, ChevronRight } from 'lucide-react';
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

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-secondary/5 p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="space-y-4 text-center">
          <div className="mx-auto flex justify-center">
            {branding.organizationLogo ? (
              <img src={branding.organizationLogo} alt={branding.organizationName} className="h-20 w-auto object-contain" />
            ) : (
              <img src="/logoo.png" alt={branding.organizationName} className="h-20 w-auto object-contain" />
            )}
          </div>
          <div>
            <CardTitle className="text-3xl font-bold">{branding.organizationName}</CardTitle>
            <CardDescription className="text-base mt-2">
              {orgChoices ? 'Select your organization' : (branding.tagline || 'Institution Management System')}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {orgChoices ? (
            <div className="space-y-3">
              {orgChoices.map((org) => (
                <button
                  key={org.organizationId}
                  onClick={() => handleOrgSelect(org)}
                  disabled={isSwitching}
                  className="w-full flex items-center justify-between gap-3 p-4 rounded-lg border border-border hover:bg-accent hover:text-accent-foreground transition-colors text-left disabled:opacity-60"
                >
                  <div className="flex items-center gap-3">
                    {org.logo ? (
                      <img src={org.logo} alt={org.name} className="h-10 w-10 rounded-full object-contain border" />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-sm">{org.name}</p>
                      <p className="text-xs text-muted-foreground capitalize">{org.role.replace(/_/g, ' ')}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                </button>
              ))}
              <Button
                variant="ghost"
                className="w-full mt-2"
                onClick={() => setOrgChoices(null)}
                disabled={isSwitching}
              >
                Back
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mobile">Mobile Number</Label>
              <div className="relative">
                <Smartphone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  id="mobile"
                  type="tel"
                  placeholder="Enter 10-digit mobile number"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  required
                  className="pl-10"
                  maxLength={10}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pin">PIN</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  id="pin"
                  type="password"
                  placeholder="Enter 4-6 digit PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  className="pl-10"
                  maxLength={6}
                />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={isLoading || mobile.length !== 10 || pin.length < 4}>
              {isLoading ? 'Logging in...' : 'Login'}
            </Button>
          </form>
          )}
          
          {/* <div className="mt-6 p-4 bg-muted/50 rounded-lg">
            <div className="mt-1">
              <p className="text-xs text-muted-foreground">
                Make sure the backend API is running on port 8000
              </p>
            </div>
          </div> */}
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;
