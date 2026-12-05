import { Link } from "react-router-dom";
import {
  Bell,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  FileCheck2,
  IdCard,
  IndianRupee,
  NotebookPen,
} from "lucide-react";
import { Panel, StatusBadge, StudentAvatar } from "../../shared/components/ui/index.jsx";
import { formatINR } from "../../shared/utils/moneyUtils.js";
import { displayDate, today, weekday } from "../../shared/utils/dates.js";

export default function StudentDashboard({ workspace }) {
  const {
    student,
    studentClass,
    studentSection,
    activeSession,
    attendance,
    timetable,
    assignments,
    examinations,
    results,
    feeAccount,
    notices,
    calendarEvents,
    notifications,
  } = workspace;

  const refDate = today();
  const dow = weekday(refDate);
  const isHolidayToday = attendance.holidays.includes(refDate) || dow === 0;
  const todaysClasses = isHolidayToday
    ? []
    : timetable.filter((t) => Number(t.day) === dow && t.classId === student.classId);

  const nowTime = new Date().toTimeString().slice(0, 5);
  const nextClass =
    todaysClasses.find((t) => t.end > nowTime) || todaysClasses[0] || null;

  const pendingAssignments = assignments.filter((a) =>
    ["Not Started", "Draft", "Returned for Correction", "Overdue"].includes(
      a.effectiveStatus,
    ),
  );
  const recentEvaluations = assignments.filter((a) => a.evaluation?.feedback);
  const latestResult = results[0] || null;
  const nextDueInstalment =
    feeAccount?.instalments?.find((i) => i.remainingPaise > 0) || null;

  return (
    <>
      {/* Welcome Banner */}
      <section className="student-welcome">
        <div className="student-welcome-left">
          <StudentAvatar
            name={student.name}
            index={student.roll || 0}
            photo={student.photo}
            photoId={student.photoId}
          />
          <div>
            <h1 style={{ margin: 0, fontSize: "clamp(20px, 2.4vw, 28px)" }}>
              Hello, {student.name.split(" ")[0]}
            </h1>
            <div className="muted" style={{ fontSize: 13 }}>
              {studentClass?.name || "Class"}
              {studentSection?.name ? ` · Section ${studentSection.name}` : ""} ·
              Roll {student.roll || "—"} · Admission {student.admission}
            </div>
            <small className="muted">
              Session {activeSession?.name || "—"} · {displayDate(refDate, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
            </small>
          </div>
        </div>
        <StatusBadge status={student.status} />
      </section>

      {/* Next Class Card + Academic Overview Stats */}
      <div className="student-two-col">
        <Panel
          title="Next Class"
          action={<Link className="text-btn" to="/student/timetable">View Timetable</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 8 }}>
            {isHolidayToday ? (
              <p className="muted">School holiday / non-working day today — enjoy your break.</p>
            ) : nextClass ? (
              <>
                <div className="actions between">
                  <strong style={{ fontSize: 17 }}>{nextClass.subjectName}</strong>
                  <StatusBadge status={`Period ${nextClass.period || "—"}`} />
                </div>
                <div className="muted" style={{ fontSize: 13 }}>
                  Teacher: {nextClass.substituteName || nextClass.teacherName}
                  {nextClass.substituteName ? " (Substitute)" : ""} · Room{" "}
                  {nextClass.room || studentClass?.room || "Classroom"}
                </div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {nextClass.start} – {nextClass.end}
                </div>
              </>
            ) : (
              <p className="muted">No remaining classes scheduled for today.</p>
            )}
          </div>
        </Panel>

        <section className="student-stats-grid" aria-label="Academic metrics">
          <Link to="/student/attendance" className="student-stat-card">
            <small>Attendance</small>
            <strong>{attendance.overallPct}%</strong>
            <small>{attendance.presentDays} present / {attendance.workingDays} days</small>
          </Link>
          <Link to="/student/assignments" className="student-stat-card">
            <small>Pending Work</small>
            <strong>{pendingAssignments.length}</strong>
            <small>{assignments.length} published total</small>
          </Link>
          <Link to="/student/results" className="student-stat-card">
            <small>Latest Result</small>
            <strong>{latestResult ? `${latestResult.percentage}%` : "—"}</strong>
            <small>{latestResult ? latestResult.examName : "No published results yet"}</small>
          </Link>
          <Link to="/student/fees" className="student-stat-card">
            <small>Fee Balance</small>
            <strong>{formatINR(feeAccount?.balancePaise || 0)}</strong>
            <small>
              {nextDueInstalment
                ? `Next due ${displayDate(nextDueInstalment.dueDate)}`
                : "All dues settled"}
            </small>
          </Link>
        </section>
      </div>

      {/* Quick Actions */}
      <Panel title="Quick Actions">
        <div className="padded student-quick-grid">
          <Link to="/student/timetable" className="student-quick-btn">
            <CalendarClock size={18} /> Timetable
          </Link>
          <Link to="/student/assignments" className="student-quick-btn">
            <NotebookPen size={18} /> Assignments
          </Link>
          <Link to="/student/results" className="student-quick-btn">
            <FileCheck2 size={18} /> Results
          </Link>
          <Link to="/student/fees" className="student-quick-btn">
            <IndianRupee size={18} /> My Fees
          </Link>
          <Link to="/student/attendance" className="student-quick-btn">
            <CalendarCheck2 size={18} /> Attendance
          </Link>
          <Link to="/student/materials" className="student-quick-btn">
            <BookOpen size={18} /> Study Materials
          </Link>
          <Link to="/student/id-card" className="student-quick-btn">
            <IdCard size={18} /> Digital ID Card
          </Link>
          <Link to="/student/notices" className="student-quick-btn">
            <Bell size={18} /> Notices
          </Link>
        </div>
      </Panel>

      {/* Upcoming Deadlines, Feedback, Exams & Notices */}
      <div className="student-two-col">
        <Panel
          title="Upcoming Assignments"
          action={<Link className="text-btn" to="/student/assignments">All work</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {pendingAssignments.slice(0, 4).map((a) => (
              <Link
                key={a.id}
                to={`/student/assignments/${a.id}`}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{a.title}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {a.subjectName} · Due {displayDate(a.due)}
                  </div>
                </div>
                <StatusBadge status={a.effectiveStatus} />
              </Link>
            ))}
            {!pendingAssignments.length && (
              <p className="muted">All assigned work is up to date.</p>
            )}
          </div>
        </Panel>

        <Panel
          title="Recent Teacher Feedback"
          action={<Link className="text-btn" to="/student/assignments">View</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {recentEvaluations.slice(0, 3).map((a) => (
              <Link
                key={a.id}
                to={`/student/assignments/${a.id}`}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 10,
                  display: "grid",
                  gap: 4,
                }}
              >
                <div className="actions between">
                  <strong>{a.title}</strong>
                  {a.evaluation.marksObtained != null && (
                    <strong>
                      {a.evaluation.marksObtained}/{a.maxMarks || 100}
                    </strong>
                  )}
                </div>
                <small className="muted">{a.evaluation.feedback}</small>
              </Link>
            ))}
            {!recentEvaluations.length && (
              <p className="muted">Teacher evaluation feedback will appear here.</p>
            )}
          </div>
        </Panel>

        <Panel
          title="Upcoming Examinations & Events"
          action={<Link className="text-btn" to="/student/examinations">Schedule</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {examinations.slice(0, 2).map((ex) => (
              <div
                key={ex.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <strong>{ex.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {displayDate(ex.startDate)} – {displayDate(ex.endDate)}
                  </div>
                </div>
                <StatusBadge status={ex.status} />
              </div>
            ))}
            {calendarEvents.slice(0, 3).map((ev) => (
              <div
                key={ev.id}
                style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}
              >
                <span>{ev.title}</span>
                <small className="muted">{displayDate(ev.date)}</small>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Notices & Recent Alerts"
          action={<Link className="text-btn" to="/student/notifications">Inbox</Link>}
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {notices.slice(0, 3).map((n) => (
              <div
                key={n.id}
                style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}
              >
                <strong>{n.title}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {n.category} · {displayDate(n.date || n.publishedAt)}
                </div>
              </div>
            ))}
            {notifications.slice(0, 2).map((nf) => (
              <Link key={nf.id} to={nf.link || "/student/notifications"} className="muted" style={{ fontSize: 12 }}>
                • {nf.title}
              </Link>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
