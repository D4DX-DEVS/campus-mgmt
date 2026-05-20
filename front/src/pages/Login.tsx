import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useOrgBranding } from '@/contexts/OrgBrandingContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, Lock } from 'lucide-react';

const Login = () => {
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { branding, resolveBySlug } = useOrgBranding();
  const navigate = useNavigate();
  const { orgSlug } = useParams<{ orgSlug?: string }>();

  useEffect(() => {
    if (orgSlug) {
      resolveBySlug(orgSlug);
    }
  }, [orgSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    const success = await login({ mobile, pin });
    if (success) {
      // Redirect platform_admin to organization management
      const storedUser = localStorage.getItem('auth_user');
      if (storedUser) {
        const userData = JSON.parse(storedUser);
        if (userData.role === 'platform_admin') {
          navigate('/organization-management');
        } else {
          navigate('/dashboard');
        }
      } else {
        navigate('/dashboard');
      }
    }
    
    setIsLoading(false);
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
              {branding.tagline || 'Institution Management System'}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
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
