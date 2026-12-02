import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  LockKeyhole,
  Printer,
  School,
  Target,
} from "lucide-react";
import {
  Brand,
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  StatCard,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import {
  downloadPdfDocument,
  exportToCsv,
} from "../../../shared/utils/exportUtils.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo, homeworkStatus, pct } from "../../utils/records.js";
import { formatDurationMinutes } from "../../services/staffAttendanceService.js";
import { reportService } from "../../services/reportService.js";

const REPORT_TABS = [
  ["overview", "Overview & charts"],
  ["academic", "Academic reports"],
  ["administrative", "Administrative reports"],
  ["professional", "Professional records"],
];

export default function ReportsOverview() {
  const { db, notify } = useTeacherPortal();
  const { reportType } = useParams();
  const navigate = useNavigate();
  const activeTab = REPORT_TABS.some(([k]) => k === reportType)
    ? reportType
    : "overview";

  const [sessionId, setSessionId] = useState(db.sessionId);
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const teacher = db.teachers[0];
  const sessionName =
    db.academicSessions.find((s) => s.id === sessionId)?.name ||
    db.academicSessions[0].name;

  const report = useMemo(
    () =>
      reportService.buildReports(db, {
        sessionId,
        classId,
        section,
        subjectId,
        fromDate,
        toDate,
      }),
    [db, sessionId, classId, section, subjectId, fromDate, toDate],
  );

  function handleCsvExport() {
    if (activeTab === "administrative") {
      exportToCsv(
        `Teacher_Admin_Report_${sessionName}.csv`,
        ["Task ID", "Task Title", "Department", "Priority", "Deadline", "Status"],
        report.administrative.taskRows.map((t) => [
          t.id,
          t.title,
          t.department,
          t.priority,
          t.deadline,
          t.status,
        ]),
      );
    } else if (activeTab === "professional") {
      exportToCsv(
        `Teacher_Professional_Records_${sessionName}.csv`,
        ["Date", "Reviewer", "Role", "Focus Area", "Remarks"],
        report.professional.reviews.map((r) => [
          r.reviewDate,
          r.reviewedBy,
          r.reviewerRole,
          r.focusArea,
          r.remarks,
        ]),
      );
    } else {
      exportToCsv(
        `Teacher_Academic_Report_${sessionName}.csv`,
        [
          "Class",
          "Subject",
          "Registers Submitted",
          "Attendance %",
          "Syllabus Progress %",
          "Delayed Topics",
        ],
        report.academic.classAttendanceRows.map((row, idx) => {
          const syl = report.academic.syllabusRows[idx];
          return [
            row.classLabel,
            row.subject,
            row.registersSubmitted,
            row.attendancePct ?? "N/A",
            syl?.progress ?? "N/A",
            syl?.delayedTopics ?? 0,
          ];
        }),
      );
    }
    notify("CSV report exported");
  }

  function handlePdfExport() {
    const ov = report.overview;
    downloadPdfDocument(`Teacher_Report_${activeTab}_${sessionName}.pdf`, {
      watermark: "DEMONSTRATION REPORT — SYNTHETIC WORKSPACE DATA",
      title: `Mother Teresa Academy · Teacher ${activeTab.toUpperCase()} Report`,
      subtitle: `Teacher: ${teacher.name} (${teacher.employeeId}) | Session ${sessionName} | Generated ${today()}`,
      lines: [
        `Assigned Classes: ${ov.assignedClasses}   Weekly Periods: ${ov.weeklyPeriods}`,
        `Student Attendance Registers: ${ov.attendanceRegisters}   Syllabus Progress: ${ov.syllabusProgress}%`,
        `Homework Assigned: ${ov.homeworkAssigned}   Exam Marks Submitted: ${ov.submittedExams}/${ov.totalExams}`,
        `Tasks Completed: ${ov.completedTasks}/${ov.totalTasks}`,
        "",
        "CLASS & SYLLABUS SUMMARY",
        ...report.academic.syllabusRows.map(
          (s) =>
            `  - ${s.classLabel} (${s.subject}): ${s.completedChapters}/${s.totalChapters} ch, ${s.progress}% (${s.delayedTopics} delayed)`,
        ),
        "",
        "TASK & RESPONSIBILITY SUMMARY",
        ...report.administrative.taskRows.map(
          (t) => `  - [${t.status}] ${t.title} (Due ${t.deadline})`,
        ),
      ],
    });
    notify("PDF demonstration report downloaded");
  }

  const ov = report.overview;
  const overviewCards = [
    [School, "Assigned classes", ov.assignedClasses, "blue"],
    [CalendarDays, "Weekly periods", ov.weeklyPeriods, "violet"],
    [ClipboardCheck, "Attendance registers", ov.attendanceRegisters, "teal"],
    [Target, "Syllabus completion", ov.syllabusProgress + "%", "green"],
    [BookOpen, "Homework assigned", ov.homeworkAssigned, "amber"],
    [
      FileSpreadsheet,
      "Exams submitted",
      `${ov.submittedExams} / ${ov.totalExams}`,
      "violet",
    ],
    [
      Award,
      "Tasks completed",
      `${ov.completedTasks} / ${ov.totalTasks}`,
      "teal",
    ],
  ];

  return (
    <>
      <PageHeader
        title="Teacher reports & activity"
        subtitle="Academic, administrative and professional summary derived from your workspace records."
      >
        <Button icon={Printer} onClick={() => window.print()}>
          Print
        </Button>
        <Button icon={Download} onClick={handleCsvExport}>
          Export CSV
        </Button>
        <Button kind="primary" icon={Download} onClick={handlePdfExport}>
          Download PDF
        </Button>
      </PageHeader>

      <div className="callout actions between">
        <span>
          <LockKeyhole size={16} /> <strong>Demonstration Report:</strong>{" "}
          Metrics are computed from current local records for reflection and
          reporting—not punitive teacher ranking.
        </span>
        <StatusBadge tone="neutral">Session {sessionName}</StatusBadge>
      </div>

      <div className="print-report-banner">
        <Brand />
        <div>
          <strong>
            {teacher.name} ({teacher.employeeId})
          </strong>
          <small>
            Session {sessionName} · Generated {displayDate(today())} ·
            Demonstration Report
          </small>
        </div>
      </div>

      <Tabs
        items={REPORT_TABS}
        value={activeTab}
        onChange={(t) =>
          navigate(
            t === "overview" ? "/teacher/reports" : `/teacher/reports/${t}`,
          )
        }
      />

      <div className="filters">
        <FilterDropdown
          label="Academic session"
          value={sessionId}
          onChange={setSessionId}
          options={db.academicSessions.map((s) => [s.id, "Session " + s.name])}
        />
        <FilterDropdown
          label="Filter class"
          value={classId}
          onChange={setClassId}
          options={[
            ["", "All classes"],
            ...db.classes.map((c) => [c.id, classInfo(db, c.id).label]),
          ]}
        />
        <FilterDropdown
          label="Filter section"
          value={section}
          onChange={setSection}
          options={["", "A", "B"].map((v) => [
            v,
            v ? "Section " + v : "All sections",
          ])}
        />
        <FilterDropdown
          label="Filter subject"
          value={subjectId}
          onChange={setSubjectId}
          options={[
            ["", "All subjects"],
            ...db.subjects.map((s) => [s.id, s.name]),
          ]}
        />
        <DatePicker
          label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
        <DatePicker
          label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
        />
      </div>

      {activeTab === "overview" && (
        <>
          <div className="stats-grid phase2-stats-4">
            {overviewCards.map(([Icon, label, value, tone]) => (
              <StatCard
                key={label}
                icon={Icon}
                label={label}
                value={value}
                tone={tone}
              />
            ))}
          </div>

          <div className="dashboard-grid">
            <Panel title="Weekly teaching workload" icon={CalendarDays}>
              <div className="chart-note">
                Scheduled periods per school day from your timetable
              </div>
              <div className="chart">
                <ResponsiveContainer width="100%" height={200} minWidth={0}>
                  <BarChart
                    data={report.charts.workloadChart}
                    margin={{ top: 10, right: 12, bottom: 5, left: -16 }}
                  >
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
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 12, fill: "var(--muted)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    />
                    <Bar
                      dataKey="periods"
                      name="Periods"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Homework activity" icon={BookOpen}>
              <div className="chart-note">
                Distribution of assignments across current statuses
              </div>
              <div className="chart">
                <ResponsiveContainer width="100%" height={200} minWidth={0}>
                  <BarChart
                    data={report.charts.homeworkDistChart}
                    margin={{ top: 10, right: 12, bottom: 5, left: -16 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="status"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Assignments"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Assigned task status breakdown" icon={Award}>
              <div className="chart">
                <ResponsiveContainer width="100%" height={190} minWidth={0}>
                  <BarChart
                    data={report.charts.taskTrendChart}
                    margin={{ top: 10, right: 12, bottom: 5, left: -16 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="status"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10, fill: "var(--muted)" }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Tasks"
                      fill="#6366f1"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Recent personal working hours" icon={ClipboardCheck}>
              <div className="chart">
                <ResponsiveContainer width="100%" height={190} minWidth={0}>
                  <BarChart
                    data={report.charts.personalAttendanceTrend}
                    margin={{ top: 10, right: 12, bottom: 5, left: -16 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                    />
                    <Tooltip
                      formatter={(v) => [v + " hrs", "Duration"]}
                      contentStyle={{
                        background: "var(--card)",
                        borderColor: "var(--border)",
                      }}
                    />
                    <Bar
                      dataKey="hours"
                      name="Hours"
                      fill="#14b8a6"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>
        </>
      )}

      {activeTab === "academic" && (
        <div className="dashboard-grid">
          <Panel title="Class attendance & syllabus progress" icon={Target}>
            <DataTable
              headings={[
                "Class",
                "Subject",
                "Registers",
                "Attendance",
                "Syllabus %",
              ]}
            >
              {report.academic.classAttendanceRows.map((r, i) => (
                <tr key={r.classLabel}>
                  <td>
                    <b>{r.classLabel}</b>
                  </td>
                  <td data-label="Subject">{r.subject}</td>
                  <td data-label="Registers">{r.registersSubmitted}</td>
                  <td data-label="Attendance">{pct(r.attendancePct)}</td>
                  <td data-label="Syllabus %">
                    {pct(report.academic.syllabusRows[i]?.progress)}
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>

          <Panel
            title="Examination marks submissions"
            icon={FileSpreadsheet}
          >
            <DataTable headings={["Examination", "Class", "Deadline", "Status"]}>
              {report.academic.examRows.map(({ exam, classInfo: cls, submission }) => (
                <tr key={exam.id}>
                  <td>
                    <b>{exam.name}</b>
                  </td>
                  <td data-label="Class">{cls?.label}</td>
                  <td data-label="Deadline">
                    {displayDate(exam.marksEntryDeadline)}
                  </td>
                  <td data-label="Status">
                    <StatusBadge>{submission?.status || "Draft"}</StatusBadge>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>

          <Panel title="Homework summary" icon={BookOpen}>
            <DataTable headings={["Title", "Class", "Due date", "Status"]}>
              {report.academic.homeworkRows.map((h) => (
                <tr key={h.id}>
                  <td>
                    <b>{h.title}</b>
                  </td>
                  <td data-label="Class">{classInfo(db, h.classId)?.label}</td>
                  <td data-label="Due date">{displayDate(h.due)}</td>
                  <td data-label="Status">
                    <StatusBadge>{homeworkStatus(db, h)}</StatusBadge>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>
        </div>
      )}

      {activeTab === "administrative" && (
        <div className="dashboard-grid">
          <Panel title="Assigned tasks & responsibilities" icon={Award}>
            <DataTable headings={["Task", "Department", "Deadline", "Status"]}>
              {report.administrative.taskRows.map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.title}</b>
                  </td>
                  <td data-label="Department">{t.department}</td>
                  <td data-label="Deadline">{displayDate(t.deadline)}</td>
                  <td data-label="Status">
                    <StatusBadge>{t.status}</StatusBadge>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Panel>

          <Panel title="Personal attendance & leave history" icon={CalendarDays}>
            <div className="padded">
              <div className="info-strip">
                <div>
                  Present:{" "}
                  {report.administrative.staffAttendanceSummary.presentDays}
                </div>
                <div>
                  Late:{" "}
                  {report.administrative.staffAttendanceSummary.lateArrivals}
                </div>
                <div>
                  Total hours:{" "}
                  {formatDurationMinutes(
                    report.administrative.staffAttendanceSummary.totalMinutes,
                  )}
                </div>
              </div>
              <DataTable headings={["Leave dates", "Days", "Reason", "Status"]}>
                {report.administrative.leaveRows.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {displayDate(a.startDate)} – {displayDate(a.endDate)}
                    </td>
                    <td data-label="Days">{a.requestedDays}d</td>
                    <td data-label="Reason">{a.reason || "—"}</td>
                    <td data-label="Status">
                      <StatusBadge>{a.status}</StatusBadge>
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          </Panel>
        </div>
      )}

      {activeTab === "professional" && (
        <div className="dashboard-grid">
          <Panel
            title="Coordinator & management feedback (Read-only)"
            icon={LockKeyhole}
          >
            {report.professional.reviews.length ? (
              report.professional.reviews.map((rev) => (
                <article className="notice padded-notice" key={rev.id}>
                  <div className="actions between">
                    <small>{displayDate(rev.reviewDate)}</small>
                    <StatusBadge tone="neutral">{rev.reviewerRole}</StatusBadge>
                  </div>
                  <h3>{rev.focusArea}</h3>
                  <p>{rev.remarks}</p>
                  <small className="muted">
                    Reviewer: {rev.reviewedBy} · Duties: {rev.assignedDuties}
                  </small>
                </article>
              ))
            ) : (
              <EmptyState
                title="No professional review records"
                detail="Review notes from coordinators and principals appear here."
              />
            )}
          </Panel>

          <Panel title="Parent-teacher meeting records" icon={CalendarDays}>
            {report.professional.meetings.length ? (
              report.professional.meetings.map((m) => (
                <article className="notice padded-notice" key={m.id}>
                  <div className="actions between">
                    <small>{displayDate(m.meetingDate)}</small>
                    <StatusBadge>{m.status}</StatusBadge>
                  </div>
                  <h3>{m.title}</h3>
                  <p>{m.meetingNotes || m.discussionTopics}</p>
                </article>
              ))
            ) : (
              <EmptyState
                title="No PTM records"
                detail="Recorded parent-teacher meetings appear here."
              />
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
