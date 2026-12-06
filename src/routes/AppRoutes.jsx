import {homeFor} from "../shared/services/authService.js";
import { lazy, Suspense, useEffect } from "react";
import {
  Routes,
  Route,
  Navigate,
  Link,
  useLocation,
  useParams,
} from "react-router-dom";
import { useAuth } from "@/shared/context/AuthContext.jsx";
import {
  Brand,
  Panel,
  Skeleton,
  ThemeToggle,
} from "@/shared/components/ui/index.jsx";

const TeacherPortal = lazy(() => import("@/teacher-portal/TeacherPortal.jsx"));
const StudentPortal = lazy(() => import("@/student-portal/StudentPortal.jsx"));
const AdminPortal = lazy(() => import("@/admin-portal/AdminPortal.jsx"));
const ClerkPortal = lazy(() => import("@/clerk-portal/ClerkPortal.jsx"));
const GoogleAccountSetupPage = lazy(() => import("@/shared/components/auth/GoogleAccountSetupPage.jsx"));
const GoogleForgotPasswordPage = lazy(() => import("@/shared/components/auth/GoogleForgotPasswordPage.jsx"));

function RootRedirect() {
  const { session } = useAuth();
  return (
    <Navigate to={homeFor(session)} replace />
  );
}

function LegacyRedirect({ to }) {
  const loc = useLocation();
  const params = useParams();
  const target = typeof to === "function" ? to(params) : to;
  return <Navigate to={target + loc.search} state={loc.state} replace />;
}

function NotFoundPage() {
  return (
    <main className="portal-placeholder">
      <header className="portal-placeholder-bar">
        <Brand />
        <ThemeToggle />
      </header>
      <section className="portal-placeholder-body">
        <Panel className="portal-placeholder-card">
          <div className="padded portal-placeholder-content">
            <h1>Page not found</h1>
            <p className="muted">
              The requested page does not exist in this workspace.
            </p>
            <div className="actions">
              <Link className="btn primary" to="/">
                Return to portal
              </Link>
            </div>
          </div>
        </Panel>
      </section>
    </main>
  );
}

// Safety net: if a modal's scroll-lock cleanup is ever skipped (e.g. navigation
// while a modal is open), reset body overflow on every route change so the page
// can always be scrolled after navigating.
function ScrollLockReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.body.style.overflow = "";
  }, [pathname]);
  return null;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ScrollLockReset />
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/google-setup" element={<GoogleAccountSetupPage />} />
        <Route path="/forgot-password" element={<GoogleForgotPasswordPage />} />
        <Route path="/teacher/*" element={<TeacherPortal />} />
        <Route path="/student/*" element={<StudentPortal />} />
        <Route path="/admin/*" element={<AdminPortal />} />
        <Route path="/clerk/*" element={<ClerkPortal />} />

        {/* Compatibility redirects for Phase 1 root URLs */}
        <Route path="/login" element={<LegacyRedirect to="/teacher/login" />} />
        <Route
          path="/dashboard"
          element={<LegacyRedirect to="/teacher/dashboard" />}
        />
        <Route
          path="/classes"
          element={<LegacyRedirect to="/teacher/classes" />}
        />
        <Route
          path="/classes/:classId"
          element={
            <LegacyRedirect to={(p) => "/teacher/classes/" + p.classId} />
          }
        />
        <Route
          path="/attendance"
          element={<LegacyRedirect to="/teacher/attendance" />}
        />
        <Route
          path="/attendance/history"
          element={<LegacyRedirect to="/teacher/attendance/history" />}
        />
        <Route
          path="/timetable"
          element={<LegacyRedirect to="/teacher/timetable" />}
        />
        <Route
          path="/homework"
          element={<LegacyRedirect to="/teacher/homework" />}
        />
        <Route
          path="/homework/new"
          element={<LegacyRedirect to="/teacher/homework/create" />}
        />
        <Route
          path="/homework/create"
          element={<LegacyRedirect to="/teacher/homework/create" />}
        />
        <Route
          path="/homework/:id/edit"
          element={
            <LegacyRedirect
              to={(p) => "/teacher/homework/" + p.id + "/edit"}
            />
          }
        />
        <Route
          path="/homework/:id"
          element={<LegacyRedirect to={(p) => "/teacher/homework/" + p.id} />}
        />
        <Route
          path="/profile"
          element={<LegacyRedirect to="/teacher/profile" />}
        />
        <Route
          path="/settings"
          element={<LegacyRedirect to="/teacher/settings" />}
        />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
