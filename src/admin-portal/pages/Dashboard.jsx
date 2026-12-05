import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import {
  ArrowUpRight,
  ArrowRight,
  GraduationCap,
  UsersRound,
  School,
  ListChecks,
  CalendarDays,
  UserPlus,
  ClipboardCheck,
  Network,
  Megaphone,
  BookOpen,
} from "lucide-react";
import {
  Panel,
  EmptyState,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { today, dayOffset, displayDate } from "../../shared/utils/dates.js";
import { approvals } from "../../shared/services/adminService.js";
import { classLabel, recordLabel } from "../catalog.js";
import { attendanceRate } from "../../teacher-portal/utils/records.js";

const shortcuts = [
  ["students", "Register student", UserPlus],
  ["teachers", "Add teacher", GraduationCap],
  ["teacher-allocation", "Assign teacher", Network],
  ["tasks", "Assign task", ClipboardCheck],
  ["notices", "Publish notice", Megaphone],
  ["clerks", "Create clerk account", UsersRound],
  ["classes", "Create class", School],
  ["timetable", "Create timetable", CalendarDays],
  ["examinations", "Create examination", BookOpen],
];
export function activityRows(db, sessionId) {
  return db.auditLogs
    .filter((a) => !a.updated?.sessionId || a.updated.sessionId === sessionId)
    .slice(0, 5);
}
export function analytics(db, sessionId) {
  const relevant = (r) =>
    (r.sessionId || r.academicSessionId || sessionId) === sessionId;
  const classes = db.classes.filter(relevant),
    date = today(),
    days = Array.from({ length: 14 }, (_, i) => dayOffset(i - 13, date));
  const students = db.studentEnrollments.filter(
    (r) => relevant(r) && r.status === "Active",
  );
  const sets = {
    "Student attendance": days.map((d) => ({
      name: displayDate(d),
      value: attendanceRate(
        db.attendance
          .filter(
            (r) => relevant(r) && r.date === d && r.status === "Submitted",
          )
          .flatMap((r) => Object.values(r.marks)),
      ),
    })),
    "Staff attendance": days.map((d) => ({
      name: displayDate(d),
      value: db.staffAttendance.filter(
        (r) =>
          relevant(r) &&
          r.date === d &&
          ["Present", "Late", "Half Day"].includes(r.status),
      ).length,
    })),
    "Class strength": classes.map((c) => ({
      name: classLabel(db, c.id),
      value: students.filter((s) => s.classId === c.id).length,
    })),
    "Syllabus completion": classes.map((c) => {
      const topics = db.syllabusTopics.filter((t) => t.classId === c.id);
      return {
        name: classLabel(db, c.id),
        value: topics.length
          ? Math.round(
              (100 * topics.filter((t) => t.status === "Completed").length) /
                topics.length,
            )
          : null,
      };
    }),
    "Exam performance": db.examinations.filter(relevant).map((e) => {
      const marks = db.studentMarks.filter(
        (m) => m.examId === e.id && m.examStatus === "Present",
      );
      return {
        name: e.name,
        value: marks.length
          ? Math.round(
              (100 *
                marks.reduce(
                  (sum, m) =>
                    sum +
                    Object.values(m.scores || {}).reduce(
                      (a, b) => a + Number(b),
                      0,
                    ),
                  0,
                )) /
                (marks.length * e.maxMarks),
            )
          : null,
      };
    }),
    "Teacher workload": db.teachers.map((t) => ({
      name: t.name,
      value: db.teacherAssignments.filter(
        (a) => relevant(a) && a.teacherId === t.id && a.status !== "Archived",
      ).length,
    })),
    "Task completion": days.map((d) => ({
      name: displayDate(d),
      value: db.tasks.filter(
        (t) =>
          relevant(t) && t.status === "Completed" && t.updatedAt?.startsWith(d),
      ).length,
    })),
    Registrations: days.map((d) => ({
      name: displayDate(d),
      value: db.students.filter((s) => relevant(s) && s.admissionDate === d)
        .length,
    })),
  };
  return sets;
}
export function AnalyticsChart({ db, sessionId }) {
  const [kind, setKind] = useState("Student attendance"),
    data = analytics(db, sessionId)[kind];
  const bars = [
      "Class strength",
      "Teacher workload",
      "Exam performance",
      "Syllabus completion",
    ].includes(kind),
    Chart = bars ? BarChart : AreaChart;
  return (
    <Panel
      className="trend-card"
      title="School trends"
      action={
        <select
          aria-label="Trend metric"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          {Object.keys(analytics(db, sessionId)).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      }
    >
      <div className="chart-caption">
        <i />
        {kind}
        {[
          "Syllabus completion",
          "Exam performance",
          "Student attendance",
        ].includes(kind)
          ? " (%)"
          : ""}
      </div>
      <div className="admin-chart">
        {data.some((d) => d.value != null) ? (
          <ResponsiveContainer width="100%" height="100%">
            <Chart
              data={data}
              margin={{ top: 8, right: 15, left: -15, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 5"
              />
              <XAxis
                dataKey="name"
                stroke="var(--muted)"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 10 }}
                minTickGap={22}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                stroke="var(--muted)"
                tick={{ fontSize: 10 }}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                }}
              />
              {bars ? (
                <Bar
                  dataKey="value"
                  name={kind}
                  fill="#308399"
                  radius={[5, 5, 0, 0]}
                />
              ) : (
                <Area
                  type="monotone"
                  connectNulls
                  dataKey="value"
                  name={kind}
                  stroke="#238278"
                  strokeWidth={3}
                  fill="#4aa997"
                  fillOpacity={0.14}
                />
              )}
            </Chart>
          </ResponsiveContainer>
        ) : (
          <EmptyState
            title="No observations yet"
            detail="This trend will update as records are added."
          />
        )}
      </div>
    </Panel>
  );
}
export default function Dashboard({ db, sessionId }) {
  const [more, setMore] = useState(false),
    pending = approvals(db).filter(
      (r) => !r.sessionId || r.sessionId === sessionId,
    ),
    relevant = (r) =>
      (r.sessionId || r.academicSessionId || sessionId) === sessionId,
    classes = db.classes.filter((r) => relevant(r) && r.status !== "Archived"),
    active = db.studentEnrollments.filter(
      (s) => relevant(s) && s.status === "Active",
    ),
    date = today(),
    upcoming = db.academicEvents
      .filter((e) => relevant(e) && e.date >= date && e.status !== "Archived")
      .sort((a, b) => a.date.localeCompare(b.date));
  const cards = [
    ["Enrolled students", active.length, "students", GraduationCap, "teal"],
    [
      "Teaching staff",
      db.teachers.filter((t) => t.status !== "Archived").length,
      "teachers",
      UsersRound,
      "blue",
    ],
    ["Active classes", classes.length, "classes", School, "violet"],
    ["Awaiting review", pending.length, "approvals", ListChecks, "amber"],
  ];
  const metrics = [
    ["Clerks", db.clerks.filter((c) => c.status !== "Archived").length],
    ["Sections", db.sections.filter((s) => s.status !== "Archived").length],
    ["Subjects", db.subjects.filter((s) => s.status !== "Archived").length],
    [
      "Student attendance today",
      attendanceRate(
        db.attendance
          .filter(
            (a) => relevant(a) && a.date === date && a.status === "Submitted",
          )
          .flatMap((a) => Object.values(a.marks)),
      )
        ?.toString()
        .concat("%") || "—",
    ],
    [
      "Staff present today",
      db.staffAttendance.filter(
        (r) =>
          relevant(r) &&
          r.date === date &&
          ["Present", "Late", "Half Day"].includes(r.status),
      ).length,
    ],
    [
      "Open teacher tasks",
      db.tasks.filter(
        (t) => relevant(t) && !["Completed", "Archived"].includes(t.status),
      ).length,
    ],
    [
      "Pending leave",
      pending.filter((r) => r.source === "leaveApplications").length,
    ],
    [
      "Pending marks",
      pending.filter((r) => r.source === "marksSubmissions").length,
    ],
    ["Pending plans", pending.filter((r) => r.source === "lessonPlans").length],
    [
      "Upcoming exams",
      db.examinations.filter((e) => relevant(e) && e.examDate >= date).length,
    ],
    [
      "Topics completed",
      db.syllabusTopics.filter((t) => relevant(t) && t.status === "Completed")
        .length +
        " / " +
        db.syllabusTopics.filter(relevant).length,
    ],
  ];
  const reviewGroups = Object.entries(
    pending.reduce(
      (m, r) => ({ ...m, [r.category]: (m[r.category] || 0) + 1 }),
      {},
    ),
  );
  return (
    <>
      <section className="admin-hero">
        <div className="hero-copy">
          <span>
            <CalendarDays size={14} />
            {displayDate(date, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
          <h1>School overview</h1>
          <p>{db.settings.schoolName} · Super Admin workspace</p>
          <Link to="/admin/approvals">
            Open approval centre <ArrowRight size={15} />
          </Link>
        </div>
        <img src="/academy-campus.jpg" alt="Academy campus" />
      </section>
      <div className="admin-stats">
        {cards.map(([label, value, path, Icon, tone]) => (
          <Link to={"/admin/" + path} key={path}>
            <div className={"glyph " + tone}>
              <Icon size={21} />
            </div>
            <ArrowUpRight className="metric-arrow" size={16} />
            <strong>{value}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>
      <Panel
        title="Quick actions"
        action={
          <button className="text-btn" onClick={() => setMore(!more)}>
            {more ? "Show fewer" : "Show all"}
          </button>
        }
      >
        <div className="quick-links">
          {shortcuts.slice(0, more ? 9 : 5).map(([p, l, Icon]) => (
            <Link to={"/admin/" + p + "/create"} key={p}>
              <Icon size={18} />
              {l}
            </Link>
          ))}
        </div>
      </Panel>
      <div className="dashboard-split">
        <AnalyticsChart {...{ db, sessionId }} />
        <Panel
          title="Approval queue"
          action={
            <Link className="text-btn" to="/admin/approvals">
              View all
            </Link>
          }
        >
          {reviewGroups.length ? (
            reviewGroups.slice(0, 5).map(([l, n]) => (
              <Link
                className="admin-line"
                to={"/admin/approvals?category=" + encodeURIComponent(l)}
                key={l}
              >
                <span>{l}</span>
                <StatusBadge tone="amber">{n} pending</StatusBadge>
              </Link>
            ))
          ) : (
            <EmptyState
              title="All caught up"
              detail="New submissions will appear here."
            />
          )}
        </Panel>
      </div>
      <div className="dashboard-split">
        <Panel
          title="Academic calendar"
          action={
            <Link className="text-btn" to="/admin/calendar">
              View calendar
            </Link>
          }
        >
          {upcoming.slice(0, 3).map((e) => (
            <div className="admin-line" key={e.id}>
              <span className="date-tile">
                {e.date.slice(8)}
                <small>{displayDate(e.date, { month: "short" })}</small>
              </span>
              <div>
                <b>{e.title}</b>
                <small>{e.category}</small>
              </div>
            </div>
          ))}
          {!upcoming.length && (
            <div className="padded muted">No upcoming events.</div>
          )}
        </Panel>
        <Panel
          title="Administrative activity"
          action={
            <Link className="text-btn" to="/admin/audit-logs">
              Audit log
            </Link>
          }
        >
          {activityRows(db, sessionId).map((a) => (
            <div className="admin-line" key={a.id}>
              <div>
                <b>{a.action}</b>
                <small>
                  {a.entityType} · {displayDate(a.timestamp)}
                </small>
              </div>
            </div>
          ))}
          {!activityRows(db, sessionId).length && (
            <div className="padded muted">
              Account changes, approvals and corrections appear here as you
              work.
            </div>
          )}
        </Panel>
      </div>
      <details className="panel admin-expand">
        <summary>School indicators</summary>
        <div className="indicator-grid">
          {metrics.map(([l, v]) => (
            <div key={l}>
              <small>{l}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </details>
      <details className="panel admin-expand">
        <summary>Recent registrations and responsibilities</summary>
        {[
          ["students", db.students.filter(relevant)],
          ["users", db.users],
          ["teacherAssignments", db.teacherAssignments.filter(relevant)],
        ].map(([key, rows]) => (
          <div className="padded" key={key}>
            <h3>
              {key === "teacherAssignments"
                ? "Teaching responsibilities"
                : key === "users"
                  ? "Accounts"
                  : "Students"}
            </h3>
            {rows.slice(0, 3).map((r) => (
              <div key={r.id}>{recordLabel(db, key, r)}</div>
            ))}
          </div>
        ))}
      </details>
    </>
  );
}
