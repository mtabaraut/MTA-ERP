import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileCheck2,
  Plus,
  XCircle,
} from "lucide-react";
import {
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  SearchBar,
  StatCard,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { computeLeaveBalances } from "../../services/leaveService.js";

const LEAVE_STATUSES = [
  "Draft",
  "Submitted",
  "Under Review",
  "Approved",
  "Rejected",
  "Withdrawn",
  "Cancellation Requested",
];

export default function LeaveOverview() {
  const { db } = useTeacherPortal();
  const [q, setQ] = useState("");
  const [typeId, setTypeId] = useState("");
  const [status, setStatus] = useState("");

  const dToday = today();
  const balances = computeLeaveBalances(db);
  const apps = db.leaveApplications || [];

  const totalAvailable = balances
    .filter((b) => b.available != null)
    .reduce((n, b) => n + b.available, 0);
  const totalUsed = balances.reduce((n, b) => n + b.used, 0);
  const pendingCount = apps.filter((a) =>
    ["Submitted", "Under Review"].includes(a.status),
  ).length;
  const approvedCount = apps.filter((a) => a.status === "Approved").length;
  const rejectedCount = apps.filter((a) => a.status === "Rejected").length;
  const upcomingApproved = apps.filter(
    (a) => a.status === "Approved" && a.endDate >= dToday,
  ).length;

  const filtered = apps
    .filter((a) => {
      const lt = (db.leaveTypes || []).find((x) => x.id === a.leaveTypeId);
      return (
        (!typeId || a.leaveTypeId === typeId) &&
        (!status || a.status === status) &&
        (!q ||
          [lt?.name, a.reason, a.remarks, a.status]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()))
      );
    })
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const stats = [
    [CheckCircle2, "Available balance", totalAvailable + "d", "green"],
    [CalendarDays, "Used leaves", totalUsed + "d", "teal"],
    [Clock3, "Pending applications", pendingCount, "amber"],
    [FileCheck2, "Approved leaves", approvedCount, "blue"],
    [XCircle, "Rejected leaves", rejectedCount, "rose"],
    [CalendarDays, "Upcoming approved", upcomingApproved, "violet"],
  ];

  return (
    <>
      <PageHeader
        title="Staff leave management"
        subtitle="Track leave balances, view affected class periods and apply for leave."
      >
        <Link className="btn primary" to="/teacher/leave/apply">
          <Plus size={17} />
          Apply for leave
        </Link>
      </PageHeader>

      <div className="stats-grid">
        {stats.map(([Icon, label, value, tone]) => (
          <StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />
        ))}
      </div>

      <Panel title="Leave balances (mock school policy)" icon={CalendarDays}>
        <div className="leave-balance-grid">
          {balances.map(({ leaveType, allocated, used, pending, available }) => (
            <div className="leave-balance-card" key={leaveType.id}>
              <div className="actions between">
                <strong>{leaveType.name}</strong>
                <StatusBadge tone="blue">{leaveType.code}</StatusBadge>
              </div>
              <div className="leave-balance-nums">
                <b>{available != null ? `${available} days` : "On request"}</b>
                <small>
                  {leaveType.balanceTracked
                    ? `Used ${used} · Pending ${pending} · Quota ${allocated}`
                    : `Used ${used} · Pending ${pending}`}
                </small>
              </div>
              <small className="muted">{leaveType.policyNote}</small>
            </div>
          ))}
        </div>
      </Panel>

      <div className="filters" style={{ marginTop: "18px" }}>
        <SearchBar
          placeholder="Search leave reason or type"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Leave type"
          value={typeId}
          onChange={setTypeId}
          options={[
            ["", "All leave types"],
            ...(db.leaveTypes || []).map((lt) => [lt.id, lt.name]),
          ]}
        />
        <FilterDropdown
          label="Status"
          value={status}
          onChange={setStatus}
          options={[["", "All statuses"], ...LEAVE_STATUSES]}
        />
      </div>

      {filtered.length ? (
        <div className="cards">
          {filtered.map((app) => {
            const lt = (db.leaveTypes || []).find(
              (x) => x.id === app.leaveTypeId,
            );
            return (
              <article className="class-card" key={app.id}>
                <div className="actions between">
                  <StatusBadge tone="blue">{lt?.code || "LV"}</StatusBadge>
                  <StatusBadge>{app.status}</StatusBadge>
                </div>
                <h2>
                  <Link to={`/teacher/leave/${app.id}`}>
                    {lt?.name || "Leave Application"}
                  </Link>
                </h2>
                <p>{app.reason || "Draft application"}</p>
                <div className="assignment-dates">
                  <small>
                    From <b>{displayDate(app.startDate)}</b>
                  </small>
                  <small>
                    To <b>{displayDate(app.endDate)}</b>
                  </small>
                  <small>
                    Duration <b>{app.requestedDays}d</b>
                  </small>
                </div>
                <div className="actions">
                  <Link className="btn" to={`/teacher/leave/${app.id}`}>
                    View details
                  </Link>
                  {app.status === "Draft" && (
                    <Link
                      className="text-btn"
                      to={`/teacher/leave/apply?draft=${app.id}`}
                    >
                      Edit draft
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Panel>
          <EmptyState
            title="No leave applications"
            detail="Adjust filters or apply for leave."
          />
        </Panel>
      )}
    </>
  );
}
