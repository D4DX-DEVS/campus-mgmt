import { ReactNode } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useBranchContext } from '@/contexts/BranchContext';
import { ChatNavButton } from '@/components/layout/ChatNavButton';
import { ScrollArea } from '@/components/ui/scroll-area';import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  LayoutDashboard,
  Users,
  UserCog,
  DollarSign,
  Receipt,
  FileText,
  BookOpen,
  TrendingUp,
  LogOut,
  Menu,
  X,
  GraduationCap,
  Settings,
  ChevronDown,
  ChevronRight,
  Building2,
  Activity,
  Briefcase,
  Search,
  Wallet,
  BarChart3,
  Book,
  BarChart,
  MapPin,
  Tags,
  GitBranch,
  ClipboardList,
  PenLine,
  Calendar,
  ArrowUpCircle,
  BookMarked,
  BarChart2,
  FileCheck,
  CalendarCheck,
  CalendarMinus,
  Globe,
  School,
  Download,
  Clock,
  Grid3X3,
  CircleHelp,
  BookOpenCheck,
  Layers,
  ListChecks,
  Clipboard,
  Library,
  Trophy,
  Copy,
  DollarSign as WalletIcon,
  Megaphone,
  MessagesSquare,
  NotebookPen,
  UserCheck,
  Tag,
  Shield,
  ShieldAlert,
  ImageIcon,
  Frame,
  Quote,
  Mail,
  Award,
  IdCard,
  FileSignature,
  Newspaper,
  Stamp,
  UserPlus,
  CalendarDays,
  BedDouble,
  HeartPulse,
  Package,
  MessageCircle,
  Baby,
  Sparkles,
  Palette,
  Globe2,
} from 'lucide-react';
import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useConfirmation } from '@/hooks/useConfirmation';
import { PermissionAction, userHasAccess } from '@/utils/accessControl';
import { UserRole } from '@/types';
import { useOrgBranding } from '@/contexts/OrgBrandingContext';
import { useFeatureAccess } from '@/contexts/FeatureContext';
import { apiClient } from '@/lib/api';
import { CopilotButton } from '@/components/copilot/CopilotButton';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { Button } from '@/components/ui/button';

interface AppLayoutProps {
  children: ReactNode;
}

type MenuItem = {
  icon: LucideIcon;
  label: string;
  path: string;
  group?: string;
  permission?: {
    module?: string;
    action?: PermissionAction;
    roles?: UserRole[];
  };
};

const getStoredBoolean = (key: string, defaultValue: boolean) => {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === null) return defaultValue;
    return stored === 'true';
  } catch {
    return defaultValue;
  }
};

const setStoredBoolean = (key: string, value: boolean) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {}
};

// ─── MENU DEFINITIONS ───────────────────────────────────────────────

// Platform Admin menus (god-level)
const platformAdminItems: MenuItem[] = [
  { icon: Building2, label: 'Organizations', path: '/organization-management', permission: { roles: ['platform_admin'] } },
  { icon: GitBranch, label: 'Branch Management', path: '/branch-management', permission: { roles: ['platform_admin'] } },
  { icon: School, label: 'Org Templates', path: '/org-templates', permission: { roles: ['platform_admin'] } },
  { icon: Download, label: 'Import to Branch', path: '/branch-import', permission: { roles: ['platform_admin'] } },
  { icon: UserCog, label: 'User Access', path: '/user-access', permission: { roles: ['platform_admin'] } },
  { icon: Shield, label: 'Roles & Permissions', path: '/roles', permission: { roles: ['platform_admin'] } },
  { icon: Activity, label: 'Activity Log', path: '/activity-log', permission: { roles: ['platform_admin'] } },
];

// Org Admin menus (org-level view)
const orgAdminItems: MenuItem[] = [
  { icon: GitBranch, label: 'Branch Management', path: '/branch-management', permission: { roles: ['org_admin'] } },
  { icon: School, label: 'Org Templates', path: '/org-templates', permission: { roles: ['org_admin'] } },
  { icon: Download, label: 'Import to Branch', path: '/branch-import', permission: { roles: ['org_admin'] } },
  { icon: UserCog, label: 'User Access', path: '/user-access', permission: { roles: ['org_admin'] } },
  { icon: Shield, label: 'Roles & Permissions', path: '/roles', permission: { roles: ['org_admin'] } },
];

// Website (public marketing site) — platform & org admins.
// Grouped + ordered by the natural workflow: first set up the site, then add
// content, then publish/go live.
const websiteItems: MenuItem[] = [
  // 1) Setup — a single entry that opens the Theme / Layout / Menu / Pages page
  { icon: Settings, label: 'Setup Settings', path: '/website/theme', group: 'Setup', permission: { roles: ['platform_admin', 'org_admin'] } },

  // 2) Content — each item is its own sub-menu of Website
  { icon: FileText, label: 'Content', path: '/website/content', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: ImageIcon, label: 'Banners', path: '/website/banners', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Building2, label: 'Facilities', path: '/website/facilities', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Trophy, label: 'Features', path: '/website/features', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Calendar, label: 'Programs', path: '/website/programs', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Frame, label: 'Gallery', path: '/website/gallery', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Quote, label: 'Testimonials', path: '/website/testimonials', group: 'Content', permission: { roles: ['platform_admin', 'org_admin'] } },

  // 3) Engage — each item is its own sub-menu of Website
  { icon: Mail, label: 'Messages', path: '/website/messages', group: 'Engage', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Globe, label: 'Domain', path: '/domain-management', group: 'Engage', permission: { roles: ['platform_admin', 'org_admin'] } },
];

// Design Studio (maker tools) — platform & org admins
const designStudioItems: MenuItem[] = [
  { icon: Award, label: 'Certificate Maker', path: '/makers/certificate', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: IdCard, label: 'ID Card Maker', path: '/makers/id-card', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: FileSignature, label: 'Letter / TC', path: '/makers/letter', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: ImageIcon, label: 'Poster Maker', path: '/makers/poster', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: FileCheck, label: 'Progress Report', path: '/makers/progress-report', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Newspaper, label: 'Notice Board', path: '/makers/notice-board', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Frame, label: 'Photo Frame', path: '/makers/photo-frame', permission: { roles: ['platform_admin', 'org_admin'] } },
  { icon: Stamp, label: 'Signatories', path: '/signatories', permission: { roles: ['platform_admin', 'org_admin'] } },
];

// ── SCHOOL MANAGEMENT ────────────────────────────────────────────────

const peopleItems: MenuItem[] = [
  { icon: Users, label: 'Students', path: '/students', permission: { module: 'students' } },
  { icon: UserCog, label: 'Staff', path: '/staff', permission: { module: 'staff' } },
];

const academicSetupItems: MenuItem[] = [
  { icon: GraduationCap, label: 'Classes', path: '/classes', permission: { module: 'classes' } },
  { icon: Users, label: 'Divisions', path: '/divisions', permission: { module: 'divisions' } },
  { icon: BookMarked, label: 'Subjects', path: '/subjects', permission: { module: 'classes' } },
  { icon: Calendar, label: 'Academic Years', path: '/academic-years', permission: { module: 'classes' } },
  { icon: UserCheck, label: 'Teacher Allocations', path: '/teacher-allocations', permission: { roles: ['branch_admin', 'org_admin', 'platform_admin'] } },
  { icon: BookOpen, label: 'Text Books', path: '/textbooks', permission: { module: 'textbooks' } },
  { icon: BookOpen, label: 'Textbook Indents', path: '/textbook-indents', permission: { module: 'textbooks' } },
  { icon: Clock, label: 'Timetable Configs', path: '/timetable-configs', permission: { module: 'timetable', action: 'update' } },
  { icon: Grid3X3, label: 'Timetable', path: '/timetable', permission: { module: 'timetable', action: 'update' } },
];

const examItems: MenuItem[] = [
  { icon: ClipboardList, label: 'Exams', path: '/exams', permission: { module: 'exams' } },
  { icon: PenLine, label: 'Mark Entry', path: '/mark-entry', permission: { module: 'marks' } },
  { icon: BarChart2, label: 'Exam Score', path: '/exam-score', permission: { module: 'marks' } },
  { icon: FileCheck, label: 'Progress Card', path: '/progress-card', permission: { module: 'marks' } },
  { icon: ArrowUpCircle, label: 'Promotion', path: '/student-promotion', permission: { module: 'promotions', action: 'update' } },
];

const attendanceItems: MenuItem[] = [
  { icon: CalendarCheck, label: 'Mark Attendance', path: '/attendance', permission: { module: 'attendance' } },
  { icon: BarChart2, label: 'Attendance Report', path: '/attendance-report', permission: { module: 'attendance' } },
  { icon: CalendarMinus, label: 'Leave Requests', path: '/leave-requests', permission: { module: 'leave_requests' } },
  { icon: CalendarMinus, label: 'Leave Requests', path: '/leave-requests', permission: { roles: ['student'] } },
  { icon: CalendarMinus, label: 'Staff Leave', path: '/staff-leave-requests', permission: { module: 'staff', action: 'update' } },
  { icon: Clock, label: 'My Leave', path: '/staff-leave-requests', permission: { roles: ['teacher', 'staff'] } },
  { icon: Grid3X3, label: 'My Schedule', path: '/my-schedule', permission: { roles: ['teacher'] } },
  { icon: NotebookPen, label: 'Homework', path: '/homework', permission: { module: 'homework' } },
  { icon: Grid3X3, label: 'My Timetable', path: '/my-timetable', permission: { roles: ['student'] } },
];

// ── FINANCE & ACCOUNTING ─────────────────────────────────────────────

// ── LMS (Learning Management) ────────────────────────────────────────

const lmsTeacherItems: MenuItem[] = [
  { icon: Layers, label: 'Chapters', path: '/lms/chapters', permission: { module: 'lms' } },
  { icon: Library, label: 'Content Library', path: '/lms/content-library', permission: { module: 'lms' } },
  { icon: Calendar, label: 'Schedule', path: '/lms/schedule', permission: { module: 'lms' } },
  { icon: CalendarCheck, label: 'Calendar', path: '/lms/calendar', permission: { module: 'lms' } },
  { icon: ListChecks, label: 'Assessments', path: '/lms/assessments', permission: { module: 'lms' } },
  { icon: Clipboard, label: 'Question Pools', path: '/lms/question-pools', permission: { module: 'lms' } },
  { icon: FileCheck, label: 'Submissions', path: '/lms/submissions', permission: { module: 'lms' } },
  { icon: BarChart2, label: 'LMS Reports', path: '/lms/reports', permission: { module: 'lms' } },
  { icon: Trophy, label: 'Progress Dashboard', path: '/lms/progress', permission: { module: 'lms' } },
  { icon: Copy, label: 'Clone Content', path: '/lms/clone', permission: { roles: ['platform_admin', 'org_admin', 'branch_admin'] } },
];

const lmsStudentItems: MenuItem[] = [
  { icon: BookOpenCheck, label: 'My Learning', path: '/lms/my-learning', permission: { roles: ['student'] } },
];

// ── STUDENT SELF-SERVICE ─────────────────────────────────────────────

const studentSelfServiceItems: MenuItem[] = [
  { icon: CalendarCheck, label: 'My Attendance', path: '/my-attendance', permission: { roles: ['student'] } },
  { icon: BookMarked, label: 'My Marks', path: '/my-marks', permission: { roles: ['student'] } },
  { icon: WalletIcon, label: 'My Fees', path: '/my-fees', permission: { roles: ['student'] } },
  { icon: Library, label: 'My Books', path: '/my-books', permission: { roles: ['student'] } },
  { icon: NotebookPen, label: 'My Homework', path: '/my-homework', permission: { roles: ['student'] } },
];

// ── FINANCE & ACCOUNTING ─────────────────────────────────────────────

const financeItems: MenuItem[] = [
  { icon: DollarSign, label: 'Fee Management', path: '/fees', permission: { module: 'fees' } },
  { icon: Settings, label: 'Fee Structures', path: '/fee-structures', permission: { module: 'fees' } },
  { icon: Tags, label: 'Fee Types', path: '/fee-type-configs', permission: { module: 'fees' } },
  { icon: Tags, label: 'Coupons', path: '/coupons', permission: { module: 'fees' } },
  { icon: Receipt, label: 'Payroll', path: '/payroll', permission: { module: 'payroll' } },
  { icon: FileText, label: 'Expenses', path: '/expenses', permission: { module: 'expenses' } },
  { icon: Receipt, label: 'Expense Categories', path: '/expense-categories', permission: { module: 'expenses' } },
  { icon: TrendingUp, label: 'Income', path: '/income', permission: { module: 'income' } },
  { icon: TrendingUp, label: 'Income Categories', path: '/income-categories', permission: { module: 'income' } },
];

const accountingItems: MenuItem[] = [
  { icon: Book, label: 'Day Book', path: '/accounting/daybook', permission: { module: 'accounting' } },
  { icon: FileText, label: 'Ledger', path: '/accounting/ledger', permission: { module: 'accounting' } },
  { icon: Receipt, label: 'Fee Details', path: '/accounting/fee-details', permission: { module: 'accounting' } },
  { icon: BarChart, label: 'Balance Sheet', path: '/accounting/balance-sheet', permission: { module: 'accounting' } },
  { icon: TrendingUp, label: 'Annual Report', path: '/accounting/annual-report', permission: { module: 'accounting' } },
  { icon: Tag, label: 'Discount Report', path: '/accounting/discount-report', permission: { module: 'accounting' } },
];

// ── SYSTEM ───────────────────────────────────────────────────────────

const reportsItems: MenuItem[] = [
  { icon: TrendingUp, label: 'Reports', path: '/reports', permission: { module: 'reports' } },
  { icon: Activity, label: 'Activity Log', path: '/activity-log', permission: { module: 'activity_logs' } },
];

const adminItems: MenuItem[] = [
  { icon: Building2, label: 'Departments', path: '/departments', permission: { module: 'departments' } },
  { icon: Briefcase, label: 'Designations', path: '/designations', permission: { module: 'designations' } },
  { icon: Tags, label: 'Staff Categories', path: '/staff-categories', permission: { module: 'staff' } },
  { icon: MapPin, label: 'Transport Routes', path: '/transport-routes', permission: { module: 'transport_routes' } },
  { icon: UserCog, label: 'User Access', path: '/user-access', permission: { roles: ['branch_admin'] } },
];

// ── OPERATIONS (campus operations modules) ───────────────────────────

const operationsItems: MenuItem[] = [
  { icon: UserPlus, label: 'Admissions', path: '/admissions', permission: { module: 'admissions' } },
  { icon: ClipboardList, label: 'Forms & Leads', path: '/forms', permission: { module: 'admissions' } },
  { icon: CalendarDays, label: 'Academic Calendar', path: '/academic-calendar', permission: { module: 'calendar' } },
  { icon: BedDouble, label: 'Hostel', path: '/hostel', permission: { module: 'hostel' } },
  { icon: HeartPulse, label: 'Health Records', path: '/health', permission: { module: 'health' } },
  { icon: Package, label: 'Inventory & Assets', path: '/inventory', permission: { module: 'inventory' } },
  { icon: ShieldAlert, label: 'Discipline', path: '/discipline', permission: { module: 'discipline' } },
  { icon: Library, label: 'Library', path: '/library', permission: { module: 'library' } },
  { icon: MessageCircle, label: 'Communication', path: '/communication', permission: { module: 'communication' } },
];

// ── PARENT SELF-SERVICE ──────────────────────────────────────────────

const parentItems: MenuItem[] = [
  { icon: Baby, label: 'My Children', path: '/parent', permission: { roles: ['parent'] } },
];

// ─── COMPONENT ──────────────────────────────────────────────────────

export const AppLayout = ({ children }: AppLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, organizations, switchOrg } = useAuth();
  const { branches, selectedBranch, selectedBranchId, switchBranch } = useBranchContext();
  const { branding } = useOrgBranding();
  const { isModuleEnabled } = useFeatureAccess();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => getStoredBoolean('sidebar:isOpen', false));
  const [isPeopleOpen, setIsPeopleOpen] = useState(() => getStoredBoolean('sidebar:people', false));
  const [isAcademicSetupOpen, setIsAcademicSetupOpen] = useState(() => getStoredBoolean('sidebar:academicSetup', false));
  const [isExamOpen, setIsExamOpen] = useState(() => getStoredBoolean('sidebar:exam', false));
  const [isAttendanceOpen, setIsAttendanceOpen] = useState(() => getStoredBoolean('sidebar:attendance', false));
  const [isFinanceOpen, setIsFinanceOpen] = useState(() => getStoredBoolean('sidebar:finance', false));
  const [isAccountingOpen, setIsAccountingOpen] = useState(() => getStoredBoolean('sidebar:accounting', false));
  const [isReportsOpen, setIsReportsOpen] = useState(() => getStoredBoolean('sidebar:reports', false));
  const [isAdminOpen, setIsAdminOpen] = useState(() => getStoredBoolean('sidebar:admin', false));
  const [isOperationsOpen, setIsOperationsOpen] = useState(() => getStoredBoolean('sidebar:operations', false));
  const [isDesignStudioOpen, setIsDesignStudioOpen] = useState(() => getStoredBoolean('sidebar:designStudio', false));
  const [isWebsiteOpen, setIsWebsiteOpen] = useState(() => getStoredBoolean('sidebar:website', false));  const [isLmsOpen, setIsLmsOpen] = useState(() => getStoredBoolean('sidebar:lms', false));
  const [isStudentSelfOpen, setIsStudentSelfOpen] = useState(() => getStoredBoolean('sidebar:studentSelf', false));
  const [commandOpen, setCommandOpen] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);

  // Fetch the user's organization info (for logo) when logged in
  const [orgLogo, setOrgLogo] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string | null>(null);
  useEffect(() => {
    if (user?.organizationId) {
      apiClient.get<{ name: string; logo?: string }>('/organizations/my-organization').then((res) => {
        if (res.data?.data) {
          setOrgLogo(res.data.data.logo || null);
          setOrgName(res.data.data.name || null);
        }
      }).catch(() => {});
    }
  }, [user?.organizationId]);

  // Determine which logo/name to show. For a multi-org user the *active* org
  // (fetched via /organizations/my-organization, which follows org switching)
  // takes priority so the whole app reflects the org you switched into.
  const hasMultipleOrgs = organizations.length > 1;
  const activeOrgNameFromList = organizations.find(
    (o) => String(o.organizationId) === String(user?.organizationId)
  )?.name;
  // For multi-org users, only the active org's own logo is used (no domain fallback),
  // so switching to an org without a logo shows its name instead of another org's logo.
  const displayLogo = hasMultipleOrgs
    ? (orgLogo || null)
    : (branding.sidebarLogo || branding.organizationLogo || orgLogo || null);
  const displayName = (hasMultipleOrgs && (orgName || activeOrgNameFromList)) || (branding.resolved ? branding.organizationName : (orgName || 'CampusWise'));

  // Cmd+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Save sidebar scroll position before navigation
  const navigatePreservingScroll = useCallback((path: string) => {
    const viewport = sidebarScrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
    if (viewport) {
      sessionStorage.setItem('sidebar:scrollTop', String(viewport.scrollTop));
    }
    navigate(path);
  }, [navigate]);

  const commandNavigate = useCallback((path: string) => {
    setCommandOpen(false);
    navigatePreservingScroll(path);
  }, [navigatePreservingScroll]);

  // Restore sidebar scroll position after render
  useEffect(() => {
    const savedScroll = sessionStorage.getItem('sidebar:scrollTop');
    if (savedScroll) {
      requestAnimationFrame(() => {
        const viewport = sidebarScrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
        if (viewport) {
          viewport.scrollTop = Number(savedScroll);
        }
      });
    }
  }, [location.pathname]);

  // Auto-expand the section that contains the current route
  useEffect(() => {
    const path = location.pathname;
    if (peopleItems.some((i) => i.path === path) && !isPeopleOpen) {
      setIsPeopleOpen(true); setStoredBoolean('sidebar:people', true);
    }
    if (academicSetupItems.some((i) => i.path === path) && !isAcademicSetupOpen) {
      setIsAcademicSetupOpen(true); setStoredBoolean('sidebar:academicSetup', true);
    }
    if (examItems.some((i) => i.path === path) && !isExamOpen) {
      setIsExamOpen(true); setStoredBoolean('sidebar:exam', true);
    }
    if (attendanceItems.some((i) => i.path === path) && !isAttendanceOpen) {
      setIsAttendanceOpen(true); setStoredBoolean('sidebar:attendance', true);
    }
    if (financeItems.some((i) => i.path === path) && !isFinanceOpen) {
      setIsFinanceOpen(true); setStoredBoolean('sidebar:finance', true);
    }
    if (accountingItems.some((i) => i.path === path) && !isAccountingOpen) {
      setIsAccountingOpen(true); setStoredBoolean('sidebar:accounting', true);
    }
    if (reportsItems.some((i) => i.path === path) && !isReportsOpen) {
      setIsReportsOpen(true); setStoredBoolean('sidebar:reports', true);
    }
    if (operationsItems.some((i) => i.path === path) && !isOperationsOpen) {
      setIsOperationsOpen(true); setStoredBoolean('sidebar:operations', true);
    }
    if (adminItems.some((i) => i.path === path) && !isAdminOpen) {
      setIsAdminOpen(true); setStoredBoolean('sidebar:admin', true);
    }
    if (designStudioItems.some((i) => i.path === path) && !isDesignStudioOpen) {
      setIsDesignStudioOpen(true); setStoredBoolean('sidebar:designStudio', true);
    }
    if ((websiteItems.some((i) => i.path === path) || path.startsWith('/website')) && !isWebsiteOpen) {
      setIsWebsiteOpen(true); setStoredBoolean('sidebar:website', true);
    }
    if ([...lmsTeacherItems, ...lmsStudentItems].some((i) => i.path === path) && !isLmsOpen) {
      setIsLmsOpen(true); setStoredBoolean('sidebar:lms', true);
    }
    if (studentSelfServiceItems.some((i) => i.path === path) && !isStudentSelfOpen) {
      setIsStudentSelfOpen(true); setStoredBoolean('sidebar:studentSelf', true);
    }
  }, [location.pathname]);

  const isPlatformAdmin = user?.role === 'platform_admin';
  const isOrgAdmin = user?.role === 'org_admin';
  const isInBranchContext = isOrgAdmin && !!selectedBranchId;
  const showBranchMenus = !isPlatformAdmin && (isInBranchContext || !isOrgAdmin);

  const handleLogout = () => {
    confirm(
      { title: 'Log out', description: 'Are you sure you want to log out?', confirmText: 'Logout', variant: 'destructive' },
      async () => { await logout(); navigate('/login'); }
    );
  };

  const filterMenuItems = (items: MenuItem[]) =>
    (items || []).filter((item) => {
      if (!item) return false;
      if (!userHasAccess(user, item.permission)) return false;
      if (item.permission?.module && !isModuleEnabled(item.permission.module)) return false;
      return true;
    });

  const filteredPlatformAdminItems = useMemo(() => filterMenuItems(platformAdminItems), [user, isModuleEnabled]);
  const filteredOrgAdminItems = useMemo(() => filterMenuItems(orgAdminItems), [user, isModuleEnabled]);
  const filteredPeopleItems = useMemo(() => filterMenuItems(peopleItems), [user, isModuleEnabled]);
  const filteredAcademicSetupItems = useMemo(() => filterMenuItems(academicSetupItems), [user, isModuleEnabled]);
  const filteredExamItems = useMemo(() => filterMenuItems(examItems), [user, isModuleEnabled]);
  const filteredAttendanceItems = useMemo(() => filterMenuItems(attendanceItems), [user, isModuleEnabled]);
  const filteredFinanceItems = useMemo(() => filterMenuItems(financeItems), [user, isModuleEnabled]);
  const filteredAccountingItems = useMemo(() => filterMenuItems(accountingItems), [user, isModuleEnabled]);
  const filteredReportsItems = useMemo(() => filterMenuItems(reportsItems), [user, isModuleEnabled]);
  const filteredAdminItems = useMemo(() => filterMenuItems(adminItems), [user, isModuleEnabled]);
  const filteredOperationsItems = useMemo(() => filterMenuItems(operationsItems), [user, isModuleEnabled]);
  const filteredParentItems = useMemo(() => filterMenuItems(parentItems), [user, isModuleEnabled]);
  const filteredDesignStudioItems = useMemo(() => filterMenuItems(designStudioItems), [user, isModuleEnabled]);
  const filteredWebsiteItems = useMemo(() => filterMenuItems(websiteItems), [user, isModuleEnabled]);
  const filteredLmsItems = useMemo(() => filterMenuItems([...lmsTeacherItems, ...lmsStudentItems]), [user, isModuleEnabled]);
  const filteredStudentSelfItems = useMemo(() => filterMenuItems(studentSelfServiceItems), [user, isModuleEnabled]);

  // All accessible items for Command dialog
  const allCommandItems = useMemo(() => {
    const groups: { heading: string; items: MenuItem[] }[] = [
      { heading: 'Dashboard', items: [{ icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' }, { icon: Megaphone, label: 'Announcements', path: '/announcements' }, { icon: Sparkles, label: 'AI Studio', path: '/ai-studio' }, { icon: MessagesSquare, label: 'Messages', path: '/messages' }] },
    ];
    if (isPlatformAdmin && filteredPlatformAdminItems.length > 0) {
      groups.push({ heading: 'Platform Management', items: filteredPlatformAdminItems });
    }
    if (isOrgAdmin && !isInBranchContext && filteredOrgAdminItems.length > 0) {
      groups.push({ heading: 'Organization', items: filteredOrgAdminItems });
    }
    if ((isPlatformAdmin || isOrgAdmin) && filteredDesignStudioItems.length > 0) {
      groups.push({ heading: 'Design Studio', items: filteredDesignStudioItems });
    }
    if ((isPlatformAdmin || isOrgAdmin) && filteredWebsiteItems.length > 0) {
      groups.push({ heading: 'Website', items: filteredWebsiteItems });
    }
    if (showBranchMenus) {
      if (filteredPeopleItems.length > 0) groups.push({ heading: 'People', items: filteredPeopleItems });
      if (filteredAcademicSetupItems.length > 0) groups.push({ heading: 'Academics', items: filteredAcademicSetupItems });
      if (filteredExamItems.length > 0) groups.push({ heading: 'Exam & Assessment', items: filteredExamItems });
      if (filteredAttendanceItems.length > 0) groups.push({ heading: 'Attendance', items: filteredAttendanceItems });
      if (filteredLmsItems.length > 0) groups.push({ heading: 'LMS', items: filteredLmsItems });
      if (filteredFinanceItems.length > 0) groups.push({ heading: 'Finance', items: filteredFinanceItems });
      if (filteredAccountingItems.length > 0) groups.push({ heading: 'Accounting', items: filteredAccountingItems });
      if (filteredStudentSelfItems.length > 0) groups.push({ heading: 'My Academic', items: filteredStudentSelfItems });
      if (filteredParentItems.length > 0) groups.push({ heading: 'Parent', items: filteredParentItems });
      if (filteredOperationsItems.length > 0) groups.push({ heading: 'Operations', items: filteredOperationsItems });
      if (filteredReportsItems.length > 0) groups.push({ heading: 'Reports & Analytics', items: filteredReportsItems });
      if (filteredAdminItems.length > 0) groups.push({ heading: 'Administration', items: filteredAdminItems });
    }
    return groups;
  }, [user, isPlatformAdmin, isOrgAdmin, isInBranchContext, showBranchMenus, filteredPlatformAdminItems, filteredOrgAdminItems, filteredDesignStudioItems, filteredWebsiteItems, filteredPeopleItems, filteredAcademicSetupItems, filteredExamItems, filteredAttendanceItems, filteredLmsItems, filteredFinanceItems, filteredAccountingItems, filteredStudentSelfItems, filteredReportsItems, filteredAdminItems]);

  const renderNavButton = (item: MenuItem) => {
    const Icon = item.icon;
    const isActive = location.pathname === item.path;
    return (
      <button
        key={item.path}
        onClick={() => navigatePreservingScroll(item.path)}
        className={`w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors text-left ${
          isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
        }`}
      >
        <Icon className="w-[18px] h-[18px] flex-shrink-0" />
        <span className="flex-1 text-left">{item.label}</span>
      </button>
    );
  };

  const renderSubNavButton = (item: MenuItem) => {
    const Icon = item.icon;
    const isActive = location.pathname === item.path;
    return (
      <button
        key={item.path}
        onClick={() => navigatePreservingScroll(item.path)}
        className={`w-full flex items-center justify-start gap-2.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors text-left ${
          isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
        }`}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1 text-left">{item.label}</span>
      </button>
    );
  };

  const renderSection = (
    label: string,
    icon: LucideIcon,
    items: MenuItem[],
    isOpen: boolean,
    setOpen: React.Dispatch<React.SetStateAction<boolean>>,
    storageKey: string,
    shouldExpand: boolean
  ) => {
    if (items.length === 0) return null;
    const SectionIcon = icon;
    return (
      <div className="pt-3">
        <button
          onClick={() => setOpen((prev) => { const next = !prev; setStoredBoolean(storageKey, next); return next; })}
          className="w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-semibold text-sidebar-foreground hover:bg-sidebar-accent/50 transition-colors text-left"
        >
          <SectionIcon className="w-[18px] h-[18px] flex-shrink-0" />
          <span className="flex-1 text-left">{label}</span>
          {shouldExpand ? <ChevronDown className="w-4 h-4 flex-shrink-0" /> : <ChevronRight className="w-4 h-4 flex-shrink-0" />}
        </button>
        {shouldExpand && (
          <div className="ml-4 mt-1 space-y-0.5">
            {items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : undefined;
              const showGroupHeader = item.group && item.group !== prevGroup;
              return (
                <div key={item.path}>
                  {showGroupHeader && (
                    <p className={`px-3 ${idx === 0 ? 'pt-0' : 'pt-2'} pb-1 text-[10px] font-semibold uppercase tracking-wide text-sidebar-foreground/50`}>
                      {item.group}
                    </p>
                  )}
                  {renderSubNavButton(item)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const effectiveRoleLabel = isPlatformAdmin
    ? 'Platform Admin'
    : isOrgAdmin
      ? isInBranchContext
        ? `Org Admin → ${selectedBranch?.name || 'Branch'}`
        : 'Organization Admin'
      : (user?.role || '').replace('_', ' ');

  const userInitials = (user?.name || 'U')
    .split(' ')
    .filter(Boolean)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  // The organization currently active in this session (reflects org switching).
  const activeOrg = organizations.find(
    (o) => String(o.organizationId) === String(user?.organizationId)
  );
  const activeOrgName = activeOrg?.name || orgName || branding.organizationName || user?.name || 'Organization';
  const orgInitials = activeOrgName
    .split(' ')
    .filter(Boolean)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile Menu Button */}
      <button
        onClick={() => { setIsSidebarOpen((prev) => { const next = !prev; setStoredBoolean('sidebar:isOpen', next); return next; }); }}
        className="fixed top-4 left-4 z-50 lg:hidden p-2 rounded-lg bg-card border border-border"
      >
        {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-sidebar border-r border-sidebar-border transform transition-transform duration-200 ease-in-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="border-b border-sidebar-border overflow-hidden h-32 flex items-center justify-center px-4 py-3">
            {displayLogo ? (
              <img src={displayLogo} alt={displayName} className="max-h-full max-w-full object-contain block" />
            ) : hasMultipleOrgs ? (
              <span className="text-lg font-bold text-sidebar-foreground text-center leading-tight">{displayName}</span>
            ) : (
              <img src="/logoo.png" alt={displayName} className="max-h-full max-w-full object-contain block" />
            )}
          </div>

          {/* Navigation */}
          <ScrollArea className="flex-1 px-3 py-3" ref={sidebarScrollRef}>
            <nav className="space-y-0.5">
              {/* Dashboard */}
              <button
                onClick={() => navigatePreservingScroll('/dashboard')}
                className={`w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors text-left ${
                  location.pathname === '/dashboard'
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
                }`}
              >
                <LayoutDashboard className="w-[18px] h-[18px] flex-shrink-0" />
                <span className="flex-1 text-left">Dashboard</span>
              </button>

              {/* PLATFORM ADMIN */}
              {isPlatformAdmin && (
                <div className="pt-3 border-t border-sidebar-border/20">
                  <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">PLATFORM MANAGEMENT</p>
                  {filteredPlatformAdminItems.map(renderNavButton)}
                </div>
              )}

              {/* ORG ADMIN (org-level) */}
              {isOrgAdmin && !isInBranchContext && (
                <div className="pt-3 border-t border-sidebar-border/20">
                  <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">ORGANIZATION</p>
                  {filteredOrgAdminItems.map(renderNavButton)}
                </div>
              )}

              {/* DESIGN STUDIO (maker tools) */}
              {(isPlatformAdmin || isOrgAdmin) && filteredDesignStudioItems.length > 0 && (
                <div className="pt-3 border-t border-sidebar-border/20">
                  <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">DESIGN STUDIO</p>
                  {renderSection('Maker Tools', Palette, filteredDesignStudioItems, isDesignStudioOpen, setIsDesignStudioOpen, 'sidebar:designStudio', isDesignStudioOpen)}
                </div>
              )}

              {/* WEBSITE (public marketing site) */}
              {(isPlatformAdmin || isOrgAdmin) && filteredWebsiteItems.length > 0 && (
                <div className="pt-3 border-t border-sidebar-border/20">
                  <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">WEBSITE</p>
                  {renderSection('Website', Globe2, filteredWebsiteItems, isWebsiteOpen, setIsWebsiteOpen, 'sidebar:website', isWebsiteOpen)}
                </div>
              )}

              {/* BRANCH-LEVEL MENUS */}
              {showBranchMenus && (
                <>
                  {isInBranchContext && (
                    <div className="pt-2 pb-1">
                      <div className="px-3 py-1.5 rounded-md bg-blue-500/10 border border-blue-500/20">
                        <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                          Branch: {selectedBranch?.name}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ── SCHOOL MANAGEMENT ── */}
                  {(filteredPeopleItems.length > 0 || filteredAcademicSetupItems.length > 0 || filteredExamItems.length > 0) && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">SCHOOL MANAGEMENT</p>
                    </div>
                  )}
                  {renderSection('People', Users, filteredPeopleItems, isPeopleOpen, setIsPeopleOpen, 'sidebar:people', isPeopleOpen)}
                  {renderSection('Academics', GraduationCap, filteredAcademicSetupItems, isAcademicSetupOpen, setIsAcademicSetupOpen, 'sidebar:academicSetup', isAcademicSetupOpen)}
                  {renderSection('Exam & Assessment', ClipboardList, filteredExamItems, isExamOpen, setIsExamOpen, 'sidebar:exam', isExamOpen)}
                  {renderSection('Attendance', CalendarCheck, filteredAttendanceItems, isAttendanceOpen, setIsAttendanceOpen, 'sidebar:attendance', isAttendanceOpen)}

                  {/* Announcements - standalone link */}
                  {renderNavButton({ icon: Megaphone, label: 'Announcements', path: '/announcements' })}

                  {/* AI Studio - standalone link */}
                  {filterMenuItems([{ icon: Sparkles, label: 'AI Studio', path: '/ai-studio', permission: { module: 'ai' } }]).map((item) => renderNavButton(item))}

                  {/* Messages - standalone link, all roles */}
                  <ChatNavButton />

                  {/* ── LMS ── */}
                  {filteredLmsItems.length > 0 && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">LEARNING</p>
                    </div>
                  )}
                  {renderSection('LMS', BookOpenCheck, filteredLmsItems, isLmsOpen, setIsLmsOpen, 'sidebar:lms', isLmsOpen)}

                  {/* ── STUDENT SELF-SERVICE ── */}
                  {filteredStudentSelfItems.length > 0 && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">MY ACADEMIC</p>
                    </div>
                  )}
                  {renderSection('My Academic', BookMarked, filteredStudentSelfItems, isStudentSelfOpen, setIsStudentSelfOpen, 'sidebar:studentSelf', isStudentSelfOpen)}

                  {/* ── FINANCE & ACCOUNTING ── */}
                  {(filteredFinanceItems.length > 0 || filteredAccountingItems.length > 0) && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">FINANCE & ACCOUNTING</p>
                    </div>
                  )}
                  {renderSection('Finance', Wallet, filteredFinanceItems, isFinanceOpen, setIsFinanceOpen, 'sidebar:finance', isFinanceOpen)}
                  {renderSection('Accounting', BarChart3, filteredAccountingItems, isAccountingOpen, setIsAccountingOpen, 'sidebar:accounting', isAccountingOpen)}

                  {/* ── OPERATIONS ── */}
                  {filteredOperationsItems.length > 0 && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">OPERATIONS</p>
                    </div>
                  )}
                  {renderSection('Operations', Package, filteredOperationsItems, isOperationsOpen, setIsOperationsOpen, 'sidebar:operations', isOperationsOpen)}

                  {/* ── PARENT ── */}
                  {filteredParentItems.length > 0 && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">PARENT</p>
                    </div>
                  )}
                  {filteredParentItems.map((item) => renderNavButton(item))}

                  {/* ── SYSTEM ── */}
                  {(filteredReportsItems.length > 0 || filteredAdminItems.length > 0) && (
                    <div className="pt-3 border-t border-sidebar-border/20">
                      <p className="px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/50 mb-1">SYSTEM</p>
                    </div>
                  )}
                  {renderSection('Reports & Analytics', BarChart3, filteredReportsItems, isReportsOpen, setIsReportsOpen, 'sidebar:reports', isReportsOpen)}
                  {renderSection('Administration', Settings, filteredAdminItems, isAdminOpen, setIsAdminOpen, 'sidebar:admin', isAdminOpen)}
                </>
              )}
            </nav>
          </ScrollArea>

          {/* Help Link */}
          <div className="px-3 py-2 border-t border-sidebar-border/20">
            <button
              onClick={() => navigatePreservingScroll('/help')}
              className={`w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors text-left ${
                location.pathname === '/help'
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
              }`}
            >
              <CircleHelp className="w-[18px] h-[18px] flex-shrink-0" />
              <span className="flex-1 text-left">Help Center</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Overlay for mobile */}
      {isSidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setIsSidebarOpen(false)} />
      )}

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {/* Top bar — branch switcher, account, search & notifications */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-end gap-2 border-b border-border bg-background/85 px-4 lg:px-8 backdrop-blur">
          {/* Branch Switcher — only for org_admin */}
          {isOrgAdmin && branches.length > 0 && (
            <Select
              value={selectedBranchId || '__all__'}
              onValueChange={(val) => { switchBranch(val === '__all__' ? null : val); navigate('/dashboard'); }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[150px] max-w-[220px] gap-1.5 text-xs font-medium bg-accent/40 hover:bg-accent/60 border-border mr-auto ml-10 lg:ml-0">
                <Building2 className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" />
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">
                  <span className="font-semibold">All Branches (Org Level)</span>
                </SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b._id || b.id} value={b._id || b.id || ''}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Command (⌘K) search */}
          <Button
            variant="outline"
            onClick={() => setCommandOpen(true)}
            className="h-9 gap-2 bg-accent/40 text-muted-foreground hover:bg-accent/60"
          >
            <Search className="w-4 h-4 flex-shrink-0" />
            <span className="hidden md:inline">Search…</span>
            <kbd className="pointer-events-none hidden sm:inline-flex h-5 select-none items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
              <span className="text-xs">⌘</span>K
            </kbd>
          </Button>

          <NotificationBell />

          {/* User account, org switcher & logout */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 h-9 pl-1.5 pr-2 rounded-md hover:bg-accent/60 transition-colors">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                  {isPlatformAdmin ? userInitials : orgInitials}
                </span>
                <span className="hidden sm:flex flex-col items-start leading-tight">
                  <span className="text-xs font-semibold text-foreground max-w-[160px] truncate">
                    {isPlatformAdmin ? user?.name : activeOrgName}
                  </span>
                  <span className="text-[10px] text-muted-foreground capitalize max-w-[160px] truncate">{effectiveRoleLabel}</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <div className="px-2 py-1.5">
                {!isPlatformAdmin && (
                  <p className="text-sm font-semibold text-foreground truncate">{activeOrgName}</p>
                )}
                <p className="text-xs text-muted-foreground truncate">{user?.name}</p>
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 capitalize font-medium">{effectiveRoleLabel}</p>
              </div>
              {organizations.length > 1 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">
                    Switch organization
                  </DropdownMenuLabel>
                  {organizations.map((org) => {
                    const isActive = String(org.organizationId) === String(user?.organizationId);
                    return (
                      <DropdownMenuItem
                        key={org.organizationId}
                        onClick={() => { if (!isActive) switchOrg(org.organizationId); }}
                        className={`cursor-pointer ${isActive ? 'bg-accent/50' : ''}`}
                      >
                        {org.logo ? (
                          <img src={org.logo} alt={org.name} className="mr-2 h-5 w-5 rounded-full object-contain flex-shrink-0" />
                        ) : (
                          <Building2 className="mr-2 h-4 w-4 flex-shrink-0" />
                        )}
                        <span className="flex-1 truncate">{org.name}</span>
                        {isActive && <Check className="h-4 w-4 flex-shrink-0 text-primary" />}
                      </DropdownMenuItem>
                    );
                  })}
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <div className="container mx-auto px-6 lg:px-8 py-6 max-w-7xl">
          {children}
        </div>
      </main>
      <CopilotButton />
      <ConfirmationComponent />

      {/* Command Menu (⌘K) */}
      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
        <CommandInput placeholder="Search all pages..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {allCommandItems.map((group, idx) => (
            <CommandGroup key={group.heading} heading={group.heading}>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.path}
                    value={item.label}
                    onSelect={() => commandNavigate(item.path)}
                    className="cursor-pointer"
                  >
                    <Icon className="mr-2 h-4 w-4" />
                    <span>{item.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </div>
  );
};
