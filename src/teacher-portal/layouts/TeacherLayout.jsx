import {getStorageItem,setStorageItem} from "../../shared/utils/storage.js";
import { useAuth } from "../../shared/context/AuthContext.jsx";
import { authService,homeFor } from "../../shared/services/authService.js";
import { useEffect, useState, Suspense } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
  Navigate,
} from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ChevronDown,
  ChevronRight,
  Search,
  CalendarDays,
  Command,
  KeyRound,
  UserRound,
  Settings2,
  CheckCheck,
  BookOpen,
  GraduationCap,
} from "lucide-react";
import { STORAGE_KEYS } from "../../shared/constants/storageKeys.js";
import {
  Brand,
  IconButton,
  ThemeToggle,
  Modal,
  Drawer,
  SearchBar,
  EmptyState,
  Button,
  StatusBadge,
  Skeleton,
  ErrorState,
} from "../../shared/components/ui/index.jsx";
import { displayDate } from "../../shared/utils/dates.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import { navGroups, navItems } from "../components/navigation.js";
import { notificationService } from "../services/teacherService.js";
import { classInfo, visibleNotifications } from "../utils/records.js";
import { getParentDirectory } from "../services/communicationService.js";

function findActiveNav(pathname) {
  return navItems.find(
    (item) =>
      pathname.startsWith(item.path) ||
      item.matchPaths?.some((p) => pathname.startsWith(p)),
  );
}

export function ProtectedRoute() {
  const { session } = useAuth(),
    loc = useLocation();
  if (session && session.role!=="teacher" && !session.actingTeacherId) return <Navigate to={homeFor(session)} replace />;
  return session ? (
    <TeacherLayout />
  ) : (
    <Navigate
      to="/teacher/login"
      state={{ from: loc.pathname + loc.search }}
      replace
    />
  );
}

function NavItems({ items, onGo }) {
  return items.map(({ path, label, icon: Icon }) => (
    <NavLink key={path} to={path} onClick={onGo} title={label}>
      <Icon size={19} />
      <span>{label}</span>
    </NavLink>
  ));
}

export function Sidebar({ onGo, collapse, toggle, mobile = false }) {
  const { logout, db } = useTeacherPortal();
  const [openGroups, setOpenGroups] = useState({
    overview: true,
    classroom: true,
    academics: true,
    responsibilities: true,
    communication: true,
    professional: true,
    account: true,
  });

  function toggleGroup(id) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className={"side-inner " + (collapse ? "compact" : "")}>
      <Brand />
      <div className="portal-label">
        <i />
        Teacher portal
      </div>
      <nav aria-label="Workspace navigation">
        {navGroups.map((group) => {
          const isOpen = collapse || openGroups[group.id];
          return (
            <div className="nav-group" key={group.id}>
              <button
                type="button"
                className="nav-group-toggle"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
              >
                <span>{group.title}</span>
                <ChevronDown
                  size={13}
                  style={{
                    transform: isOpen ? "none" : "rotate(-90deg)",
                    transition: "transform 0.15s",
                  }}
                />
              </button>
              {isOpen && <NavItems items={group.items} onGo={onGo} />}
            </div>
          );
        })}
      </nav>
      <div className="side-foot">
        <div className="session-side">
          <GraduationCap size={19} />
          <span>
            Academic session<strong>{db.academicSessions[0]?.name || "Current"}</strong>
          </span>
        </div>
        <button title="Log out" onClick={logout}>
          <LogOut size={18} />
          <span>Log out</span>
        </button>
        {!mobile && (
          <button
            title={collapse ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggle}
          >
            {collapse ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
            <span>Collapse sidebar</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function MobileNavigation({ onMore }) {
  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {[0, 1, 2, 4].map((i) => {
        const { path, short, icon: Icon } = navItems[i];
        return (
          <NavLink key={path} to={path}>
            <Icon size={20} />
            {short}
          </NavLink>
        );
      })}
      <button onClick={onMore}>
        <MoreHorizontal size={20} />
        More
      </button>
    </nav>
  );
}

export function NotificationPanel({ onClose }) {
  const { db, run } = useTeacherPortal();
  const visible = visibleNotifications(db);
  return (
    <Drawer title="Notifications" onClose={onClose}>
      <div className="actions between">
        <span className="muted">
          {visible.filter((n) => !n.read).length} unread
        </span>
        <div className="actions">
          <Link
            className="text-btn"
            to="/teacher/notifications"
            onClick={onClose}
          >
            Open centre
          </Link>
          <Button
            icon={CheckCheck}
            disabled={visible.every((n) => n.read)}
            onClick={() =>
              run(notificationService.read(), "All notifications marked as read")
            }
          >
            Mark all read
          </Button>
        </div>
      </div>
      {!visible.length && (
        <EmptyState
          title="No visible notifications"
          detail="Manage notification categories in Settings."
        />
      )}
      {visible.map((n) => (
        <article className="notice" key={n.id}>
          <div className="actions between">
            <small>
              {n.type} · {displayDate(n.date)}
            </small>
            {!n.read && <StatusBadge tone="blue">Unread</StatusBadge>}
          </div>
          <h3>{n.title}</h3>
          <p>{n.body}</p>
          <div className="actions">
            {n.link && (
              <Link className="text-btn" to={n.link} onClick={onClose}>
                Open
              </Link>
            )}
            {!n.read && (
              <button
                className="text-btn"
                onClick={() =>
                  run(
                    notificationService.read(n.id),
                    "Notification marked as read",
                  )
                }
              >
                Mark as read
              </button>
            )}
          </div>
        </article>
      ))}
    </Drawer>
  );
}

function GlobalSearch({ onClose }) {
  const { db } = useTeacherPortal(),
    [q, setQ] = useState(""),
    go = useNavigate();
  const entries = [
    ...navItems.map((i) => [i.label, "Page", i.path]),
    ...db.classes.map((c) => [
      classInfo(db, c.id).label,
      "Class",
      "/teacher/classes/" + c.id,
    ]),
    ...db.homework.map((h) => [
      h.title,
      "Homework",
      "/teacher/homework/" + h.id,
    ]),
    ...(db.syllabi || []).map((s) => [
      s.title,
      "Syllabus",
      "/teacher/syllabus/" + s.id,
    ]),
    ...(db.examinations || []).map((e) => [
      e.name,
      "Examination",
      "/teacher/examinations/" + e.id,
    ]),
    ...(db.notices || []).map((n) => [
      n.title,
      "Notice",
      "/teacher/notices/" + n.id,
    ]),
    ...(db.tasks || []).map((t) => [
      t.title,
      "Task",
      "/teacher/tasks/" + t.id,
    ]),
    ...(db.leaveApplications || []).map((l) => [
      l.reason || "Leave application",
      "Leave",
      "/teacher/leave/" + l.id,
    ]),
    ...db.students.map((s) => [
      s.name,
      "Student · " + classInfo(db, s.classId).label,
      "/teacher/classes/" + s.classId + "?student=" + s.id,
    ]),
    ...getParentDirectory(db).entries.map((entry) => [
      `${entry.primaryContact.guardianName} (${entry.student.name})`,
      "Parent contact",
      "/teacher/communication",
    ]),
  ];
  const results = entries
    .filter((e) =>
      e.slice(0, 2).join(" ").toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 12);
  return (
    <Modal title="Search workspace" onClose={onClose}>
      <SearchBar
        autoFocus
        placeholder="Search pages, classes, students or homework"
        value={q}
        onChange={setQ}
      />
      <div className="search-results">
        {results.map(([name, type, path]) => (
          <button
            key={path + name}
            onClick={() => {
              go(path);
              onClose();
            }}
          >
            <span>{name}</span>
            <small>{type}</small>
          </button>
        ))}
        {!results.length && <EmptyState />}
      </div>
    </Modal>
  );
}

export function Breadcrumb({ label }) {
  return (
    <div className="crumb">
      <BookOpen size={16} />
      <span>Teacher portal</span>
      <ChevronRight size={13} />
      <strong>{label}</strong>
    </div>
  );
}

function Header({ open }) {
  const { db, photo, logout } = useTeacherPortal(),
    loc = useLocation(),
    [menu, setMenu] = useState(false);
  const active = findActiveNav(loc.pathname),
    unread = visibleNotifications(db).filter((n) => !n.read).length;
  useEffect(() => {
    if (!menu) return;
    function dismiss(e) {
      if (
        e.type === "keydown"
          ? e.key === "Escape"
          : !e.target.closest(".account-menu")
      )
        setMenu(false);
    }
    document.addEventListener("click", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("click", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [menu]);
  return (
    <header className="topbar">
      <div className="mobile-menu">
        <IconButton label="Open navigation" onClick={() => open("nav")}>
          <Menu size={21} />
        </IconButton>
      </div>
      <Breadcrumb label={active?.label || "Workspace"} />
      <div className="header-tools">
        <button
          className="global-search"
          onClick={() => open("search")}
          aria-label="Search workspace"
        >
          <Search size={16} />
          <span>Search workspace</span>
          <kbd>
            <Command size={10} /> K
          </kbd>
        </button>
        <span className="academic">
          <CalendarDays size={15} />
          {db.academicSessions[0]?.name || "Current"}
        </span>
        <ThemeToggle />
        <button
          className="iconbtn bell"
          onClick={() => open("notices")}
          aria-label={"Notifications, " + unread + " unread"}
        >
          <Bell size={19} />
          {unread > 0 && <b>{unread}</b>}
        </button>
        <div className="account-menu">
          <button
            aria-label="Teacher account menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <img src={photo || db.teachers[0]?.photo || "/crest.svg"} alt="" />
            <ChevronDown size={14} />
          </button>
          {menu && (
            <div className="dropdown">
              {[
                [UserRound, "My profile", "/teacher/profile"],
                [Settings2, "Settings", "/teacher/settings"],
                [KeyRound, "Change password", "/teacher/settings?password=1"],
              ].map(([Icon, label, to]) => (
                <Link key={label} to={to} onClick={() => setMenu(false)}>
                  <Icon size={16} />
                  {label}
                </Link>
              ))}
              <button onClick={logout}>
                <LogOut size={16} />
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function TeacherLayout() {
  const {session}=useAuth();
  const leaveView=()=>{authService.exitContext();window.location.replace("/admin/portal-access");};
  const { db, error, reload } = useTeacherPortal(),
    [overlay, open] = useState(""),
    [compact, setCompact] = useState(
      () => getStorageItem(STORAGE_KEYS.SIDEBAR) === "compact",
    ),
    loc = useLocation(),
    reduced = useReducedMotion();
  useEffect(() => {
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open((old) => (old === "search" ? "" : "search"));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title =
      (findActiveNav(loc.pathname)?.label || "Workspace") +
      " · Mother Teresa Academy";
  }, [loc.pathname]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!db) return <Skeleton />;
  const close = () => open("");
  return (
    <div className={"shell " + (compact ? "collapsed" : "")}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <Sidebar
          collapse={compact}
          toggle={() => {
            setStorageItem(
              STORAGE_KEYS.SIDEBAR,
              compact ? "full" : "compact",
            );
            setCompact(!compact);
          }}
        />
      </aside>
      <div className="workspace">
        <Header open={open} />
        {session.actingTeacherId && <section className="acting-banner"><strong>{session.mode} Mode · {db.teachers[0]?.name || "Teacher"} ({db.teachers[0]?.employeeId || ""})</strong><span>{session.mode==="Preview"?"Read-only access":"Acting as Super Admin"}</span><button className="btn" onClick={leaveView}>Exit portal view</button><button className="text-btn" onClick={()=>{authService.exitContext();window.location.replace("/admin/dashboard");}}>Return to Admin Portal</button></section>}
        <main id="main" tabIndex={-1}>
          <motion.div
            key={loc.pathname}
            initial={reduced ? false : { opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            <Suspense fallback={<Skeleton />}>
              <Outlet context={{ open }} />
            </Suspense>
          </motion.div>
        </main>
      </div>
      <MobileNavigation onMore={() => open("nav")} />
      {overlay === "nav" && (
        <Modal title="Teacher portal" variant="nav-dialog" onClose={close}>
          <Sidebar mobile onGo={close} />
        </Modal>
      )}
      {overlay === "search" && <GlobalSearch onClose={close} />}
      {overlay === "notices" && <NotificationPanel onClose={close} />}
    </div>
  );
}

export const AppLayout = TeacherLayout;
