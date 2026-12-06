import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Login from "../../teacher-portal/pages/Login.jsx";
import { useAuth } from "../../shared/context/AuthContext.jsx";
import { homeFor } from "../../shared/services/authService.js";
import { useStudentWorkspace } from "../hooks/useStudentWorkspace.js";
import { StudentLayout } from "../layouts/StudentLayout.jsx";
import StudentDashboard from "../pages/DashboardPage.jsx";
import ProfilePage from "../pages/ProfilePage.jsx";
import ChangePasswordPage from "../pages/ChangePasswordPage.jsx";
import AttendancePage from "../pages/AttendancePage.jsx";
import {
  MySyllabusPage,
  MyTeachersPage,
  StudentTimetablePage,
} from "../pages/TimetableAndAcademicsPages.jsx";
import {
  AssignmentDetailPage,
  AssignmentsListPage,
  StudyMaterialsPage,
} from "../pages/LearningPages.jsx";
import {
  StudentExamsPage,
  StudentResultsPage,
} from "../pages/ExamsAndResultsPages.jsx";
import {
  DigitalIdCardPage,
  NotificationsPage,
  StudentCalendarPage,
  StudentDocumentsPage,
  StudentFeesPage,
  StudentNoticesPage,
  StudentSettingsPage,
} from "../pages/FeesAndSchoolPages.jsx";

function StudentWorkspaceRoutes() {
  const workspace = useStudentWorkspace();
  return (
    <StudentLayout workspace={workspace}>
      <Routes>
        <Route index element={<Navigate to="/student/dashboard" replace />} />
        <Route path="dashboard" element={<StudentDashboard workspace={workspace} />} />
        <Route path="profile" element={<ProfilePage workspace={workspace} />} />
        <Route path="attendance" element={<AttendancePage workspace={workspace} />} />
        <Route path="timetable" element={<StudentTimetablePage workspace={workspace} />} />
        <Route path="teachers" element={<MyTeachersPage workspace={workspace} />} />
        <Route path="syllabus" element={<MySyllabusPage workspace={workspace} />} />
        <Route path="assignments" element={<AssignmentsListPage workspace={workspace} />} />
        <Route path="assignments/:assignmentId" element={<AssignmentDetailPage workspace={workspace} />} />
        <Route path="materials" element={<StudyMaterialsPage workspace={workspace} />} />
        <Route path="examinations" element={<StudentExamsPage workspace={workspace} />} />
        <Route path="results" element={<StudentResultsPage workspace={workspace} />} />
        <Route path="fees" element={<StudentFeesPage workspace={workspace} initialTab="Overview" />} />
        <Route path="fees/history" element={<StudentFeesPage workspace={workspace} initialTab="Payment History" />} />
        <Route path="fees/receipts" element={<StudentFeesPage workspace={workspace} initialTab="Fee Receipts" />} />
        <Route path="notices" element={<StudentNoticesPage workspace={workspace} />} />
        <Route path="calendar" element={<StudentCalendarPage workspace={workspace} />} />
        <Route path="id-card" element={<DigitalIdCardPage workspace={workspace} />} />
        <Route path="documents" element={<StudentDocumentsPage workspace={workspace} />} />
        <Route path="notifications" element={<NotificationsPage workspace={workspace} />} />
        <Route path="settings" element={<StudentSettingsPage workspace={workspace} />} />
        <Route path="change-password" element={<ChangePasswordPage mandatory={false} />} />
        <Route path="*" element={<Navigate to="/student/dashboard" replace />} />
      </Routes>
    </StudentLayout>
  );
}

export default function StudentRoutes() {
  const { session } = useAuth();
  const loc = useLocation();

  if (!session) {
    return loc.pathname === "/student/login" ? (
      <Login role="student" />
    ) : (
      <Navigate replace to="/student/login" state={{ from: loc.pathname }} />
    );
  }

  const isStudent = session.role === "student";
  const isAdminPreviewStudent =
    session.role === "admin" && session.actingRole === "student";

  if (!isStudent && !isAdminPreviewStudent) {
    return <Navigate to={homeFor(session)} replace />;
  }

  // Enforce mandatory password change before any Student Portal screen mounts
  if (isStudent && !isAdminPreviewStudent && session.mustChangePassword) {
    if (loc.pathname !== "/student/change-password") {
      return <Navigate to="/student/change-password" replace />;
    }
    return <ChangePasswordPage mandatory />;
  }

  if (loc.pathname === "/student/login") {
    return <Navigate to="/student/dashboard" replace />;
  }

  return <StudentWorkspaceRoutes />;
}
