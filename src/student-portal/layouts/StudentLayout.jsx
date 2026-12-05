import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  NotebookPen,
  UserRound,
} from "lucide-react";
import {
  Brand,
  Button,
  IconButton,
  Modal,
  StudentAvatar,
  ThemeToggle,
} from "../../shared/components/ui/index.jsx";
import { PortalSwitcher } from "../../shared/components/PortalSwitcher.jsx";
import { authService } from "../../shared/services/authService.js";
import { STUDENT_NAV_GROUPS } from "../navigation.js";

export function StudentLayout({ workspace, children }) {
  const {
    actor,
    isPreview,
    student,
    academicSessions,
    activeSessionId,
    setSessionId,
    notifications,
  } = workspace;
  const navigate = useNavigate();
  const loc = useLocation();
  const [compact, setCompact] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navContent = (onNav) => (
    <div className="student-nav">
      <Brand />
      <div className="student-role-pill">
        <GraduationCap size={15} />
        <span>STUDENT PORTAL</span>
      </div>
      <nav aria-label="Student portal navigation">
        {STUDENT_NAV_GROUPS.map((g) => (
          <section key={g.group}>
            <div className="group-toggle">
              <span>{g.group}</span>
            </div>
            {g.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={`/student/${item.path}`}
                  end={item.path === "fees"}
                  className={({ isActive }) => (isActive ? "current" : "")}
                  onClick={onNav}
                  title={item.label}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </section>
        ))}
      </nav>
      <footer>
        {!isPreview && (
          <button
            type="button"
            onClick={() => {
              authService.logout();
              navigate("/student/login");
            }}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        )}
        <button
          type="button"
          className="student-desktop-only"
          onClick={() => setCompact((v) => !v)}
          aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
        >
          {compact ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          <span>{compact ? "Expand" : "Collapse menu"}</span>
        </button>
      </footer>
    </div>
  );

  return (
    <div className={`student-shell ${compact ? "compact" : ""}`}>
      <aside className="student-rail">{navContent(undefined)}</aside>

      <div className="student-main">
        {actor?.actingRole === "student" && (
          <div className="student-preview-bar">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Eye size={16} />
              <h2>Student Portal</h2>
              <span>· Preview Mode · {student.name} ({student.admission})</span>
            </span>
            <div className="actions">
              <Button
                onClick={() => {
                  authService.exitContext();
                  window.location.replace("/admin/portal-access");
                }}
              >
                Exit portal view
              </Button>
              <Button
                kind="primary"
                onClick={() => {
                  authService.exitContext();
                  window.location.replace("/admin/dashboard");
                }}
              >
                Return to Admin Portal
              </Button>
            </div>
          </div>
        )}

        <header className="student-top">
          <div className="student-top-left">
            <IconButton
              className="student-mobile-only"
              label="Open student menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={19} />
            </IconButton>
            <Link
              to="/student/dashboard"
              style={{ fontWeight: 700, fontSize: 15 }}
              className="student-mobile-only"
            >
              MTA Student
            </Link>
            <select
              aria-label="Academic session"
              value={activeSessionId}
              onChange={(e) => setSessionId(e.target.value)}
            >
              {academicSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Session {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="student-top-right">
            <PortalSwitcher />
            <ThemeToggle />
            <Link to="/student/notifications" className="student-bell-badge">
              <IconButton label="Notifications" onClick={() => navigate("/student/notifications")}>
                <Bell size={18} />
              </IconButton>
              {unreadCount > 0 && (
                <span className="student-bell-dot">{unreadCount}</span>
              )}
            </Link>
            <Link
              to="/student/profile"
              style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              title="My Profile"
            >
              <StudentAvatar
                name={student.name}
                index={student.roll || 0}
                photo={student.photo}
                photoId={student.photoId}
              />
            </Link>
          </div>
        </header>

        <main className="student-content">{children}</main>
      </div>

      {/* Fixed Mobile Bottom Navigation: Home, Academics, Assignments, Fees, Profile */}
      <nav className="student-bottom-nav" aria-label="Student mobile navigation">
        <Link
          to="/student/dashboard"
          className={loc.pathname === "/student/dashboard" ? "current" : ""}
        >
          <LayoutDashboard size={18} />
          <span>Home</span>
        </Link>
        <Link
          to="/student/attendance"
          className={
            ["/student/attendance", "/student/timetable", "/student/syllabus", "/student/teachers"].some((p) =>
              loc.pathname.startsWith(p),
            )
              ? "current"
              : ""
          }
        >
          <BookOpen size={18} />
          <span>Academics</span>
        </Link>
        <Link
          to="/student/assignments"
          className={loc.pathname.startsWith("/student/assignments") ? "current" : ""}
        >
          <NotebookPen size={18} />
          <span>Assignments</span>
        </Link>
        <Link
          to="/student/fees"
          className={loc.pathname.startsWith("/student/fees") ? "current" : ""}
        >
          <IndianRupee size={18} />
          <span>Fees</span>
        </Link>
        <Link
          to="/student/profile"
          className={loc.pathname.startsWith("/student/profile") ? "current" : ""}
        >
          <UserRound size={18} />
          <span>Profile</span>
        </Link>
      </nav>

      {mobileMenuOpen && (
        <Modal
          title="Student Menu"
          variant="admin-mobile-nav"
          onClose={() => setMobileMenuOpen(false)}
        >
          {navContent(() => setMobileMenuOpen(false))}
        </Modal>
      )}
    </div>
  );
}
