import { Fragment, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { ErrorModal } from "@/components/ui/error-modal";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BranchProvider, useBranchContext } from "@/contexts/BranchContext";
import { PermissionAction, userHasAccess } from "@/utils/accessControl";
import { UserRole } from "@/types";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OrgBrandingProvider } from '@/contexts/OrgBrandingContext';
import { FeatureProvider } from '@/contexts/FeatureContext';

// Entry / auth pages are kept eager so the first paint has no lazy flash.
import Index from "./pages/Index";
import Login from "./pages/Login";
import AdminLogin from "./pages/AdminLogin";
import OrgLanding from './pages/OrgLanding';
import NotFound from './pages/NotFound';

// All authenticated feature pages are code-split so the initial bundle stays small.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Students = lazy(() => import("./pages/Students"));
const Staff = lazy(() => import("./pages/Staff"));
const StaffProfile = lazy(() => import("./pages/StaffProfile"));
const Fees = lazy(() => import("./pages/Fees"));
const FeeStructures = lazy(() => import("./pages/FeeStructures"));
const FeeTypeConfigs = lazy(() => import("./pages/FeeTypeConfigs"));
const Payroll = lazy(() => import("./pages/Payroll"));
const Expenses = lazy(() => import("./pages/Expenses"));
const TextBooks = lazy(() => import("./pages/TextBooks"));
const TextbookIndents = lazy(() => import("./pages/TextbookIndents"));
const Reports = lazy(() => import("./pages/Reports"));
const FeeDues = lazy(() => import("./pages/FeeDues"));
const TransportReport = lazy(() => import("./pages/TransportReport"));
const Classes = lazy(() => import("./pages/Classes"));
const Divisions = lazy(() => import("./pages/Divisions"));
const ExpenseCategories = lazy(() => import("./pages/ExpenseCategories"));
const IncomeCategories = lazy(() => import("./pages/IncomeCategories"));
const Coupons = lazy(() => import("./pages/Coupons"));
const Income = lazy(() => import("./pages/Income"));
const Departments = lazy(() => import("./pages/Departments"));
const Designations = lazy(() => import("./pages/Designations"));
const StaffCategories = lazy(() => import("./pages/StaffCategories"));
const TransportRoutes = lazy(() => import("./pages/TransportRoutes"));
const ActivityLog = lazy(() => import("./pages/ActivityLog"));
const UserAccess = lazy(() => import("./pages/UserAccess"));
const RoleManagement = lazy(() => import("./pages/RoleManagement"));
const BranchManagement = lazy(() => import("./pages/BranchManagement"));
const OrganizationManagement = lazy(() => import("./pages/OrganizationManagement"));
const OrgTemplates = lazy(() => import("./pages/OrgTemplates"));
const BranchImport = lazy(() => import("./pages/BranchImport"));
const Accounts = lazy(() => import("./pages/accounting/Accounts"));
const DayBook = lazy(() => import("./pages/accounting/DayBook").then(m => ({ default: m.DayBook })));
const Ledger = lazy(() => import("./pages/accounting/Ledger").then(m => ({ default: m.Ledger })));
const FeeDetails = lazy(() => import("./pages/accounting/FeeDetails").then(m => ({ default: m.FeeDetails })));
const BalanceSheet = lazy(() => import("./pages/accounting/BalanceSheet").then(m => ({ default: m.BalanceSheet })));
const AnnualReport = lazy(() => import("./pages/accounting/AnnualReport").then(m => ({ default: m.AnnualReport })));
const ConcessionReport = lazy(() => import("./pages/accounting/ConcessionReport").then(m => ({ default: m.ConcessionReport })));
const ExamManagement = lazy(() => import("./pages/ExamManagement"));
const SubjectManagement = lazy(() => import("./pages/SubjectManagement"));
const AcademicYearManagement = lazy(() => import("./pages/AcademicYearManagement"));
const MarkEntryPage = lazy(() => import("./pages/MarkEntry"));
const StudentPromotion = lazy(() => import("./pages/StudentPromotion"));
const ExamScore = lazy(() => import("./pages/ExamScore"));
const ProgressCard = lazy(() => import("./pages/ProgressCard"));
const AttendanceMarking = lazy(() => import("./pages/AttendanceMarking"));
const AttendanceReport = lazy(() => import("./pages/AttendanceReport"));
const LeaveRequests = lazy(() => import("./pages/LeaveRequests"));
const DomainManagement = lazy(() => import('./pages/DomainManagement'));
const TimetableConfigs = lazy(() => import('./pages/TimetableConfigs'));
const TimetableManager = lazy(() => import('./pages/TimetableManager'));
const MyTimetable = lazy(() => import('./pages/MyTimetable'));
const TeacherTimetable = lazy(() => import('./pages/TeacherTimetable'));
const Help = lazy(() => import('./pages/Help'));
// LMS pages
const ChapterManagement = lazy(() => import('./pages/lms/ChapterManagement'));
const ChapterContent = lazy(() => import('./pages/lms/ChapterContent'));
const ContentLibrary = lazy(() => import('./pages/lms/ContentLibrary'));
const ContentSchedule = lazy(() => import('./pages/lms/ContentSchedule'));
const LmsCalendar = lazy(() => import('./pages/lms/LmsCalendar'));
const Assessments = lazy(() => import('./pages/lms/Assessments'));
const AssessmentBuilder = lazy(() => import('./pages/lms/AssessmentBuilder'));
const AssessmentResults = lazy(() => import('./pages/lms/AssessmentResults'));
const QuestionPools = lazy(() => import('./pages/lms/QuestionPools'));
const Submissions = lazy(() => import('./pages/lms/Submissions'));
const LmsReports = lazy(() => import('./pages/lms/LmsReports'));
const ProgressDashboard = lazy(() => import('./pages/lms/ProgressDashboard'));
const CloneContent = lazy(() => import('./pages/lms/CloneContent'));
const StudentLms = lazy(() => import('./pages/lms/StudentLms'));
const AttemptQuiz = lazy(() => import('./pages/lms/AttemptQuiz'));
// Student self-service pages
const MyAttendance = lazy(() => import('./pages/MyAttendance'));
const MyMarks = lazy(() => import('./pages/MyMarks'));
const MyFees = lazy(() => import('./pages/MyFees'));
const StaffLeaveRequests = lazy(() => import('./pages/StaffLeaveRequests'));
const Announcements = lazy(() => import('./pages/Announcements'));
const Chat = lazy(() => import('./pages/Chat'));
const AiStudio = lazy(() => import('./pages/AiStudio'));
const WhatsNew = lazy(() => import('./pages/WhatsNew'));
const Website = lazy(() => import('./pages/Website'));
const CertificateMakerPage = lazy(() => import('./pages/makers/CertificateMakerPage'));
const IdCardMakerPage = lazy(() => import('./pages/makers/IdCardMakerPage'));
const LetterGeneratorPage = lazy(() => import('./pages/makers/LetterGeneratorPage'));
const PosterGeneratorPage = lazy(() => import('./pages/makers/PosterGeneratorPage'));
const ProgressReportMakerPage = lazy(() => import('./pages/makers/ProgressReportMakerPage'));
const NoticeBoardMakerPage = lazy(() => import('./pages/makers/NoticeBoardMakerPage'));
const PhotoFrameMakerPage = lazy(() => import('./pages/makers/PhotoFrameMakerPage'));
const Signatories = lazy(() => import('./pages/Signatories'));
const HomeworkManagement = lazy(() => import('./pages/HomeworkManagement'));
const MyHomework = lazy(() => import('./pages/MyHomework'));
const TeacherAllocations = lazy(() => import('./pages/TeacherAllocations'));
// Operations modules
const Admissions = lazy(() => import('./pages/Admissions'));
const AcademicCalendar = lazy(() => import('./pages/AcademicCalendar'));
const Hostel = lazy(() => import('./pages/Hostel'));
const HealthRecords = lazy(() => import('./pages/HealthRecords'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Discipline = lazy(() => import('./pages/Discipline'));
const Communication = lazy(() => import('./pages/Communication'));
const ParentPortal = lazy(() => import('./pages/ParentPortal'));
const Library = lazy(() => import('./pages/Library'));
const MyBooks = lazy(() => import('./pages/MyBooks'));
const Forms = lazy(() => import('./pages/Forms'));
const FormResponses = lazy(() => import('./pages/FormResponses'));

const queryClient = new QueryClient();

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-screen">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
  </div>
);

type RouteAccess = {
  module?: string;
  action?: PermissionAction;
  roles?: UserRole[];
};

const ProtectedRoute = ({
  children,
  access,
}: {
  children: React.ReactNode;
  access?: RouteAccess;
}) => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (access && !userHasAccess(user, access)) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return <>{children}</>;
};

/**
 * A crash on one page must not break the others, and switching branch must reload the page's
 * data (several pages load it once, when they open).
 */
const PageArea = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();
  const { selectedBranchId } = useBranchContext();
  return (
    <ErrorBoundary resetKey={pathname}>
      <Fragment key={selectedBranchId || 'all'}>{children}</Fragment>
    </ErrorBoundary>
  );
};

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <ErrorModal />
      <OrgBrandingProvider>
      <BrowserRouter
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <AuthProvider>
          <BranchProvider>
          <FeatureProvider>
          <Suspense fallback={<PageLoader />}>
          <PageArea>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/org/:orgSlug/login" element={<Login />} />
            {/* Public org landing page — no auth required */}
            <Route path="/org/:orgCode/landing" element={<OrgLanding />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/students"
              element={
                <ProtectedRoute access={{ module: 'students' }}>
                  <Students />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff"
              element={
                <ProtectedRoute access={{ module: 'staff' }}>
                  <Staff />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff/:id"
              element={
                <ProtectedRoute access={{ module: 'staff' }}>
                  <StaffProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fees"
              element={
                <ProtectedRoute access={{ module: 'fees' }}>
                  <Fees />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fee-structures"
              element={
                <ProtectedRoute access={{ module: 'fees' }}>
                  <FeeStructures />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fee-type-configs"
              element={
                <ProtectedRoute access={{ module: 'fees' }}>
                  <FeeTypeConfigs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coupons"
              element={
                <ProtectedRoute access={{ module: 'fees' }}>
                  <Coupons />
                </ProtectedRoute>
              }
            />
            <Route
              path="/payroll"
              element={
                <ProtectedRoute access={{ module: 'payroll' }}>
                  <Payroll />
                </ProtectedRoute>
              }
            />
            <Route
              path="/expenses"
              element={
                <ProtectedRoute access={{ module: 'expenses' }}>
                  <Expenses />
                </ProtectedRoute>
              }
            />
            <Route
              path="/income"
              element={
                <ProtectedRoute access={{ module: 'income' }}>
                  <Income />
                </ProtectedRoute>
              }
            />
            <Route
              path="/textbooks"
              element={
                <ProtectedRoute access={{ module: 'textbooks' }}>
                  <TextBooks />
                </ProtectedRoute>
              }
            />
            <Route
              path="/textbook-indents"
              element={
                <ProtectedRoute access={{ module: 'textbooks' }}>
                  <TextbookIndents />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute access={{ module: 'reports' }}>
                  <Reports />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports/fee-dues"
              element={
                <ProtectedRoute access={{ module: 'reports' }}>
                  <FeeDues />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports/transport"
              element={
                <ProtectedRoute access={{ module: 'reports' }}>
                  <TransportReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/classes"
              element={
                <ProtectedRoute access={{ module: 'classes' }}>
                  <Classes />
                </ProtectedRoute>
              }
            />
            <Route
              path="/divisions"
              element={
                <ProtectedRoute access={{ module: 'divisions' }}>
                  <Divisions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/expense-categories"
              element={
                <ProtectedRoute access={{ module: 'expenses' }}>
                  <ExpenseCategories />
                </ProtectedRoute>
              }
            />
            <Route
              path="/income-categories"
              element={
                <ProtectedRoute access={{ module: 'income' }}>
                  <IncomeCategories />
                </ProtectedRoute>
              }
            />
            <Route
              path="/departments"
              element={
                <ProtectedRoute access={{ module: 'departments' }}>
                  <Departments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/designations"
              element={
                <ProtectedRoute access={{ module: 'designations' }}>
                  <Designations />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff-categories"
              element={
                <ProtectedRoute access={{ module: 'staff' }}>
                  <StaffCategories />
                </ProtectedRoute>
              }
            />
            <Route
              path="/transport-routes"
              element={
                <ProtectedRoute access={{ module: 'transport_routes' }}>
                  <TransportRoutes />
                </ProtectedRoute>
              }
            />
            <Route
              path="/activity-log"
              element={
                <ProtectedRoute access={{ module: 'activity_logs' }}>
                  <ActivityLog />
                </ProtectedRoute>
              }
            />
            <Route
              path="/user-access"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin', 'branch_admin'] }}>
                  <UserAccess />
                </ProtectedRoute>
              }
            />
            <Route
              path="/roles"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <RoleManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organization-management"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin'] }}>
                  <OrganizationManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/org-templates"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <OrgTemplates />
                </ProtectedRoute>
              }
            />
            <Route
              path="/branch-import"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <BranchImport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/branch-management"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <BranchManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/domain-management"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <DomainManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/accounts"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <Accounts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/daybook"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <DayBook />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/ledger"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <Ledger />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/fee-details"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <FeeDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/balance-sheet"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <BalanceSheet />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/annual-report"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <AnnualReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounting/concession-report"
              element={
                <ProtectedRoute access={{ module: 'accounting' }}>
                  <ConcessionReport />
                </ProtectedRoute>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route
              path="/exams"
              element={
                <ProtectedRoute access={{ module: 'exams' }}>
                  <ExamManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/subjects"
              element={
                <ProtectedRoute access={{ module: 'classes' }}>
                  <SubjectManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/academic-years"
              element={
                <ProtectedRoute access={{ module: 'classes' }}>
                  <AcademicYearManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mark-entry"
              element={
                <ProtectedRoute access={{ module: 'marks' }}>
                  <MarkEntryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student-promotion"
              element={
                <ProtectedRoute access={{ module: 'promotions', action: 'update' }}>
                  <StudentPromotion />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exam-score"
              element={
                <ProtectedRoute access={{ module: 'marks' }}>
                  <ExamScore />
                </ProtectedRoute>
              }
            />
            <Route
              path="/progress-card"
              element={
                <ProtectedRoute access={{ module: 'marks' }}>
                  <ProgressCard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/attendance"
              element={
                <ProtectedRoute access={{ module: 'attendance' }}>
                  <AttendanceMarking />
                </ProtectedRoute>
              }
            />
            <Route
              path="/attendance-report"
              element={
                <ProtectedRoute access={{ module: 'attendance' }}>
                  <AttendanceReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leave-requests"
              element={
                <ProtectedRoute>
                  <LeaveRequests />
                </ProtectedRoute>
              }
            />
            <Route
              path="/staff-leave-requests"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin', 'branch_admin', 'teacher', 'staff', 'accountant'] }}>
                  <StaffLeaveRequests />
                </ProtectedRoute>
              }
            />
            <Route
              path="/announcements"
              element={
                <ProtectedRoute>
                  <Announcements />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-studio"
              element={
                <ProtectedRoute access={{ module: 'ai' }}>
                  <AiStudio />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/whats-new"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin', 'branch_admin'] }}>
                  <WhatsNew />
                </ProtectedRoute>
              }
            />
            <Route
              path="/website"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <Website />
                </ProtectedRoute>
              }
            />
            <Route
              path="/website/:section"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <Website />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/certificate"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <CertificateMakerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/id-card"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <IdCardMakerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/letter"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <LetterGeneratorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/poster"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <PosterGeneratorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/progress-report"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <ProgressReportMakerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/notice-board"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <NoticeBoardMakerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/makers/photo-frame"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <PhotoFrameMakerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/signatories"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin'] }}>
                  <Signatories />
                </ProtectedRoute>
              }
            />
            <Route
              path="/homework"
              element={
                <ProtectedRoute access={{ module: 'homework' }}>
                  <HomeworkManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-homework"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyHomework />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher-allocations"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin', 'branch_admin'] }}>
                  <TeacherAllocations />
                </ProtectedRoute>
              }
            />
            <Route
              path="/timetable-configs"
              element={
                <ProtectedRoute access={{ module: 'timetable', action: 'update' }}>
                  <TimetableConfigs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/timetable"
              element={
                <ProtectedRoute access={{ module: 'timetable', action: 'update' }}>
                  <TimetableManager />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-timetable"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyTimetable />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-schedule"
              element={
                <ProtectedRoute access={{ roles: ['teacher'] }}>
                  <TeacherTimetable />
                </ProtectedRoute>
              }
            />
            <Route
              path="/help"
              element={
                <ProtectedRoute>
                  <Help />
                </ProtectedRoute>
              }
            />
            {/* LMS Teacher/Admin Routes */}
            <Route
              path="/lms/chapters"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <ChapterManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/chapters/:chapterId/content"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <ChapterContent />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/content-library"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <ContentLibrary />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/schedule"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <ContentSchedule />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/calendar"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <LmsCalendar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/assessments"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <Assessments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/assessments/builder"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <AssessmentBuilder />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/assessments/builder/:id"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <AssessmentBuilder />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/assessments/:id/results"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <AssessmentResults />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/question-pools"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <QuestionPools />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/submissions"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <Submissions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/reports"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <LmsReports />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/progress"
              element={
                <ProtectedRoute access={{ module: 'lms' }}>
                  <ProgressDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/clone"
              element={
                <ProtectedRoute access={{ roles: ['platform_admin', 'org_admin', 'branch_admin'] }}>
                  <CloneContent />
                </ProtectedRoute>
              }
            />
            {/* LMS Student Routes */}
            <Route
              path="/lms/my-learning"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <StudentLms />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lms/quiz/:id"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <AttemptQuiz />
                </ProtectedRoute>
              }
            />
            {/* Student Self-Service Routes */}
            <Route
              path="/my-attendance"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyAttendance />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-marks"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyMarks />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-fees"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyFees />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-books"
              element={
                <ProtectedRoute access={{ roles: ['student'] }}>
                  <MyBooks />
                </ProtectedRoute>
              }
            />
            {/* Operations Modules */}
            <Route
              path="/admissions"
              element={
                <ProtectedRoute access={{ module: 'admissions' }}>
                  <Admissions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/forms"
              element={
                <ProtectedRoute access={{ module: 'admissions' }}>
                  <Forms />
                </ProtectedRoute>
              }
            />
            <Route
              path="/forms/:id/responses"
              element={
                <ProtectedRoute access={{ module: 'admissions' }}>
                  <FormResponses />
                </ProtectedRoute>
              }
            />
            <Route
              path="/academic-calendar"
              element={
                <ProtectedRoute access={{ module: 'calendar' }}>
                  <AcademicCalendar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hostel"
              element={
                <ProtectedRoute access={{ module: 'hostel' }}>
                  <Hostel />
                </ProtectedRoute>
              }
            />
            <Route
              path="/health"
              element={
                <ProtectedRoute access={{ module: 'health' }}>
                  <HealthRecords />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute access={{ module: 'inventory' }}>
                  <Inventory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/discipline"
              element={
                <ProtectedRoute access={{ module: 'discipline' }}>
                  <Discipline />
                </ProtectedRoute>
              }
            />
            <Route
              path="/library"
              element={
                <ProtectedRoute access={{ module: 'library' }}>
                  <Library />
                </ProtectedRoute>
              }
            />
            <Route
              path="/communication"
              element={
                <ProtectedRoute access={{ module: 'communication' }}>
                  <Communication />
                </ProtectedRoute>
              }
            />
            <Route
              path="/parent"
              element={
                <ProtectedRoute access={{ roles: ['parent'] }}>
                  <ParentPortal />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </PageArea>
          </Suspense>
          </FeatureProvider>
          </BranchProvider>
        </AuthProvider>
      </BrowserRouter>
      </OrgBrandingProvider>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
