import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Login from "../../teacher-portal/pages/Login.jsx";
import { useAuth } from "../../shared/context/AuthContext.jsx";
import { homeFor } from "../../shared/services/authService.js";
import { useClerkWorkspace } from "../hooks/useClerkWorkspace.js";
import { ClerkLayout } from "../layouts/ClerkLayout.jsx";
import { AccessDenied } from "../pages/AccessDenied.jsx";
import ClerkDashboard from "../pages/Dashboard.jsx";
import ClassesAndSectionsPage from "../pages/ClassesAndSectionsPage.jsx";
import {
  RegisterStudentPage,
  StudentDirectoryPage,
  StudentProfilePage,
} from "../pages/StudentsPages.jsx";
import AdmissionsPage from "../pages/AdmissionsPages.jsx";
import {
  DocumentsPage,
  ParentDirectoryPage,
} from "../pages/ParentsAndDocumentsPages.jsx";
import {
  CollectFeesPage,
  ConcessionsAndRefundsPage,
  DailyCollectionAndReportsPage,
  FeeAccountsPage,
  FeeDashboardPage,
  FeeInstalmentsPage,
  FeeStructuresPage,
  OutstandingFeesPage,
  PaymentsAndReceiptsPage,
} from "../pages/FeesPages.jsx";
import {
  ClerkExamDetailRedirectPage,
  ClerkExaminationsPage,
  ClerkExamResultsPage,
  ClerkExamSchedulePage,
  ClerkExamWizardWrapper,
  ClerkMarksMonitoringPage,
  TeacherDirectoryPage,
  TimetableManagerPage,
} from "../pages/AcademicsPages.jsx";
import {
  StaffAttendanceViewPage,
  StudentAttendanceViewPage,
} from "../pages/AttendancePages.jsx";
import {
  CalendarPage,
  CertificatesPage,
  ClerkProfilePage,
  ClerkSettingsPage,
  IdCardsPage,
  MyActivityPage,
  MyRequestsPage,
  NoticesPage,
  ReportsPage,
} from "../pages/OperationsPages.jsx";

function RequirePermission({ workspace, perm, children }) {
  if (!perm || workspace.can(perm)) return children;
  return <AccessDenied permission={Array.isArray(perm) ? perm.join(" / ") : perm} />;
}

function ClerkWorkspaceRoutes() {
  const workspace = useClerkWorkspace();
  const guard = (perm, element) => (
    <RequirePermission workspace={workspace} perm={perm}>
      {element}
    </RequirePermission>
  );

  return (
    <ClerkLayout workspace={workspace}>
      <Routes>
        <Route index element={<Navigate to="/clerk/dashboard" replace />} />
        <Route path="dashboard" element={<ClerkDashboard workspace={workspace} />} />
        <Route path="my-requests" element={<MyRequestsPage workspace={workspace} />} />

        {/* Students & Guardians */}
        <Route path="students" element={guard("students.view", <StudentDirectoryPage workspace={workspace} />)} />
        <Route path="students/register" element={guard("students.create", <RegisterStudentPage workspace={workspace} />)} />
        <Route path="students/:studentId" element={guard("students.view", <StudentProfilePage workspace={workspace} />)} />
        <Route path="admissions" element={guard("students.create", <AdmissionsPage workspace={workspace} />)} />
        <Route path="parents" element={guard("guardians.view", <ParentDirectoryPage workspace={workspace} />)} />
        <Route path="documents" element={guard("documents.manage", <DocumentsPage workspace={workspace} />)} />

        {/* Fees & Finance */}
        <Route path="fees/dashboard" element={guard("fees.view", <FeeDashboardPage workspace={workspace} />)} />
        <Route path="fees/collect" element={guard("fees.collect", <CollectFeesPage workspace={workspace} />)} />
        <Route path="fees/accounts" element={guard("fees.view", <FeeAccountsPage workspace={workspace} />)} />
        <Route path="fees/structures" element={guard(["fees.configure", "fees.view"], <FeeStructuresPage workspace={workspace} />)} />
        <Route path="fees/instalments" element={guard("fees.view", <FeeInstalmentsPage workspace={workspace} />)} />
        <Route path="fees/outstanding" element={guard("fees.view", <OutstandingFeesPage workspace={workspace} />)} />
        <Route path="fees/payments" element={guard("fees.view", <PaymentsAndReceiptsPage workspace={workspace} mode="payments" />)} />
        <Route path="fees/receipts" element={guard(["fees.receipt.generate", "fees.view"], <PaymentsAndReceiptsPage workspace={workspace} mode="receipts" />)} />
        <Route path="fees/concessions" element={guard(["fees.concession.request", "fees.refund.request", "fees.view"], <ConcessionsAndRefundsPage workspace={workspace} />)} />
        <Route path="fees/daily-collection" element={guard("fees.view", <DailyCollectionAndReportsPage workspace={workspace} />)} />
        <Route path="fees/reports" element={guard(["reports.export", "fees.view"], <DailyCollectionAndReportsPage workspace={workspace} isReportHub />)} />

        {/* Academics */}
        <Route path="classes" element={guard(["classes.create", "sections.create"], <ClassesAndSectionsPage workspace={workspace} />)} />
        <Route path="teachers" element={guard("teachers.view", <TeacherDirectoryPage workspace={workspace} />)} />
        <Route path="timetable" element={guard("timetable.view", <TimetableManagerPage workspace={workspace} />)} />
        <Route path="examinations" element={guard(["examinations.create", "examinations.edit", "examinations.schedule", "examinations.monitor", "marks.view", "results.view"], <ClerkExaminationsPage workspace={workspace} />)} />
        <Route path="examinations/create" element={guard("examinations.create", <ClerkExamWizardWrapper workspace={workspace} />)} />
        <Route path="examinations/:examId/edit" element={guard("examinations.edit", <ClerkExamWizardWrapper workspace={workspace} />)} />
        <Route path="examinations/schedules" element={guard(["examinations.schedule", "examinations.monitor"], <ClerkExamSchedulePage workspace={workspace} />)} />
        <Route path="examinations/marks" element={guard(["examinations.monitor", "marks.view"], <ClerkMarksMonitoringPage workspace={workspace} />)} />
        <Route path="examinations/results" element={guard(["results.view", "results.export"], <ClerkExamResultsPage workspace={workspace} />)} />
        <Route path="examinations/:examId" element={guard(["examinations.create", "examinations.edit", "examinations.monitor", "results.view"], <ClerkExamDetailRedirectPage workspace={workspace} />)} />

        {/* Attendance */}
        <Route path="attendance/students" element={guard("attendance.view", <StudentAttendanceViewPage workspace={workspace} />)} />
        <Route path="attendance/staff" element={guard("attendance.view", <StaffAttendanceViewPage workspace={workspace} />)} />

        {/* Certificates & ID Cards */}
        <Route path="certificates" element={guard("certificates.generate", <CertificatesPage workspace={workspace} />)} />
        <Route path="id-cards" element={guard(["students.view", "certificates.generate"], <IdCardsPage workspace={workspace} />)} />

        {/* Communication & Reports */}
        <Route path="notices" element={<NoticesPage workspace={workspace} />} />
        <Route path="calendar" element={<CalendarPage workspace={workspace} />} />
        <Route path="reports" element={guard("reports.export", <ReportsPage workspace={workspace} />)} />
        <Route path="activity" element={<MyActivityPage workspace={workspace} />} />
        <Route path="profile" element={<ClerkProfilePage workspace={workspace} />} />
        <Route path="settings" element={<ClerkSettingsPage />} />

        <Route path="*" element={<Navigate to="/clerk/dashboard" replace />} />
      </Routes>
    </ClerkLayout>
  );
}

export default function ClerkRoutes() {
  const { session } = useAuth();
  const loc = useLocation();

  if (!session) {
    return loc.pathname === "/clerk/login" ? (
      <Login role="clerk" />
    ) : (
      <Navigate replace to="/clerk/login" state={{ from: loc.pathname }} />
    );
  }

  const isClerk = session.role === "clerk";
  const isAdminActingAsClerk =
    session.role === "admin" && session.actingRole === "clerk";

  if (!isClerk && !isAdminActingAsClerk) {
    return <Navigate to={homeFor(session)} replace />;
  }

  if (loc.pathname === "/clerk/login") {
    return <Navigate to="/clerk/dashboard" replace />;
  }

  return <ClerkWorkspaceRoutes />;
}
