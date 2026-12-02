import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  BookOpen,
  Users,
  CalendarClock,
  ClipboardList,
  NotebookPen,
  Files,
  CalendarDays,
  ClipboardCheck,
  Plus,
  School,
  ChevronRight,
  Activity,
  Bell,
  CalendarRange,
  Layers3,
  Target,
  FileSpreadsheet,
  Megaphone,
  ChevronDown,
  CheckSquare,
  UserCheck,
  CalendarOff,
  MessageSquare,
  LogIn,
  LogOut,
  AlertTriangle,
} from "lucide-react";
import {
  Button,
  Panel,
  ProgressBar,
  EmptyState,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import {
  today,
  displayDate,
  dayOffset,
  schoolTime,
  weekday,
} from "../../shared/utils/dates.js";
import { ASSETS } from "../../assets/index.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import {
  classInfo,
  roster,
  submitted,
  homeworkStatus,
  lessons,
  schedule,
  nextPeriod,
  attendanceRate,
  visibleNotifications,
  hasPendingSubmissions,
} from "../utils/records.js";
import { computeOverallSyllabusStats } from "../utils/syllabusUtils.js";
import { examinationService } from "../services/examinationService.js";
import { getCalendarEvents } from "../services/calendarService.js";
import { isTaskOverdue } from "../services/taskService.js";
import {
  formatDurationMinutes,
  staffAttendanceService,
} from "../services/staffAttendanceService.js";

export function StatCard({ icon: Icon, label, value, to, tone }) {
  return (
    <Link className="stat" to={to}>
      <span className={"glyph " + tone}>
        <Icon size={19} />
      </span>
      <strong>{value}</strong>
      <span>{label}</span>
    </Link>
  );
}

export default function Dashboard() {
  const { db, run } = useTeacherPortal(),
    { open } = useOutletContext(),
    teacher = db.teachers[0],
    date = today(),
    hour = Number(schoolTime().slice(0, 2));
  const [showSecondary, setShowSecondary] = useState(true);
  const [busyPunch, setBusyPunch] = useState(false);

  const periods = lessons(schedule(db)),
    next = nextPeriod(db),
    active = db.homework.filter((h) => homeworkStatus(db, h) === "Active"),
    registered = db.attendance.filter(
      (r) => r.date === date && r.status === "Submitted",
    ).length,
    pending = weekday() ? db.classes.length - registered : 0;

  // Phase 2 & Phase 3 derived metrics
  const syllabusOverall = computeOverallSyllabusStats(db, date);
  const exams = examinationService.listAssigned(db);
  const pendingMarksExams = exams.filter(
    (e) =>
      !e.submission ||
      ["Draft", "Correction Requested"].includes(e.submission.status),
  );
  const upcomingEvents = getCalendarEvents(db)
    .filter((e) => e.date >= date)
    .slice(0, 4);
  const importantNotices = (db.notices || [])
    .filter(
      (n) => !n.read || n.priority === "Urgent" || n.acknowledgementRequired,
    )
    .slice(0, 3);

  const myTodayAttendance = (db.staffAttendance || []).find(
    (r) => r.date === date,
  );
  const tasks = db.tasks || [];
  const pendingTasks = tasks.filter((t) =>
    ["Pending", "In Progress", "Rejected"].includes(t.status),
  );
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, date));
  const pendingLeave = (db.leaveApplications || []).filter((a) =>
    ["Submitted", "Under Review"].includes(a.status),
  );
  const unreadConversations = (db.conversations || []).filter(
    (c) => !c.archived && c.unreadCount > 0,
  );
  const upcomingPtms = (db.parentTeacherMeetings || []).filter(
    (m) => m.status === "Scheduled" && m.meetingDate >= date,
  );

  const due = [...db.homework]
    .filter((h) => ["Active", "Published"].includes(homeworkStatus(db, h)))
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  const weeks = Array.from({ length: 7 }, (_, i) => {
    const d = dayOffset(i - 6);
    return {
      day: displayDate(d, { weekday: "short" }),
      rate: attendanceRate(
        db.attendance
          .filter((r) => r.date === d && r.status === "Submitted")
          .flatMap((r) => Object.values(r.marks)),
      ),
    };
  });

  const stats = [
    [
      School,
      "Assigned classes",
      db.classes.length,
      "/teacher/classes",
      "blue",
    ],
    [
      Users,
      "Total students",
      db.students.length,
      "/teacher/classes?view=students",
      "teal",
    ],
    [
      CalendarClock,
      "Today’s periods",
      periods.length,
      "/teacher/timetable?view=daily",
      "violet",
    ],
    [
      ClipboardList,
      "Pending registers",
      pending,
      "/teacher/attendance",
      "amber",
    ],
    [
      NotebookPen,
      "Active assignments",
      active.length,
      "/teacher/homework?status=Active",
      "blue",
    ],
    [
      Files,
      "Pending submissions",
      db.homework
        .filter((h) => hasPendingSubmissions(db, h))
        .reduce(
          (n, h) => n + roster(db, h.classId).length - submitted(db, h.id),
          0,
        ),
      "/teacher/homework?status=pending",
      "rose",
    ],
  ];

  const responsibilityStats = [
    [
      UserCheck,
      "My attendance",
      myTodayAttendance?.status || "Not Checked In",
      "/teacher/my-attendance",
      myTodayAttendance?.checkInTime ? "green" : "amber",
    ],
    [
      CheckSquare,
      "Pending tasks",
      pendingTasks.length,
      "/teacher/tasks",
      overdueTasks.length ? "rose" : "blue",
    ],
    [
      CalendarOff,
      "Pending leave",
      pendingLeave.length,
      "/teacher/leave",
      "violet",
    ],
    [
      MessageSquare,
      "Unread messages",
      unreadConversations.length,
      "/teacher/communication",
      "teal",
    ],
  ];

  const quick = [
    [
      UserCheck,
      myTodayAttendance?.checkInTime && !myTodayAttendance?.checkOutTime
        ? "Check out (Demo)"
        : "Check in / My attendance",
      myTodayAttendance?.checkInTime
        ? `Checked in at ${myTodayAttendance.checkInTime}`
        : "Record today’s demo check-in",
      "/teacher/my-attendance",
      "green",
    ],
    [
      ClipboardCheck,
      "Mark student attendance",
      "Open class register",
      "/teacher/attendance",
      "blue",
    ],
    [
      CheckSquare,
      "View my tasks",
      `${pendingTasks.length} pending · ${overdueTasks.length} overdue`,
      "/teacher/tasks",
      "amber",
    ],
    [
      CalendarOff,
      "Apply for leave",
      "Check balance & timetable impact",
      "/teacher/leave/apply",
      "violet",
    ],
    [
      MessageSquare,
      "View parent messages",
      `${unreadConversations.length} unread · ${upcomingPtms.length} upcoming PTMs`,
      "/teacher/communication",
      "teal",
    ],
    [
      Plus,
      "Create homework",
      "Prepare an assignment",
      "/teacher/homework/create",
      "blue",
    ],
    [
      Target,
      "Update syllabus",
      `${syllabusOverall.overallProgress}% completed`,
      "/teacher/syllabus",
      "green",
    ],
    [
      FileSpreadsheet,
      "Enter examination marks",
      `${pendingMarksExams.length} pending marks`,
      "/teacher/examinations",
      "rose",
    ],
  ];

  return (
    <>
      <div className="dashboard-heading">
        <div>
          <div className="eyebrow">TEACHER WORKSPACE</div>
          <h1>Dashboard overview</h1>
        </div>
        <span className="date-label">
          <CalendarDays size={16} />
          {displayDate(date, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </div>
      <section className="welcome">
        <div className="welcome-copy">
          <span className="hero-label">
            <i /> ACADEMIC SESSION {db.academicSessions[0].name}
          </span>
          <h2>
            Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"},{" "}
            {teacher.name.split(" ")[0]}.
          </h2>
          <p>Here’s your teaching day at a glance.</p>
          <span className="designation">
            <BookOpen size={14} />
            {teacher.designation}
          </span>
        </div>
        <img src={ASSETS.campus} alt="" />
      </section>

      <div className="stats-grid">
        {stats.map(([Icon, label, value, to, tone]) => (
          <StatCard key={label} icon={Icon} {...{ label, value, to, tone }} />
        ))}
      </div>

      <div className="stats-grid phase2-stats-4">
        {responsibilityStats.map(([Icon, label, value, to, tone]) => (
          <StatCard key={label} icon={Icon} {...{ label, value, to, tone }} />
        ))}
      </div>

      <div className="dashboard-grid">
        {/* 1. Today's timetable */}
        <Panel
          title="Today’s timetable"
          icon={CalendarDays}
          action={
            <Link className="text-btn" to="/teacher/timetable">
              Full timetable
            </Link>
          }
        >
          {periods.length ? (
            <div className="schedule-list">
              {periods.map((p) => {
                const c = classInfo(db, p.classId);
                return (
                  <Link
                    to={"/teacher/classes/" + c.id}
                    className={
                      "schedule-entry " +
                      (next?.id === p.id && next.date === date ? "next" : "")
                    }
                    key={p.id}
                  >
                    <time>
                      {p.start}
                      <small>{p.end}</small>
                    </time>
                    <i className={"line " + c.subject.tone} />
                    <span>
                      <strong>{c.subject.name}</strong>
                      <small>
                        {c.label} <span className="dotsep">·</span> {c.room}
                      </small>
                    </span>
                    {next?.id === p.id && next.date === date ? (
                      <StatusBadge tone="blue">
                        {next.current ? "In progress" : "Up next"}
                      </StatusBadge>
                    ) : (
                      <span className="period-label">Period {p.period}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No lessons today"
              detail="Your next teaching day is listed in the timetable."
            />
          )}
        </Panel>

        {/* Quick Actions */}
        <Panel title="Quick actions" icon={Layers3}>
          <div className="quick-list">
            {quick.map(([Icon, title, desc, to, tone]) => (
              <Link to={to} key={title}>
                <span className={"glyph " + tone}>
                  <Icon size={18} />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </span>
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
        </Panel>

        {/* 2. Student attendance */}
        <Panel
          title="Student attendance submission"
          icon={ClipboardCheck}
          action={
            <Link className="text-btn" to="/teacher/attendance">
              Open registers
            </Link>
          }
        >
          <div className="padded">
            <p>
              {registered} of {db.classes.length} class registers submitted
              today
            </p>
            <ProgressBar
              value={Math.round((registered * 100) / db.classes.length)}
            />
          </div>
        </Panel>

        {/* 3. Personal attendance */}
        <Panel
          title="My attendance today (Demo)"
          icon={UserCheck}
          action={
            <Link className="text-btn" to="/teacher/my-attendance">
              Full log
            </Link>
          }
        >
          <div className="padded actions between">
            <div>
              <strong>{myTodayAttendance?.status || "Not Checked In"}</strong>
              <small className="muted" style={{ display: "block" }}>
                {myTodayAttendance?.checkInTime
                  ? `In: ${myTodayAttendance.checkInTime}${myTodayAttendance.checkOutTime ? ` · Out: ${myTodayAttendance.checkOutTime} (${formatDurationMinutes(myTodayAttendance.workingMinutes)})` : ""}`
                  : "Scheduled 08:00 – 14:30"}
              </small>
            </div>
            <div className="actions">
              {!myTodayAttendance?.checkInTime && (
                <Button
                  kind="primary"
                  icon={LogIn}
                  disabled={busyPunch}
                  onClick={async () => {
                    setBusyPunch(true);
                    await run(
                      staffAttendanceService.checkIn(""),
                      "Demo check-in recorded",
                    );
                    setBusyPunch(false);
                  }}
                >
                  Check in
                </Button>
              )}
              {myTodayAttendance?.checkInTime &&
                !myTodayAttendance?.checkOutTime && (
                  <Button
                    icon={LogOut}
                    disabled={busyPunch}
                    onClick={async () => {
                      setBusyPunch(true);
                      await run(
                        staffAttendanceService.checkOut(""),
                        "Demo check-out recorded",
                      );
                      setBusyPunch(false);
                    }}
                  >
                    Check out
                  </Button>
                )}
            </div>
          </div>
        </Panel>

        {/* 4 & 5. Pending tasks & immediate deadlines */}
        <Panel
          title="Assigned tasks & responsibilities"
          icon={CheckSquare}
          action={
            <Link className="text-btn" to="/teacher/tasks">
              All tasks
            </Link>
          }
        >
          {pendingTasks.length ? (
            pendingTasks.slice(0, 3).map((task) => {
              const overdue = isTaskOverdue(task, date);
              return (
                <Link
                  key={task.id}
                  to={`/teacher/tasks/${task.id}`}
                  className="mini-row"
                >
                  <span>
                    <strong>{task.title}</strong>
                    <small>
                      Due {displayDate(task.deadline)} · {task.priority}
                    </small>
                  </span>
                  <div className="actions">
                    {overdue && (
                      <StatusBadge>
                        <AlertTriangle size={11} /> Overdue
                      </StatusBadge>
                    )}
                    <StatusBadge>{task.status}</StatusBadge>
                  </div>
                </Link>
              );
            })
          ) : (
            <EmptyState
              title="No pending tasks"
              detail="All assigned responsibilities are up to date."
            />
          )}
        </Panel>

        <Panel
          title="Upcoming homework & exam deadlines"
          icon={CalendarRange}
          action={
            <Link className="text-btn" to="/teacher/examinations">
              Exams
            </Link>
          }
        >
          {due.map((h) => (
            <Link
              className="mini-row"
              key={h.id}
              to={"/teacher/homework/" + h.id}
            >
              <span className="date-tile">
                {displayDate(h.due, { month: "short" })}
                <b>{Number(h.due.slice(-2))}</b>
              </span>
              <span>
                <strong>{h.title}</strong>
                <small>{classInfo(db, h.classId).label} · Homework</small>
              </span>
            </Link>
          ))}
          {pendingMarksExams.slice(0, 2).map(({ exam, classInfo: cls, submission }) => (
            <Link
              key={exam.id}
              to={`/teacher/examinations/${exam.id}/marks`}
              className="mini-row"
            >
              <span className="date-tile">
                {displayDate(exam.marksEntryDeadline, { month: "short" })}
                <b>{Number(exam.marksEntryDeadline.slice(-2))}</b>
              </span>
              <span>
                <strong>{exam.name}</strong>
                <small>{cls.label} · Marks deadline</small>
              </span>
              <StatusBadge>{submission?.status || "Draft"}</StatusBadge>
            </Link>
          ))}
          {!due.length && !pendingMarksExams.length && (
            <EmptyState
              title="No immediate deadlines"
              detail="Upcoming homework and marks deadlines will appear here."
            />
          )}
        </Panel>

        {/* 6. Important notices & parent messages */}
        <Panel
          title="Important notices"
          icon={Megaphone}
          action={
            <Link className="text-btn" to="/teacher/notices">
              All notices
            </Link>
          }
        >
          {importantNotices.length ? (
            importantNotices.map((n) => (
              <Link
                key={n.id}
                to={`/teacher/notices/${n.id}`}
                className="mini-row"
              >
                <span>
                  <strong>{n.title}</strong>
                  <small>
                    {n.category} · {displayDate(n.publishedDate)}
                  </small>
                </span>
                <StatusBadge>{n.priority}</StatusBadge>
              </Link>
            ))
          ) : (
            <EmptyState
              title="No pending notices"
              detail="You are up to date with school notices."
            />
          )}
        </Panel>

        <Panel
          title="Parent messages & upcoming PTMs"
          icon={MessageSquare}
          action={
            <Link className="text-btn" to="/teacher/communication">
              Inbox
            </Link>
          }
        >
          {unreadConversations.slice(0, 2).map((conv) => (
            <Link
              key={conv.id}
              to={`/teacher/communication/${conv.id}`}
              className="mini-row"
            >
              <span>
                <strong>{conv.guardianName}</strong>
                <small>{conv.lastMessage}</small>
              </span>
              <StatusBadge tone="blue">{conv.unreadCount} unread</StatusBadge>
            </Link>
          ))}
          {upcomingPtms.slice(0, 2).map((ptm) => (
            <Link
              key={ptm.id}
              to="/teacher/communication/meetings"
              className="mini-row"
            >
              <span>
                <strong>PTM: {ptm.guardianName}</strong>
                <small>
                  {displayDate(ptm.meetingDate)} · {ptm.startTime}
                </small>
              </span>
              <StatusBadge>Scheduled</StatusBadge>
            </Link>
          ))}
          {!unreadConversations.length && !upcomingPtms.length && (
            <EmptyState
              title="No unread messages or PTMs"
              detail="Parent conversations and meetings appear here."
            />
          )}
        </Panel>
      </div>

      <div className="dashboard-secondary-toggle">
        <button
          type="button"
          className="text-btn"
          aria-expanded={showSecondary}
          onClick={() => setShowSecondary((v) => !v)}
        >
          <ChevronDown
            size={16}
            style={{
              transform: showSecondary ? "rotate(180deg)" : "none",
              transition: "transform 0.15s",
            }}
          />
          {showSecondary
            ? "Hide syllabus, analytics & activity"
            : "Show syllabus, analytics & activity"}
        </button>
      </div>

      {showSecondary && (
        <div className="dashboard-grid">
          <Panel
            title="Syllabus completion overview"
            icon={Target}
            action={
              <Link className="text-btn" to="/teacher/syllabus">
                View syllabus
              </Link>
            }
          >
            <div className="padded">
              <p>
                {syllabusOverall.completedTopics} of{" "}
                {syllabusOverall.totalTopics} topics completed ·{" "}
                {syllabusOverall.delayedTopics} delayed
              </p>
              <ProgressBar value={syllabusOverall.overallProgress} />
            </div>
            {syllabusOverall.items.slice(0, 3).map(({ syllabus, stats: s }) => {
              const c = classInfo(db, syllabus.classId);
              return (
                <Link
                  key={syllabus.id}
                  to={`/teacher/syllabus/${syllabus.id}`}
                  className="mini-row"
                >
                  <span>
                    <strong>
                      {c.label} · {c.subject.name}
                    </strong>
                    <small>
                      {s.completedChapters}/{s.totalChapters} chapters ·{" "}
                      {s.progress}%
                    </small>
                  </span>
                  <StatusBadge>
                    {s.isDelayed ? "Delayed" : "On Track"}
                  </StatusBadge>
                </Link>
              );
            })}
          </Panel>

          <Panel title="Weekly student attendance" icon={Activity}>
            <div className="chart-note">
              Share of marked students present or late
            </div>
            <div className="chart">
              <ResponsiveContainer width="100%" height={168} minWidth={0}>
                <AreaChart
                  data={weeks}
                  margin={{ top: 10, right: 10, bottom: 0, left: -10 }}
                >
                  <defs>
                    <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#4d85ec" stopOpacity=".28" />
                      <stop
                        offset="1"
                        stopColor="#4d85ec"
                        stopOpacity=".02"
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "var(--muted)" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(n) => n + "%"}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: "var(--muted)" }}
                  />
                  <Tooltip
                    formatter={(v) => [v + "%", "Attendance"]}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    stroke="#3778e5"
                    fill="url(#chartFill)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel
            title="Upcoming academic events"
            icon={CalendarDays}
            action={
              <Link className="text-btn" to="/teacher/calendar">
                Calendar
              </Link>
            }
          >
            {upcomingEvents.slice(0, 3).map((evt) => (
              <Link
                key={evt.id}
                to={evt.link || "/teacher/calendar"}
                className="mini-row"
              >
                <span className="date-tile">
                  {displayDate(evt.date, { month: "short" })}
                  <b>{Number(evt.date.slice(-2))}</b>
                </span>
                <span>
                  <strong>{evt.title}</strong>
                  <small>{evt.category}</small>
                </span>
              </Link>
            ))}
          </Panel>

          <Panel
            title="Recent notifications"
            icon={Bell}
            action={
              <button className="text-btn" onClick={() => open("notices")}>
                View all
              </button>
            }
          >
            {visibleNotifications(db)
              .slice(0, 3)
              .map((n) => (
                <button
                  className="mini-row"
                  onClick={() => open("notices")}
                  key={n.id}
                >
                  <span>
                    <strong>{n.title}</strong>
                    <small>
                      {n.type} · {displayDate(n.date)}
                    </small>
                  </span>
                </button>
              ))}
          </Panel>

          <Panel title="Recent activity" icon={Activity}>
            {db.activity.slice(0, 4).map((a) => (
              <div className="mini-row" key={a.id}>
                <span>
                  <strong>{a.text}</strong>
                  <small>{displayDate(a.date)}</small>
                </span>
              </div>
            ))}
          </Panel>
        </div>
      )}
    </>
  );
}
