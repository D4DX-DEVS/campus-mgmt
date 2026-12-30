import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, LoginCredentials } from '@/types';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { setWebsiteOrgId } from '@/services/websiteService';
import { authService, AccessibleOrg } from '@/services/authService';

interface AuthContextType {
  user: User | null;
  login: (credentials: LoginCredentials) => Promise<boolean>;
  logout: () => Promise<void>;
  isLoading: boolean;
  isAuthenticated: boolean;
  organizations: AccessibleOrg[];
  switchOrg: (organizationId: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<AccessibleOrg[]>(
    authService.getStoredOrganizations()
  );
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const isAuthenticated = !!user && authService.isAuthenticated();

  useEffect(() => {
    // Check if user is already logged in
    const initializeAuth = async () => {
      try {
        if (authService.isAuthenticated()) {
          const currentUser = authService.getCurrentUser();
          if (currentUser) {
            // Verify token is still valid by fetching profile
            try {
              const profile = await authService.getProfile();
              setUser(profile);
              // Refresh the accessible-org list in the background
              authService.getOrganizations().then(setOrganizations).catch(() => {});
            } catch (error: any) {
              if ([401, 403].includes(error.response?.status)) {
                // Token is invalid, clear storage
                await authService.logout();
                setUser(null);
              } else {
                // The server could not be reached; that is no reason to sign the user out
                setUser(currentUser);
              }
            }
          }
        }
      } catch (error) {
        console.error('Auth initialization error:', error);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (credentials: LoginCredentials): Promise<boolean> => {
    try {
      setIsLoading(true);
      const loginResponse = await authService.login(credentials);
      
      setUser(loginResponse.user);
      if (loginResponse.organizations) {
        setOrganizations(loginResponse.organizations);
      }
      
      toast({
        title: 'Welcome back!',
        description: `Logged in as ${loginResponse.user.name}`,
      });
      
      return true;
    } catch (error: any) {
      console.error('Login error:', error);
      
      toast({
        title: 'Login failed',
        description: error.response?.data?.message || error.message || 'Invalid mobile number or PIN',
        variant: 'destructive',
      });
      
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      setIsLoading(true);
      await authService.logout();
      // Logout doesn't reload the page, so drop everything loaded for this user.
      setWebsiteOrgId(null);
      queryClient.clear();
      
      setUser(null);
      setOrganizations([]);
      
      toast({
        title: 'Logged out',
        description: 'You have been successfully logged out',
      });
    } catch (error: any) {
      console.error('Logout error:', error);
      
      // Still clear local state even if API call fails
      setUser(null);
      
      toast({
        title: 'Logged out',
        description: 'You have been logged out',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const switchOrg = async (organizationId: string): Promise<boolean> => {
    try {
      if (user?.organizationId === organizationId) {
        window.location.href = '/dashboard';
        return true;
      }
      setIsLoading(true);
      const result = await authService.switchOrg(organizationId);
      setUser(result.user);
      // Branch selection is org-specific — clear it so the axios interceptor
      // doesn't inject the previous org's branchId into the new org's requests.
      localStorage.removeItem('selected_branch_id');
      // Hard-navigate to dashboard so all org-scoped contexts re-initialise with the new token
      window.location.href = '/dashboard';
      return true;
    } catch (error: any) {
      console.error('Switch org error:', error);
      toast({
        title: 'Could not switch organization',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
      setIsLoading(false);
      return false;
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      login, 
      logout, 
      isLoading, 
      isAuthenticated,
      organizations,
      switchOrg
    }}>
      {children}
    </AuthContext.Provider>
  );
};
