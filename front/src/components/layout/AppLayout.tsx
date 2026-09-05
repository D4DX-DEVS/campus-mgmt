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
  Check,
  Building2,
  Activity,
  Briefcase,
  Search,
  Wallet,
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
  /** Skip the padded container — full-width workspaces (Design Studio). */
  fullBleed?: boolean;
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

// Survives page navigations — each route page wraps its own <AppLayout>, so the
// layout component remounts on every client-side navigation.
let persistedActiveFlyoutKey: string | null = null;
let persistedFlyoutTop = 0;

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
  { icon: DollarSign, label: 'Fee Management', path: '/fees', group: 'Billing', permission: { module: 'fees' } },
  { icon: Settings, label: 'Fee Structures', path: '/fee-structures', group: 'Billing', permission: { module: 'fees' } },
  { icon: Tags, label: 'Fee Types', path: '/fee-type-configs', group: 'Billing', permission: { module: 'fees' } },
  { icon: Tags, label: 'Coupons', path: '/coupons', group: 'Billing', permission: { module: 'fees' } },
  { icon: Receipt, label: 'Payroll', path: '/payroll', group: 'Payroll', permission: { module: 'payroll' } },
  { icon: FileText, label: 'Expenses', path: '/expenses', group: 'Expenses', permission: { module: 'expenses' } },
  { icon: Receipt, label: 'Expense Categories', path: '/expense-categories', group: 'Expenses', permission: { module: 'expenses' } },
  { icon: TrendingUp, label: 'Income', path: '/income', group: 'Income', permission: { module: 'income' } },
  { icon: TrendingUp, label: 'Income Categories', path: '/income-categories', group: 'Income', permission: { module: 'income' } },
];

const accountingItems: MenuItem[] = [
  { icon: Book, label: 'Day Book', path: '/accounting/daybook', group: 'Accounting', permission: { module: 'accounting' } },
  { icon: FileText, label: 'Ledger', path: '/accounting/ledger', group: 'Accounting', permission: { module: 'accounting' } },
  { icon: Receipt, label: 'Fee Details', path: '/accounting/fee-details', group: 'Accounting', permission: { module: 'accounting' } },
  { icon: BarChart, label: 'Balance Sheet', path: '/accounting/balance-sheet', group: 'Accounting', permission: { module: 'accounting' } },
  { icon: TrendingUp, label: 'Annual Report', path: '/accounting/annual-report', group: 'Accounting', permission: { module: 'accounting' } },
  { icon: Tag, label: 'Concession Report', path: '/accounting/concession-report', group: 'Accounting', permission: { module: 'accounting' } },
];

// ── SYSTEM ───────────────────────────────────────────────────────────

const reportsItems: MenuItem[] = [
  { icon: TrendingUp, label: 'Reports', path: '/reports', group: 'Reports', permission: { module: 'reports' } },
  { icon: Activity, label: 'Activity Log', path: '/activity-log', group: 'Reports', permission: { module: 'activity_logs' } },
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

export const AppLayout = ({ children, fullBleed }: AppLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, organizations, switchOrg } = useAuth();
  const { branches, selectedBranch, selectedBranchId, switchBranch } = useBranchContext();
  const { branding } = useOrgBranding();
  const { isModuleEnabled } = useFeatureAccess();
  const { confirm, ConfirmationComponent } = useConfirmation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => getStoredBoolean('sidebar:isOpen', false));
  // Collapsible sidebar sections; keyed by section key, persisted across sessions.
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try { return JSON.parse(window.localStorage.getItem('sidebar:expandedSections') || '{}'); } catch { return {}; }
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  // Desktop right-side flyout submenu (module-level persistence survives AppLayout remounts)
  const [activeFlyoutKey, setActiveFlyoutKeyInner] = useState<string | null>(() => persistedActiveFlyoutKey);
  const [flyoutTop, setFlyoutTopInner] = useState(() => persistedFlyoutTop);
  const setActiveFlyoutKey = useCallback((key: string | null) => {
    persistedActiveFlyoutKey = key;
    setActiveFlyoutKeyInner(key);
  }, []);
  const setFlyoutTop = useCallback((top: number) => {
    persistedFlyoutTop = top;
    setFlyoutTopInner(top);
  }, []);
  const sectionButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const flyoutPanelRef = useRef<HTMLDivElement | null>(null);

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

  // (Section auto-selection lives after navSections is defined, below.)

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

  // ── Sidebar model ─────────────────────────────────────────────────────
  // Flat, always-visible entries at the top of the sidebar (no sub-items).
  const standaloneItems = useMemo(() => {
    const arr: MenuItem[] = [{ icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' }];
    if (showBranchMenus) {
      arr.push({ icon: Megaphone, label: 'Announcements', path: '/announcements' });
      arr.push(...filterMenuItems([{ icon: Sparkles, label: 'AI Studio', path: '/ai-studio', permission: { module: 'ai' } }]));
    }
    return arr;
  }, [user, isModuleEnabled, showBranchMenus]);

  // Collapsible sections; related pages are grouped together to keep the list short.
  const navSections = useMemo(() => {
    const s: { key: string; label: string; icon: LucideIcon; items: MenuItem[] }[] = [];
    if (isPlatformAdmin && filteredPlatformAdminItems.length) s.push({ key: 'platform', label: 'Platform', icon: Building2, items: filteredPlatformAdminItems });
    if (isOrgAdmin && !isInBranchContext && filteredOrgAdminItems.length) s.push({ key: 'org', label: 'Organization', icon: Building2, items: filteredOrgAdminItems });
    if ((isPlatformAdmin || isOrgAdmin) && filteredDesignStudioItems.length) s.push({ key: 'design', label: 'Design Studio', icon: Palette, items: filteredDesignStudioItems });
    if ((isPlatformAdmin || isOrgAdmin) && filteredWebsiteItems.length) s.push({ key: 'website', label: 'Website', icon: Globe2, items: filteredWebsiteItems });
    if (showBranchMenus) {
      if (filteredPeopleItems.length || filteredParentItems.length) s.push({ key: 'people', label: 'People', icon: Users, items: [...filteredPeopleItems, ...filteredParentItems] });
      if (filteredAcademicSetupItems.length || filteredStudentSelfItems.length) s.push({ key: 'academics', label: 'Academics', icon: GraduationCap, items: [...filteredAcademicSetupItems, ...filteredStudentSelfItems] });
      if (filteredExamItems.length) s.push({ key: 'exam', label: 'Exams', icon: ClipboardList, items: filteredExamItems });
      if (filteredAttendanceItems.length) s.push({ key: 'attendance', label: 'Attendance', icon: CalendarCheck, items: filteredAttendanceItems });
      if (filteredLmsItems.length) s.push({ key: 'lms', label: 'LMS', icon: BookOpenCheck, items: filteredLmsItems });
      if (filteredFinanceItems.length || filteredAccountingItems.length) s.push({ key: 'finance', label: 'Finance', icon: Wallet, items: [...filteredFinanceItems, ...filteredAccountingItems] });
      if (filteredOperationsItems.length) s.push({ key: 'operations', label: 'Operations', icon: Package, items: filteredOperationsItems });
      if (filteredAdminItems.length || filteredReportsItems.length) s.push({ key: 'admin', label: 'Administration', icon: Settings, items: [...filteredAdminItems, ...filteredReportsItems] });
    }
    return s;
  }, [isPlatformAdmin, isOrgAdmin, isInBranchContext, showBranchMenus, filteredPlatformAdminItems, filteredOrgAdminItems, filteredDesignStudioItems, filteredWebsiteItems, filteredPeopleItems, filteredAcademicSetupItems, filteredExamItems, filteredAttendanceItems, filteredLmsItems, filteredStudentSelfItems, filteredFinanceItems, filteredAccountingItems, filteredOperationsItems, filteredParentItems, filteredReportsItems, filteredAdminItems]);

  const findSectionForPath = useCallback(
    (path: string) =>
      navSections.find(
        (sec) =>
          sec.items.some((i) => i.path === path) ||
          (sec.key === 'website' && path.startsWith('/website'))
      ),
    [navSections]
  );

  // Save sidebar scroll position before navigation
  const navigatePreservingScroll = useCallback(
    (path: string) => {
      const viewport = sidebarScrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
      if (viewport) {
        sessionStorage.setItem('sidebar:scrollTop', String(viewport.scrollTop));
      }

      const targetSection = findSectionForPath(path);

      // Close desktop flyout only when leaving the currently open section
      if (activeFlyoutKey && targetSection?.key !== activeFlyoutKey) {
        setActiveFlyoutKey(null);
      }

      // On mobile, keep the drawer open while navigating within the same section
      if (window.innerWidth < 1024 && !targetSection) {
        setIsSidebarOpen(false);
        setStoredBoolean('sidebar:isOpen', false);
      }

      navigate(path);
    },
    [navigate, activeFlyoutKey, findSectionForPath, setActiveFlyoutKey]
  );

  const commandNavigate = useCallback(
    (path: string) => {
      setCommandOpen(false);
      navigatePreservingScroll(path);
    },
    [navigatePreservingScroll]
  );

  // Auto-expand whichever section owns the current route, so the active page
  // is never hidden inside a collapsed group.
  useEffect(() => {
    const path = location.pathname;
    const match = navSections.find((sec) =>
      sec.items.some((i) => i.path === path) || (sec.key === 'website' && path.startsWith('/website'))
    );
    if (match && !expandedSections[match.key]) {
      setExpandedSections((prev) => {
        const next = { ...prev, [match.key]: true };
        try { window.localStorage.setItem('sidebar:expandedSections', JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }
  }, [location.pathname, navSections]);

  // Re-anchor the flyout after remount (route change) once section buttons are in the DOM
  useEffect(() => {
    if (!activeFlyoutKey || window.innerWidth < 1024) return;
    const updatePosition = () => {
      const btn = sectionButtonRefs.current[activeFlyoutKey];
      if (btn) {
        setFlyoutTop(btn.getBoundingClientRect().top);
      }
    };
    requestAnimationFrame(updatePosition);
  }, [activeFlyoutKey, location.pathname, navSections, setFlyoutTop]);

  // Close flyout when clicking outside the panel or its trigger button
  useEffect(() => {
    if (!activeFlyoutKey) return;
    const handlePointerDown = (e: PointerEvent) => {
      const flyoutEl = flyoutPanelRef.current;
      const triggerBtn = sectionButtonRefs.current[activeFlyoutKey];
      if (
        flyoutEl && !flyoutEl.contains(e.target as Node) &&
        !(triggerBtn && triggerBtn.contains(e.target as Node))
      ) {
        setActiveFlyoutKey(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [activeFlyoutKey, setActiveFlyoutKey]);

  const toggleSection = useCallback((key: string) => {
    if (window.innerWidth >= 1024) {
      // Desktop: toggle right-side flyout panel
      if (activeFlyoutKey === key) {
        setActiveFlyoutKey(null);
      } else {
        const btn = sectionButtonRefs.current[key];
        if (btn) {
          const rect = btn.getBoundingClientRect();
          setFlyoutTop(rect.top);
        }
        setActiveFlyoutKey(key);
      }
    } else {
      // Mobile: original downward accordion expansion
      setExpandedSections((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        try { window.localStorage.setItem('sidebar:expandedSections', JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
    }
  }, [activeFlyoutKey, setActiveFlyoutKey, setFlyoutTop]);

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
    key: string,
    label: string,
    icon: LucideIcon,
    items: MenuItem[],
    isOpen: boolean
  ) => {
    if (items.length === 0) return null;
    const SectionIcon = icon;
    const isSectionActive = items.some(
      (i) => location.pathname === i.path || (key === 'website' && location.pathname.startsWith('/website'))
    );
    const isDesktopFlyoutOpen = activeFlyoutKey === key;
    return (
      <div key={key} className="pt-1">
        <button
          ref={(el) => { sectionButtonRefs.current[key] = el; }}
          onClick={() => toggleSection(key)}
          className={`w-full flex items-center justify-start gap-2.5 px-3 py-2 rounded-md text-[13px] font-semibold transition-colors text-left ${
            isSectionActive || isDesktopFlyoutOpen
              ? 'bg-sidebar-accent/40 text-sidebar-accent-foreground'
              : 'text-sidebar-foreground hover:bg-sidebar-accent/50'
          }`}
        >
          <SectionIcon className="w-[18px] h-[18px] flex-shrink-0" />
          <span className="flex-1 text-left">{label}</span>
          {/* Desktop: chevron points right, rotates down when flyout is open */}
          <ChevronRight
            className={`hidden lg:block w-4 h-4 flex-shrink-0 transition-transform duration-150 ${isDesktopFlyoutOpen ? 'rotate-90' : ''}`}
          />
          {/* Mobile: chevron shows accordion open/closed state */}
          {isOpen
            ? <ChevronDown className="lg:hidden w-4 h-4 flex-shrink-0" />
            : <ChevronRight className="lg:hidden w-4 h-4 flex-shrink-0" />}
        </button>
        {/* Mobile-only: downward accordion expansion */}
        {isOpen && (
          <div className="lg:hidden ml-4 mt-1 space-y-0.5">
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

  // Resolve the section data for the currently open desktop flyout
  const activeFlyoutSection = activeFlyoutKey
    ? (navSections.find((s) => s.key === activeFlyoutKey) ?? null)
    : null;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile Menu Button */}
      <button
        onClick={() => { setIsSidebarOpen((prev) => { const next = !prev; setStoredBoolean('sidebar:isOpen', next); return next; }); }}
        className="fixed top-4 left-4 z-50 lg:hidden p-2 rounded-lg bg-card border border-border"
      >
        {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar — single column: logo header + flat nav + collapsible sections */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar border-r border-sidebar-border transform transition-transform duration-200 ease-in-out ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex h-20 flex-shrink-0 items-center justify-center px-4 overflow-hidden">
          {displayLogo ? (
            <img src={displayLogo} alt={displayName} className="max-h-16 max-w-full object-contain block" />
          ) : (
            <img src="/logoo.png" alt={displayName} className="max-h-16 max-w-full object-contain block" />
          )}
        </div>
        {isInBranchContext && (
          <div className="px-3 pb-2 flex-shrink-0">
            <div className="px-3 py-1.5 rounded-md bg-blue-500/10 border border-blue-500/20">
              <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 truncate">
                Branch: {selectedBranch?.name}
              </p>
            </div>
          </div>
        )}
        <ScrollArea className="flex-1 min-h-0 px-3" hideScrollbar ref={sidebarScrollRef}>
          <nav className="space-y-0.5 py-2">
            {standaloneItems.map((item) => renderNavButton(item))}
            {showBranchMenus && <ChatNavButton />}
            {navSections.map((sec) => renderSection(sec.key, sec.label, sec.icon, sec.items, !!expandedSections[sec.key]))}
          </nav>
        </ScrollArea>
        <div className="border-t border-sidebar-border p-2 flex-shrink-0">
          {renderNavButton({ icon: CircleHelp, label: 'Help', path: '/help' })}
        </div>
      </aside>

      {/* Desktop right-side flyout panel — only visible on lg+ screens */}
      {activeFlyoutSection && (
        <div
          ref={flyoutPanelRef}
          className="hidden lg:flex fixed z-50 w-56 flex-col rounded-lg border border-border bg-sidebar shadow-xl overflow-y-auto"
          style={{
            left: '264px',
            top: `${flyoutTop}px`,
            maxHeight: `calc(100vh - ${flyoutTop}px - 16px)`,
            maxWidth: 'calc(100vw - 280px)',
          }}
        >
          <div className="p-1.5 space-y-0.5">
            <p className="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-sidebar-foreground/50">
              {activeFlyoutSection.label}
            </p>
            {activeFlyoutSection.items.map((item, idx) => {
              const prevGroup = idx > 0 ? activeFlyoutSection.items[idx - 1].group : undefined;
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
        </div>
      )}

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
              <SelectTrigger className="h-9 w-auto min-w-0 max-w-[130px] sm:min-w-[150px] sm:max-w-[220px] gap-1.5 text-xs font-medium bg-accent/40 hover:bg-accent/60 border-border mr-auto ml-10 lg:ml-0">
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
            <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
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

        {fullBleed ? (
          children
        ) : (
          <div className="container mx-auto px-6 lg:px-8 py-6 max-w-7xl">
            {children}
          </div>
        )}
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
