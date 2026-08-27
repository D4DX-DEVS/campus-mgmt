import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageSkeleton } from '@/components/ui/page-skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useFeatureAccess } from '@/contexts/FeatureContext';
import { useCurrency } from '@/hooks/useCurrency';
import { userHasAccess } from '@/utils/accessControl';
import { useDashboardStats, usePlatformDashboard } from '@/hooks/useDashboard';
import {
  Users, UserCog, DollarSign, TrendingUp, BookOpen, Receipt,
  Search, Clock, Calendar, ArrowRight, Loader2,
  Building2, GitBranch, Shield, Activity, ClipboardList, Megaphone, NotebookPen,
  LayoutDashboard, GraduationCap, Wallet, BarChart3, CalendarCheck, Wallet2,
  TrendingDown, type LucideIcon,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';

// ─── SHARED UI HELPERS ──────────────────────────────────────────────

type StatTone = 'primary' | 'secondary' | 'green' | 'orange' | 'blue' | 'purple' | 'red';

const toneClasses: Record<StatTone, { icon: string; bg: string }> = {
  primary: { icon: 'text-primary', bg: 'bg-primary/10' },
  secondary: { icon: 'text-secondary', bg: 'bg-secondary/10' },
  green: { icon: 'text-green-600', bg: 'bg-green-500/10' },
  orange: { icon: 'text-orange-600', bg: 'bg-orange-500/10' },
  blue: { icon: 'text-blue-600', bg: 'bg-blue-500/10' },
  purple: { icon: 'text-purple-600', bg: 'bg-purple-500/10' },
  red: { icon: 'text-red-600', bg: 'bg-red-500/10' },
};

const StatCard = ({
  title,
  value,
  sub,
  icon: Icon,
  tone = 'primary',
  onClick,
}: {
  title: string;
  value: string | number;
  sub?: string;
  icon: LucideIcon;
  tone?: StatTone;
  onClick?: () => void;
}) => {
  const t = toneClasses[tone];
  return (
    <Card
      className={`transition-shadow hover:shadow-md ${onClick ? 'cursor-pointer' : ''}`}
      onClick={onClick}
    >
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${t.bg}`}>
            <Icon className={`h-4 w-4 ${t.icon}`} />
          </span>
        </div>
        <div className="mt-3 text-2xl font-bold tracking-tight">{value}</div>
        {sub && <p className="mt-1 text-xs text-muted-foreground line-clamp-1">{sub}</p>}
      </CardContent>
    </Card>
  );
};

const QuickLink = ({
  label,
  icon: Icon,
  tone = 'primary',
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  tone?: StatTone;
  onClick: () => void;
}) => {
  const t = toneClasses[tone];
  return (
    <Button
      variant="outline"
      className="h-auto flex-col items-start gap-2 p-4 hover:bg-accent"
      onClick={onClick}
    >
      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${t.bg}`}>
        <Icon className={`h-4 w-4 ${t.icon}`} />
      </span>
      <p className="text-sm font-medium">{label}</p>
    </Button>
  );
};

// ─── PLATFORM ADMIN DASHBOARD ───────────────────────────────────────

const PlatformDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: platformData, isLoading, error } = usePlatformDashboard(true);
  const d = platformData?.data;

  if (isLoading) {
    return (
      <AppLayout>
        <PageSkeleton />
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-destructive mb-4">Failed to load platform dashboard</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </AppLayout>
    );
  }

  const stats = [
    {
      title: 'Organizations',
      value: d?.organizations?.total || 0,
      sub: `${d?.organizations?.active || 0} active, ${d?.organizations?.inactive || 0} inactive`,
      icon: Building2,
      color: 'text-blue-600',
      path: '/organization-management',
    },
    {
      title: 'Total Branches',
      value: d?.branches?.total || 0,
      sub: `${d?.branches?.active || 0} active`,
      icon: GitBranch,
      color: 'text-green-600',
      path: '/branch-management',
    },
    {
      title: 'Total Users',
      value: d?.users?.total || 0,
      sub: Object.entries(d?.users?.byRole || {}).map(([r, c]) => `${c} ${r.replace('_', ' ')}`).join(', ') || 'No users',
      icon: Users,
      color: 'text-purple-600',
      path: '/user-access',
    },
    {
      title: 'Active Students',
      value: d?.students?.active || 0,
      sub: 'Across all organizations',
      icon: Shield,
      color: 'text-orange-600',
      path: undefined,
    },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <PageHeader
          title="Platform Dashboard"
          subtitle={`Welcome, ${user?.name} — Platform Admin Overview`}
          icon={LayoutDashboard}
        />

        {/* Stats Cards */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card
                key={stat.title}
                className={`hover:shadow-lg transition-shadow ${stat.path ? 'cursor-pointer' : ''}`}
                onClick={() => stat.path && navigate(stat.path)}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
                  <Icon className={`w-5 h-5 ${stat.color}`} />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{stat.value}</div>
                  <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{stat.sub}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Organizations List */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Organizations</CardTitle>
              <Button variant="outline" size="sm" onClick={() => navigate('/organization-management')}>
                View All
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {(d?.recentOrganizations || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No organizations yet</p>
                ) : (
                  d?.recentOrganizations?.map((org) => (
                    <div key={org._id} className="flex items-center justify-between pb-3 border-b last:border-b-0">
                      <div>
                        <p className="font-medium text-sm">{org.name}</p>
                        <p className="text-xs text-muted-foreground">{org.code}</p>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{org.branchCount} branches</span>
                        <span>{org.userCount} users</span>
                        <Badge variant={org.status === 'active' ? 'default' : 'secondary'} className="text-[10px]">
                          {org.status}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Activity</CardTitle>
              <Button variant="outline" size="sm" onClick={() => navigate('/activity-log')}>
                View All
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {(d?.recentActivities || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No recent activities</p>
                ) : (
                  d?.recentActivities?.slice(0, 6).map((a, i) => (
                    <div key={i} className="flex items-start gap-3 pb-3 border-b last:border-b-0">
                      <div className={`w-2 h-2 rounded-full mt-2 ${
                        a.action === 'CREATE' ? 'bg-green-500' :
                        a.action === 'UPDATE' ? 'bg-blue-500' :
                        a.action === 'DELETE' ? 'bg-red-500' : 'bg-orange-500'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{a.action} {a.module}</p>
                        <p className="text-xs text-muted-foreground truncate">{a.userName} — {a.details}</p>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(a.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Button variant="outline" className="p-4 h-auto flex-col items-start gap-2" onClick={() => navigate('/organization-management')}>
                <Building2 className="w-5 h-5 text-blue-600" />
                <p className="text-sm font-medium">Manage Organizations</p>
              </Button>
              <Button variant="outline" className="p-4 h-auto flex-col items-start gap-2" onClick={() => navigate('/branch-management')}>
                <GitBranch className="w-5 h-5 text-green-600" />
                <p className="text-sm font-medium">Manage Branches</p>
              </Button>
              <Button variant="outline" className="p-4 h-auto flex-col items-start gap-2" onClick={() => navigate('/user-access')}>
                <Users className="w-5 h-5 text-purple-600" />
                <p className="text-sm font-medium">User Access</p>
              </Button>
              <Button variant="outline" className="p-4 h-auto flex-col items-start gap-2" onClick={() => navigate('/activity-log')}>
                <Activity className="w-5 h-5 text-orange-600" />
                <p className="text-sm font-medium">Activity Log</p>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

// ─── BRANCH-LEVEL DASHBOARD (org_admin, branch_admin, etc.) ─────────

const BranchDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const quickMenuItems = [
    { label: 'Students', path: '/students', icon: Users, description: 'Academic: Manage student records', permission: { module: 'students' } },
    { label: 'Staff', path: '/staff', icon: UserCog, description: 'Academic: Manage staff information', permission: { module: 'staff' } },
    { label: 'Textbook Indents', path: '/textbook-indents', icon: BookOpen, description: 'Academic: Manage textbook indents', permission: { module: 'textbooks' } },
    { label: 'Fee Management', path: '/fees', icon: DollarSign, description: 'Financial: Collect and manage fees', permission: { module: 'fees' } },
    { label: 'Payroll', path: '/payroll', icon: Receipt, description: 'Financial: Staff salary management', permission: { module: 'payroll' } },
    { label: 'Expenses', path: '/expenses', icon: Receipt, description: 'Financial: Track school expenses', permission: { module: 'expenses' } },
    { label: 'Reports', path: '/reports', icon: TrendingUp, description: 'Analytics: View reports and insights', permission: { module: 'reports' } },
    { label: 'Activity Log', path: '/activity-log', icon: Clock, description: 'Analytics: View system activities', permission: { module: 'activity_logs' } },
    { label: 'Classes', path: '/classes', icon: Users, description: 'Master Data: Manage class structures', permission: { module: 'classes' } },
    { label: 'Divisions', path: '/divisions', icon: Users, description: 'Master Data: Manage class divisions', permission: { module: 'divisions' } },
    { label: 'Departments', path: '/departments', icon: UserCog, description: 'Master Data: Manage departments', permission: { module: 'departments' } },
    { label: 'Text Books', path: '/textbooks', icon: BookOpen, description: 'Master Data: Manage textbook inventory', permission: { module: 'textbooks' } },
    { label: 'User Access', path: '/user-access', icon: UserCog, description: 'Admin: Manage user permissions', permission: { roles: ['org_admin' as const] } },
    { label: 'Branch Management', path: '/branch-management', icon: Users, description: 'Admin: Manage branches', permission: { roles: ['org_admin' as const] } },
  ];

  const filteredMenuItems = quickMenuItems
    .filter((item) => userHasAccess(user, item.permission))
    .filter((item) =>
      item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase())
    );

  const handleQuickNavigation = (path: string) => {
    navigate(path);
    setSearchQuery('');
    setShowQuickMenu(false);
  };

  const formatLastLogin = (lastLogin?: string) => {
    if (!lastLogin) return 'First time login';
    const date = new Date(lastLogin);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    if (diffInHours < 1) return 'Just now';
    if (diffInHours < 24) return `${diffInHours} hours ago`;
    if (diffInHours < 48) return 'Yesterday';
    return date.toLocaleDateString();
  };

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const { data: dashboardData, isLoading, error } = useDashboardStats();
  const { formatCurrency } = useCurrency();
  const { isModuleEnabled } = useFeatureAccess();
  const d = dashboardData?.data;

  const can = (module: string) =>
    userHasAccess(user, { module }) && isModuleEnabled(module);
  const canStudents = can('students');
  const canStaff = can('staff');
  const canFees = can('fees');
  const canExpenses = can('expenses');
  const canPayroll = can('payroll');
  const canTextbooks = can('textbooks');
  const canReports = can('reports');

  const netIncome = (d?.fees?.totalCollection || 0) - (d?.expenses?.totalExpenses || 0);

  // Build the available tabs based on the current user's access.
  const tabs = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboard, show: true },
    { value: 'academics', label: 'Academics', icon: GraduationCap, show: canStudents || canTextbooks },
    { value: 'finance', label: 'Finance', icon: Wallet, show: canFees || canExpenses },
    { value: 'people', label: 'People', icon: Users, show: canStaff || canPayroll },
  ].filter((t) => t.show);

  const [activeTab, setActiveTab] = useState('overview');

  const renderError = () => (
    <div className="text-center py-12">
      <p className="text-destructive mb-4">Failed to load dashboard data</p>
      <Button onClick={() => window.location.reload()}>Retry</Button>
    </div>
  );

  const renderLoading = () => (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="w-8 h-8 animate-spin" />
      <span className="ml-2">Loading dashboard data...</span>
    </div>
  );

  const recentActivitiesCard = (
    <Card>
      <CardHeader><CardTitle className="text-base">Recent Activities</CardTitle></CardHeader>
      <CardContent>
        <div className="space-y-3">
          {d?.recentActivities?.slice(0, 5).map((activity, index) => (
            <div key={index} className="flex items-start gap-3 pb-3 border-b last:border-b-0">
              <div className={`w-2 h-2 rounded-full mt-2 ${
                activity.action === 'CREATE' ? 'bg-primary' :
                activity.action === 'UPDATE' ? 'bg-secondary' :
                activity.action === 'DELETE' ? 'bg-destructive' : 'bg-orange-500'
              }`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{activity.action} {activity.module}</p>
                <p className="text-xs text-muted-foreground truncate">{activity.details}</p>
              </div>
              <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(activity.timestamp).toLocaleDateString()}</span>
            </div>
          )) || (
            <div className="text-center py-4"><p className="text-sm text-muted-foreground">No recent activities</p></div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <PageHeader
            title="Dashboard"
            icon={LayoutDashboard}
            subtitle={
              <span className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <span>{getGreeting()}, {user?.name}!</span>
                <span className="flex items-center gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>{currentTime.toLocaleDateString()} {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <span className="hidden sm:flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    <span>Last login: {formatLastLogin(user?.lastLogin)}</span>
                  </span>
                  <Badge variant="outline" className="text-xs">{user?.role}</Badge>
                </span>
              </span>
            }
          />

          <div className="relative w-full lg:w-80">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                placeholder="Quick search menus..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setShowQuickMenu(e.target.value.length > 0); }}
                onFocus={() => setShowQuickMenu(searchQuery.length > 0)}
                onBlur={() => setTimeout(() => setShowQuickMenu(false), 200)}
                className="pl-10"
              />
            </div>
            {showQuickMenu && filteredMenuItems.length > 0 && (
              <Card className="absolute top-full left-0 right-0 mt-2 z-50 max-h-80 overflow-y-auto">
                <CardContent className="p-2">
                  {filteredMenuItems.slice(0, 8).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button key={item.path} onClick={() => handleQuickNavigation(item.path)} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-accent transition-colors text-left">
                        <Icon className="w-5 h-5 text-primary" />
                        <div className="flex-1">
                          <p className="font-medium text-sm">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.description}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-muted-foreground" />
                      </button>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {isLoading ? renderLoading() : error ? renderError() : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="h-auto flex-wrap justify-start gap-1 bg-muted/60 p-1">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <TabsTrigger key={t.value} value={t.value} className="gap-1.5 px-3 py-1.5 text-sm">
                    <Icon className="h-4 w-4" /> {t.label}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            {/* ── Overview ─────────────────────────────── */}
            <TabsContent value="overview" className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {canStudents && (
                  <StatCard title="Students" value={d?.students?.total?.toLocaleString() || '0'} sub={`${d?.students?.active || 0} active`} icon={Users} tone="primary" onClick={() => navigate('/students')} />
                )}
                {canStaff && (
                  <StatCard title="Staff" value={d?.staff?.total?.toLocaleString() || '0'} sub={`${d?.staff?.active || 0} active`} icon={UserCog} tone="secondary" onClick={() => navigate('/staff')} />
                )}
                {canFees && (
                  <StatCard title="Fee Collection" value={formatCurrency(d?.fees?.totalCollection || 0)} sub={`${formatCurrency(d?.fees?.monthlyCollection || 0)} this month`} icon={DollarSign} tone="green" onClick={() => navigate('/fees')} />
                )}
                {canExpenses && (
                  <StatCard title="Expenses" value={formatCurrency(d?.expenses?.monthlyExpenses || 0)} sub={`${formatCurrency(d?.expenses?.totalExpenses || 0)} total`} icon={Receipt} tone="orange" onClick={() => navigate('/expenses')} />
                )}
                {canTextbooks && (
                  <StatCard title="Text Books" value={d?.textbooks?.totalBooks?.toLocaleString() || '0'} sub={`${d?.textbooks?.availableBooks || 0} available`} icon={BookOpen} tone="blue" onClick={() => navigate('/textbooks')} />
                )}
                {(canFees || canExpenses) && (
                  <StatCard title="Net Income" value={formatCurrency(netIncome)} sub="Total profit / loss" icon={netIncome >= 0 ? TrendingUp : TrendingDown} tone={netIncome >= 0 ? 'purple' : 'red'} />
                )}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {recentActivitiesCard}
                <Card>
                  <CardHeader><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {canStudents && <QuickLink label="Students" icon={Users} tone="primary" onClick={() => navigate('/students')} />}
                      {canFees && <QuickLink label="Collect Fee" icon={DollarSign} tone="green" onClick={() => navigate('/fees')} />}
                      {canStaff && <QuickLink label="Staff" icon={UserCog} tone="secondary" onClick={() => navigate('/staff')} />}
                      {canExpenses && <QuickLink label="Add Expense" icon={Receipt} tone="orange" onClick={() => navigate('/expenses')} />}
                      {canReports && <QuickLink label="Reports" icon={TrendingUp} tone="purple" onClick={() => navigate('/reports')} />}
                      <QuickLink label="Attendance" icon={CalendarCheck} tone="blue" onClick={() => navigate('/attendance')} />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* ── Academics ────────────────────────────── */}
            <TabsContent value="academics" className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard title="Total Students" value={d?.students?.total?.toLocaleString() || '0'} sub="Enrolled students" icon={Users} tone="primary" onClick={() => navigate('/students')} />
                <StatCard title="Active Students" value={d?.students?.active?.toLocaleString() || '0'} sub="Currently studying" icon={GraduationCap} tone="green" />
                <StatCard title="Inactive" value={d?.students?.inactive?.toLocaleString() || '0'} sub="Not active" icon={Users} tone="red" />
                {canTextbooks && (
                  <StatCard title="Text Books" value={d?.textbooks?.totalBooks?.toLocaleString() || '0'} sub={`${d?.textbooks?.availableBooks || 0} available`} icon={BookOpen} tone="blue" onClick={() => navigate('/textbooks')} />
                )}
              </div>
              <Card>
                <CardHeader><CardTitle className="text-base">Academic Tools</CardTitle></CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <QuickLink label="Students" icon={Users} tone="primary" onClick={() => navigate('/students')} />
                    <QuickLink label="Classes" icon={GraduationCap} tone="secondary" onClick={() => navigate('/classes')} />
                    <QuickLink label="Attendance" icon={CalendarCheck} tone="green" onClick={() => navigate('/attendance')} />
                    <QuickLink label="Exams" icon={ClipboardList} tone="purple" onClick={() => navigate('/exams')} />
                    <QuickLink label="Progress Card" icon={BarChart3} tone="blue" onClick={() => navigate('/progress-card')} />
                    {canTextbooks && <QuickLink label="Text Books" icon={BookOpen} tone="orange" onClick={() => navigate('/textbooks')} />}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ── Finance ──────────────────────────────── */}
            <TabsContent value="finance" className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {canFees && <StatCard title="Total Collected" value={formatCurrency(d?.fees?.totalCollection || 0)} sub="All time" icon={Wallet} tone="green" onClick={() => navigate('/fees')} />}
                {canFees && <StatCard title="This Month" value={formatCurrency(d?.fees?.monthlyCollection || 0)} sub="Fee collection" icon={DollarSign} tone="primary" />}
                {canFees && <StatCard title="This Year" value={formatCurrency(d?.fees?.yearlyCollection || 0)} sub="Fee collection" icon={TrendingUp} tone="secondary" />}
                {canExpenses && <StatCard title="Total Expenses" value={formatCurrency(d?.expenses?.totalExpenses || 0)} sub="All time" icon={Receipt} tone="orange" onClick={() => navigate('/expenses')} />}
                {canExpenses && <StatCard title="Monthly Expense" value={formatCurrency(d?.expenses?.monthlyExpenses || 0)} sub="This month" icon={TrendingDown} tone="red" />}
                <StatCard title="Net Income" value={formatCurrency(netIncome)} sub="Profit / loss" icon={netIncome >= 0 ? TrendingUp : TrendingDown} tone={netIncome >= 0 ? 'purple' : 'red'} />
              </div>
              <Card>
                <CardHeader><CardTitle className="text-base">Finance Tools</CardTitle></CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {canFees && <QuickLink label="Fees" icon={DollarSign} tone="green" onClick={() => navigate('/fees')} />}
                    {canExpenses && <QuickLink label="Expenses" icon={Receipt} tone="orange" onClick={() => navigate('/expenses')} />}
                    {canPayroll && <QuickLink label="Payroll" icon={Wallet2} tone="secondary" onClick={() => navigate('/payroll')} />}
                    <QuickLink label="Day Book" icon={BookOpen} tone="primary" onClick={() => navigate('/accounting/daybook')} />
                    <QuickLink label="Ledger" icon={ClipboardList} tone="blue" onClick={() => navigate('/accounting/ledger')} />
                    <QuickLink label="Balance Sheet" icon={BarChart3} tone="purple" onClick={() => navigate('/accounting/balance-sheet')} />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ── People ───────────────────────────────── */}
            <TabsContent value="people" className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {canStaff && <StatCard title="Total Staff" value={d?.staff?.total?.toLocaleString() || '0'} sub="All staff members" icon={UserCog} tone="secondary" onClick={() => navigate('/staff')} />}
                {canStaff && <StatCard title="Active Staff" value={d?.staff?.active?.toLocaleString() || '0'} sub="Currently working" icon={Users} tone="green" />}
                {canPayroll && <StatCard title="Monthly Salary" value={formatCurrency(d?.staff?.totalSalary || 0)} sub="Total payroll" icon={Wallet2} tone="orange" onClick={() => navigate('/payroll')} />}
              </div>
              <Card>
                <CardHeader><CardTitle className="text-base">People Tools</CardTitle></CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {canStaff && <QuickLink label="Staff" icon={UserCog} tone="secondary" onClick={() => navigate('/staff')} />}
                    {canPayroll && <QuickLink label="Payroll" icon={Wallet2} tone="orange" onClick={() => navigate('/payroll')} />}
                    <QuickLink label="Departments" icon={Building2} tone="primary" onClick={() => navigate('/departments')} />
                    <QuickLink label="Designations" icon={Shield} tone="blue" onClick={() => navigate('/designations')} />
                    <QuickLink label="Leave Requests" icon={Clock} tone="purple" onClick={() => navigate('/staff-leave-requests')} />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </AppLayout>
  );
};

// ─── TEACHER DASHBOARD ──────────────────────────────────────────────

const TeacherDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const quickActions = [
    { label: 'My Schedule', path: '/my-schedule', icon: Calendar, description: 'View your class timetable', color: 'text-blue-600' },
    { label: 'Mark Attendance', path: '/attendance', icon: Users, description: 'Mark student attendance', color: 'text-green-600' },
    { label: 'LMS Content', path: '/lms/chapters', icon: BookOpen, description: 'Manage lessons & content', color: 'text-purple-600' },
    { label: 'Assessments', path: '/lms/assessments', icon: ClipboardList, description: 'Create quizzes & assignments', color: 'text-indigo-600' },
    { label: 'Homework', path: '/homework', icon: NotebookPen, description: 'Assign daily homework', color: 'text-teal-600' },
    { label: 'Announcements', path: '/announcements', icon: Megaphone, description: 'Post announcements', color: 'text-yellow-600' },
    { label: 'My Leave', path: '/staff-leave-requests', icon: Clock, description: 'Apply for or track leave', color: 'text-orange-600' },
    { label: 'Attendance Report', path: '/attendance-report', icon: TrendingUp, description: 'View attendance reports', color: 'text-red-600' },
  ];

  return (
    <AppLayout>
      <div className="min-w-0 space-y-6">
        <PageHeader
          title="Teacher Dashboard"
          icon={LayoutDashboard}
          subtitle={
            <span className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span>{getGreeting()}, {user?.name}!</span>
              <span className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>{currentTime.toLocaleDateString()} {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </span>
            </span>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.path}
                    variant="outline"
                    className="h-full min-w-0 w-full flex-col items-start gap-3 whitespace-normal p-3 sm:p-6 hover:bg-accent"
                    onClick={() => navigate(action.path)}
                  >
                    <Icon className={`w-6 h-6 shrink-0 ${action.color}`} />
                    <div className="min-w-0 w-full text-left">
                      <p className="text-sm font-medium break-words">{action.label}</p>
                      <p className="text-xs text-muted-foreground whitespace-normal break-words">
                        {action.description}
                      </p>
                    </div>
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

// ─── STUDENT DASHBOARD ──────────────────────────────────────────────

const StudentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const quickActions = [
    { label: 'My Timetable', path: '/my-timetable', icon: Calendar, description: 'View your class schedule', color: 'text-blue-600' },
    { label: 'My Attendance', path: '/my-attendance', icon: Users, description: 'Check your attendance record', color: 'text-green-600' },
    { label: 'My Marks', path: '/my-marks', icon: BookOpen, description: 'View your exam results', color: 'text-purple-600' },
    { label: 'My Fees', path: '/my-fees', icon: DollarSign, description: 'View fee payments & dues', color: 'text-orange-600' },
    { label: 'My Learning', path: '/lms/my-learning', icon: BookOpen, description: 'Assignments & course content', color: 'text-indigo-600' },
    { label: 'My Homework', path: '/my-homework', icon: NotebookPen, description: 'View daily homework', color: 'text-teal-600' },
    { label: 'Announcements', path: '/announcements', icon: Megaphone, description: 'School announcements', color: 'text-yellow-600' },
    { label: 'Leave Requests', path: '/leave-requests', icon: Clock, description: 'Submit or view leave requests', color: 'text-red-600' },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <PageHeader
          title="Student Dashboard"
          icon={LayoutDashboard}
          subtitle={
            <span className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span>{getGreeting()}, {user?.name}!</span>
              <span className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>{currentTime.toLocaleDateString()} {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </span>
            </span>
          }
        />

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Button
                    key={action.path}
                    variant="outline"
                    className="p-6 h-auto flex-col items-start gap-3 hover:bg-accent"
                    onClick={() => navigate(action.path)}
                  >
                    <Icon className={`w-6 h-6 ${action.color}`} />
                    <div className="text-left">
                      <p className="text-sm font-medium">{action.label}</p>
                      <p className="text-xs text-muted-foreground">{action.description}</p>
                    </div>
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

// ─── MAIN DASHBOARD (routes based on role) ──────────────────────────

const Dashboard = () => {
  const { user } = useAuth();

  if (user?.role === 'platform_admin') {
    return <PlatformDashboard />;
  }

  if (user?.role === 'student') {
    return <StudentDashboard />;
  }

  if (user?.role === 'teacher') {
    return <TeacherDashboard />;
  }

  return <BranchDashboard />;
};

export default Dashboard;
