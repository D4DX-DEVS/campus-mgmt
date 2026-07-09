import { Toaster } from "@/components/ui/toaster";
import { ErrorModal } from "@/components/ui/error-modal";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { BranchProvider } from "@/contexts/BranchContext";
import { PermissionAction, userHasAccess } from "@/utils/accessControl";
import { UserRole } from "@/types";
import Index from "./pages/Index";
import Login from "./pages/Login";
import AdminLogin from "./pages/AdminLogin";
import Dashboard from "./pages/Dashboard";
import Students from "./pages/Students";
import Staff from "./pages/Staff";
import StaffProfile from "./pages/StaffProfile";
import Fees from "./pages/Fees";
import FeeStructures from "./pages/FeeStructures";
import FeeTypeConfigs from "./pages/FeeTypeConfigs";
import Payroll from "./pages/Payroll";
import Expenses from "./pages/Expenses";
import TextBooks from "./pages/TextBooks";
import TextbookIndents from "./pages/TextbookIndents";
import Reports from "./pages/Reports";
import FeeDues from "./pages/FeeDues";
import TransportReport from "./pages/TransportReport";
import Classes from "./pages/Classes";
import Divisions from "./pages/Divisions";
import ExpenseCategories from "./pages/ExpenseCategories";
import IncomeCategories from "./pages/IncomeCategories";
import Coupons from "./pages/Coupons";
import Income from "./pages/Income";
import Departments from "./pages/Departments";
import Designations from "./pages/Designations";
import StaffCategories from "./pages/StaffCategories";
import TransportRoutes from "./pages/TransportRoutes";
import ActivityLog from "./pages/ActivityLog";
import UserAccess from "./pages/UserAccess";
import RoleManagement from "./pages/RoleManagement";
import BranchManagement from "./pages/BranchManagement";
import OrganizationManagement from "./pages/OrganizationManagement";
import OrgTemplates from "./pages/OrgTemplates";
import BranchImport from "./pages/BranchImport";
import { DayBook } from "./pages/accounting/DayBook";
import { Ledger } from "./pages/accounting/Ledger";
import { FeeDetails } from "./pages/accounting/FeeDetails";
import { BalanceSheet } from "./pages/accounting/BalanceSheet";
import { AnnualReport } from "./pages/accounting/AnnualReport";
import { ConcessionReport } from "./pages/accounting/ConcessionReport";
import ExamManagement from "./pages/ExamManagement";
import SubjectManagement from "./pages/SubjectManagement";
import AcademicYearManagement from "./pages/AcademicYearManagement";
import MarkEntryPage from "./pages/MarkEntry";
import StudentPromotion from "./pages/StudentPromotion";
import ExamScore from "./pages/ExamScore";
import ProgressCard from "./pages/ProgressCard";
import AttendanceMarking from "./pages/AttendanceMarking";
import AttendanceReport from "./pages/AttendanceReport";
import LeaveRequests from "./pages/LeaveRequests";
import DomainManagement from './pages/DomainManagement';
import TimetableConfigs from './pages/TimetableConfigs';
import TimetableManager from './pages/TimetableManager';
import MyTimetable from './pages/MyTimetable';
import TeacherTimetable from './pages/TeacherTimetable';
import Help from './pages/Help';
import NotFound from './pages/NotFound';
import OrgLanding from './pages/OrgLanding';
import { OrgBrandingProvider } from '@/contexts/OrgBrandingContext';
import { FeatureProvider } from '@/contexts/FeatureContext';
// LMS pages
import ChapterManagement from './pages/lms/ChapterManagement';
import ChapterContent from './pages/lms/ChapterContent';
import ContentLibrary from './pages/lms/ContentLibrary';
import ContentSchedule from './pages/lms/ContentSchedule';
import LmsCalendar from './pages/lms/LmsCalendar';
import Assessments from './pages/lms/Assessments';
import AssessmentBuilder from './pages/lms/AssessmentBuilder';
import AssessmentResults from './pages/lms/AssessmentResults';
import QuestionPools from './pages/lms/QuestionPools';
import Submissions from './pages/lms/Submissions';
import LmsReports from './pages/lms/LmsReports';
import ProgressDashboard from './pages/lms/ProgressDashboard';
import CloneContent from './pages/lms/CloneContent';
import StudentLms from './pages/lms/StudentLms';
import AttemptQuiz from './pages/lms/AttemptQuiz';
// Student self-service pages
import MyAttendance from './pages/MyAttendance';
import MyMarks from './pages/MyMarks';
import MyFees from './pages/MyFees';
import StaffLeaveRequests from './pages/StaffLeaveRequests';
import Announcements from './pages/Announcements';
import Chat from './pages/Chat';
import AiStudio from './pages/AiStudio';
import WhatsNew from './pages/WhatsNew';
import Website from './pages/Website';
import CertificateMakerPage from './pages/makers/CertificateMakerPage';
import IdCardMakerPage from './pages/makers/IdCardMakerPage';
import LetterGeneratorPage from './pages/makers/LetterGeneratorPage';
import PosterGeneratorPage from './pages/makers/PosterGeneratorPage';
import ProgressReportMakerPage from './pages/makers/ProgressReportMakerPage';
import NoticeBoardMakerPage from './pages/makers/NoticeBoardMakerPage';
import PhotoFrameMakerPage from './pages/makers/PhotoFrameMakerPage';
import Signatories from './pages/Signatories';
import HomeworkManagement from './pages/HomeworkManagement';
import MyHomework from './pages/MyHomework';
import TeacherAllocations from './pages/TeacherAllocations';
// Operations modules
import Admissions from './pages/Admissions';
import AcademicCalendar from './pages/AcademicCalendar';
import Hostel from './pages/Hostel';
import HealthRecords from './pages/HealthRecords';
import Inventory from './pages/Inventory';
import Discipline from './pages/Discipline';
import Communication from './pages/Communication';
import ParentPortal from './pages/ParentPortal';
import Library from './pages/Library';
import MyBooks from './pages/MyBooks';
import Forms from './pages/Forms';
import FormResponses from './pages/FormResponses';

const queryClient = new QueryClient();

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

const App = () => (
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
          </FeatureProvider>
          </BranchProvider>
        </AuthProvider>
      </BrowserRouter>
      </OrgBrandingProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
