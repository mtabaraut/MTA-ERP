import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Command,
  Eye,
  FileSpreadsheet,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Brand,
  Button,
  IconButton,
  Modal,
  SearchBar,
  StatusBadge,
  ThemeToggle,
} from "../../shared/components/ui/index.jsx";
import { PortalSwitcher } from "../../shared/components/PortalSwitcher.jsx";
import { authService } from "../../shared/services/authService.js";
import { CLERK_NAV_GROUPS } from "../navigation.js";

export function ClerkLayout({ workspace, children }) {
  const { db, session, sessionId, setSessionId, isPreview, can, clerkProfile } =
    workspace;
  const navigate = useNavigate();
  const loc = useLocation();
  const [compact, setCompact] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const activePageLabel = useMemo(() => {
    const sub = loc.pathname.replace(/^\/clerk\/?/, "").replace(/\/$/, "");
    const allItems = CLERK_NAV_GROUPS.flatMap((g) => g.items);
    const match = allItems
      .slice()
      .sort((a, b) => b.path.length - a.path.length)
      .find((item) => sub === item.path || sub.startsWith(item.path + "/"));
    return match?.label || "Office Workspace";
  }, [loc.pathname]);

  const clerkInitials = useMemo(() => {
    const parts = String(clerkProfile?.name || "Clerk")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return ((parts[0]?.[0] || "C") + (parts[1]?.[0] || "")).toUpperCase();
  }, [clerkProfile]);

  function handleLogout() {
    setMobileNavOpen(false);
    setProfileOpen(false);
    authService.logout();
    navigate("/clerk/login");
  }

  const visibleGroups = useMemo(
    () =>
      CLERK_NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((item) => can(item.perm)),
      })).filter((g) => g.items.length > 0),
    [can],
  );

  // Recent notifications relevant to Clerk (Admin review decisions + recent notices)
  const notifications = useMemo(() => {
    const items = [];
    const reqSources = [
      ["feeConcessionRequests", "Concession request"],
      ["feeReceiptCancellationRequests", "Receipt cancellation"],
      ["feeRefundRequests", "Fee refund request"],
      ["certificateRecords", "Certificate request"],
    ];
    for (const [key, label] of reqSources) {
      for (const r of db[key] || []) {
        if (r.status && r.status !== "Pending") {
          items.push({
            id: `${key}-${r.id}`,
            title: `${label}: ${r.status}`,
            detail: r.name || r.receiptNumber || r.type || r.id,
            to: "/clerk/my-requests",
          });
        }
      }
    }
    for (const n of (db.notices || []).slice(0, 4)) {
      items.push({
        id: `n-${n.id}`,
        title: n.title,
        detail: `${n.date || ""} · ${n.category || "Notice"}`,
        to: "/clerk/notices",
      });
    }
    return items.slice(0, 8);
  }, [db]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    if (can("students.view")) {
      for (const s of db.students || []) {
        if (
          [s.name, s.admission, s.phone, s.guardianName]
            .join(" ")
            .toLowerCase()
            .includes(q)
        ) {
          out.push({
            id: `stu-${s.id}`,
            label: `${s.name} (${s.admission || "—"})`,
            kind: "Student",
            to: `/clerk/students/${s.id}`,
          });
        }
      }
    }
    if (can("guardians.view")) {
      for (const g of db.guardianRelationships || []) {
        if (
          [g.guardianName, g.phone, g.relationship]
            .join(" ")
            .toLowerCase()
            .includes(q)
        ) {
          out.push({
            id: `grd-${g.id}`,
            label: `${g.guardianName} · ${g.phone || "No phone"}`,
            kind: "Guardian",
            to: `/clerk/parents`,
          });
        }
      }
    }
    if (can(["fees.view", "fees.receipt.generate"])) {
      for (const r of db.feeReceipts || []) {
        if (String(r.receiptNumber || "").toLowerCase().includes(q)) {
          out.push({
            id: `rec-${r.id}`,
            label: `${r.receiptNumber} (${r.status})`,
            kind: "Fee Receipt",
            to: `/clerk/fees/receipts`,
          });
        }
      }
    }
    if (can("students.create")) {
      for (const e of db.admissionEnquiries || []) {
        if (
          [e.applicantName, e.guardianName, e.enquiryNo]
            .join(" ")
            .toLowerCase()
            .includes(q)
        ) {
          out.push({
            id: `enq-${e.id}`,
            label: `${e.applicantName} (${e.enquiryNo})`,
            kind: "Enquiry",
            to: `/clerk/admissions`,
          });
        }
      }
    }
    if (can("teachers.view")) {
      for (const t of db.teachers || []) {
        if ([t.name, t.employeeId].join(" ").toLowerCase().includes(q)) {
          out.push({
            id: `tch-${t.id}`,
            label: `${t.name} · ${t.employeeId}`,
            kind: "Teacher",
            to: `/clerk/teachers`,
          });
        }
      }
    }
    for (const n of db.notices || []) {
      if (String(n.title || "").toLowerCase().includes(q)) {
        out.push({
          id: `ntc-${n.id}`,
          label: n.title,
          kind: "Notice",
          to: `/clerk/notices`,
        });
      }
    }
    return out.slice(0, 14);
  }, [query, db, can]);

  const navContent = (onNavigate) => (
    <div className="clerk-nav">
      <Brand />
      <div className="clerk-role-pill">
        <FileSpreadsheet size={15} />
        <span>CLERK OFFICE PORTAL</span>
      </div>
      <nav aria-label="Clerk portal navigation">
        {visibleGroups.map((g) => (
          <section key={g.group}>
            <div className="group-toggle">
              <span>{g.group}</span>
            </div>
            {g.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={`/clerk/${item.path}`}
                  end={item.path === "students" || item.path === "examinations"}
                  className={({ isActive }) => (isActive ? "current" : "")}
                  onClick={onNavigate}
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
        {session?.actingRole !== "clerk" && (
          <button
            type="button"
            onClick={handleLogout}
            title="Log out"
            aria-label="Log out"
          >
            <LogOut size={17} />
            <span>Log out</span>
          </button>
        )}
        <button
          type="button"
          className="clerk-desktop-only"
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
    <div className={`clerk-shell ${compact ? "compact" : ""}`}>
      <aside className="clerk-rail">{navContent(undefined)}</aside>

      <div className="clerk-main">
        {session?.actingRole === "clerk" && (
          <div className={`clerk-context-bar ${isPreview ? "preview" : ""}`}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {isPreview ? <Eye size={16} /> : <ShieldCheck size={16} />}
              <strong>
                {session.mode} Mode · {clerkProfile?.name || session.displayName}
              </strong>
              <span>
                {isPreview
                  ? "(Read-only inspection as Super Admin)"
                  : "(Administrative Mode · Actions logged as Super Admin)"}
              </span>
            </span>
            <Button
              onClick={() => {
                authService.exitContext();
                window.location.replace("/admin/portal-access");
              }}
            >
              Exit portal view
            </Button>
          </div>
        )}

        <header className="clerk-top">
          <div className="clerk-top-left">
            <IconButton
              className="clerk-mobile-only"
              label="Open clerk navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={19} />
            </IconButton>
            <div className="clerk-crumb" aria-label="Breadcrumb">
              <span>Clerk office</span>
              <ChevronRight size={13} aria-hidden="true" />
              <b>{activePageLabel}</b>
            </div>
          </div>

          <div className="clerk-top-right">
            <button
              type="button"
              className="clerk-search-btn"
              onClick={() => {
                setQuery("");
                setSearchOpen(true);
              }}
              aria-label="Search records"
            >
              <Search size={15} aria-hidden="true" />
              <span className="clerk-desktop-only">Search records</span>
              <span className="clerk-mobile-only">Search</span>
              <kbd className="clerk-desktop-only">
                <Command size={10} aria-hidden="true" /> K
              </kbd>
            </button>
            <label className="clerk-session-pick">
              <CalendarDays size={15} aria-hidden="true" />
              <select
                aria-label="Academic session"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
              >
                {(db.academicSessions || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))}
              </select>
            </label>
            <PortalSwitcher />
            <ThemeToggle />
            <IconButton
              className="clerk-bell-btn"
              label="Notifications"
              onClick={() => setNotifOpen(true)}
            >
              <Bell size={17} />
              {notifications.length > 0 && <i aria-hidden="true" />}
            </IconButton>
            <button
              type="button"
              className="clerk-account-btn"
              onClick={() => setProfileOpen(true)}
            >
              <span className="clerk-avatar-dot" aria-hidden="true">
                {clerkInitials}
              </span>
              <span>{clerkProfile?.name?.split(" ")[0] || "Clerk"}</span>
            </button>
            {session?.actingRole !== "clerk" && (
              <IconButton
                className="clerk-logout-btn"
                label="Log out"
                onClick={handleLogout}
              >
                <LogOut size={17} />
              </IconButton>
            )}
          </div>
        </header>

        <main className="clerk-content">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="clerk-bottom-nav" aria-label="Mobile quick navigation">
        <Link
          to="/clerk/dashboard"
          className={loc.pathname === "/clerk/dashboard" ? "current" : ""}
        >
          <LayoutDashboard size={18} />
          <span>Home</span>
        </Link>
        {can("students.view") ? (
          <Link
            to="/clerk/students"
            className={loc.pathname.startsWith("/clerk/students") ? "current" : ""}
          >
            <Users size={18} />
            <span>Students</span>
          </Link>
        ) : (
          <Link
            to="/clerk/my-requests"
            className={loc.pathname === "/clerk/my-requests" ? "current" : ""}
          >
            <ListChecks size={18} />
            <span>Requests</span>
          </Link>
        )}
        {can("fees.collect") ? (
          <Link
            to="/clerk/fees/collect"
            className={loc.pathname.startsWith("/clerk/fees") ? "current" : ""}
          >
            <IndianRupee size={18} />
            <span>Fees</span>
          </Link>
        ) : can("students.create") ? (
          <Link
            to="/clerk/students/register"
            className={loc.pathname === "/clerk/students/register" ? "current" : ""}
          >
            <UserPlus size={18} />
            <span>Register</span>
          </Link>
        ) : (
          <Link
            to="/clerk/notices"
            className={loc.pathname.startsWith("/clerk/notices") ? "current" : ""}
          >
            <Bell size={18} />
            <span>Notices</span>
          </Link>
        )}
        <Link
          to="/clerk/my-requests"
          className={loc.pathname === "/clerk/my-requests" ? "current" : ""}
        >
          <ListChecks size={18} />
          <span>Requests</span>
        </Link>
        <button type="button" onClick={() => setMobileNavOpen(true)}>
          <Menu size={18} />
          <span>Menu</span>
        </button>
      </nav>

      {mobileNavOpen && (
        <Modal
          title="Clerk Office Menu"
          variant="clerk-mobile-nav"
          onClose={() => setMobileNavOpen(false)}
        >
          {navContent(() => setMobileNavOpen(false))}
        </Modal>
      )}

      {searchOpen && (
        <Modal
          title="Global search (Authorised modules)"
          onClose={() => setSearchOpen(false)}
        >
          <SearchBar
            autoFocus
            value={query}
            onChange={setQuery}
            placeholder="Search student name, admission no, receipt no, guardian..."
          />
          <div className="search-results" style={{ marginTop: 12 }}>
            {searchResults.map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(res.to);
                }}
              >
                <span>{res.label}</span>
                <small>{res.kind}</small>
              </button>
            ))}
            {query.trim() && searchResults.length === 0 && (
              <p className="muted">No matching authorised records found.</p>
            )}
          </div>
        </Modal>
      )}

      {notifOpen && (
        <Modal title="Notifications & Request Updates" onClose={() => setNotifOpen(false)}>
          <div style={{ display: "grid", gap: 10 }}>
            {notifications.map((n) => (
              <Link
                key={n.id}
                to={n.to}
                onClick={() => setNotifOpen(false)}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "grid",
                  gap: 2,
                }}
              >
                <strong>{n.title}</strong>
                <small className="muted">{n.detail}</small>
              </Link>
            ))}
            {!notifications.length && (
              <p className="muted">No recent notifications.</p>
            )}
          </div>
        </Modal>
      )}

      {profileOpen && (
        <Modal title="Clerk Account" onClose={() => setProfileOpen(false)}>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <strong>{clerkProfile?.name || "Office Clerk"}</strong>
              <div className="muted" style={{ fontSize: 13 }}>
                Employee ID: {clerkProfile?.employeeId || "—"} ·{" "}
                {clerkProfile?.designation || "Office Clerk"}
              </div>
              <div style={{ marginTop: 6 }}>
                <StatusBadge status={clerkProfile?.status || "Active"} />
              </div>
            </div>
            <div className="actions">
              <Button
                onClick={() => {
                  setProfileOpen(false);
                  navigate("/clerk/profile");
                }}
              >
                Profile & Permissions
              </Button>
              <Button
                onClick={() => {
                  setProfileOpen(false);
                  navigate("/clerk/settings");
                }}
              >
                Preferences
              </Button>
              {session?.actingRole === "clerk" ? (
                <Button
                  kind="primary"
                  onClick={() => {
                    setProfileOpen(false);
                    authService.exitContext();
                    window.location.replace("/admin/portal-access");
                  }}
                >
                  Exit preview
                </Button>
              ) : (
                <Button
                  icon={LogOut}
                  onClick={handleLogout}
                >
                  Log out
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
