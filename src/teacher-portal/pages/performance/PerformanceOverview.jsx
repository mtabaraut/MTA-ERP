import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart,
  Bar,
  CartesianGrid,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  HeartHandshake,
  NotebookPen,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  BottomSheet,
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  FilterDropdown,
  Panel,
  PageHeader,
  SearchBar,
  StatCard,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo, pct } from "../../utils/records.js";
import { performanceService } from "../../services/performanceService.js";

export default function PerformanceOverview() {
  const { db } = useTeacherPortal();
  const [sessionId, setSessionId] = useState(db.sessionId);
  const [classId, setClassId] = useState("");
  const [section, setSection] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examId, setExamId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [q, setQ] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [supportOnly, setSupportOnly] = useState(false);
  const [mobileFilters, setMobileFilters] = useState(false);

  const overview = performanceService.computeOverview(db, {
    sessionId,
    classId,
    section,
    subjectId,
    examId,
    fromDate,
    toDate,
  });
  const { summary, charts, directory } = overview;

  const filteredDirectory = directory
    .filter((row) => {
      if (supportOnly && !row.needsSupport) return false;
      return [
        row.student.name,
        row.student.roll,
        row.student.admission,
        row.classInfo.label,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase());
    })
    .sort((a, b) => {
      if (sortBy === "exam-desc")
        return (b.avgExamPct ?? -1) - (a.avgExamPct ?? -1);
      if (sortBy === "exam-asc")
        return (a.avgExamPct ?? 999) - (b.avgExamPct ?? 999);
      if (sortBy === "att-desc")
        return (b.attendancePct ?? -1) - (a.attendancePct ?? -1);
      if (sortBy === "hw-desc")
        return (b.homework.rate ?? -1) - (a.homework.rate ?? -1);
      return a.student.name.localeCompare(b.student.name);
    });

  const filterControls = (
    <>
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
      <FilterDropdown
        label="Filter examination"
        value={examId}
        onChange={setExamId}
        options={[
          ["", "All examinations"],
          ...(db.examinations || []).map((e) => [e.id, e.name]),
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
    </>
  );

  const statCards = [
    [Users, "Assigned students", summary.totalStudents, "blue"],
    [
      Award,
      "Average exam %",
      pct(summary.avgExamPercentage),
      "violet",
    ],
    [
      ClipboardCheck,
      "Average attendance",
      pct(summary.avgAttendance),
      "teal",
    ],
    [
      NotebookPen,
      "Homework completion",
      pct(summary.homeworkCompletionRate),
      "green",
    ],
    [
      HeartHandshake,
      "Additional support",
      summary.supportCount,
      "amber",
    ],
    [
      Activity,
      "Assessment completion",
      summary.assessmentCompletionRate + "%",
      "blue",
    ],
  ];

  return (
    <>
      <PageHeader
        title="Student performance analytics"
        subtitle="Cross-module view of attendance, homework completion and examination records."
      >
        <Button
          aria-pressed={supportOnly}
          icon={HeartHandshake}
          onClick={() => setSupportOnly((v) => !v)}
        >
          {supportOnly ? "Showing support focus" : "Support focus"}
        </Button>
      </PageHeader>

      <div className="stats-grid">
        {statCards.map(([Icon, label, value, tone]) => (
          <StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />
        ))}
      </div>

      <div className="filters">
        <SearchBar
          placeholder="Search student, roll or admission no."
          value={q}
          onChange={setQ}
        />
        <div className="desktop-filters">{filterControls}</div>
        <div className="mobile-filter-trigger">
          <Button
            icon={SlidersHorizontal}
            onClick={() => setMobileFilters(true)}
          >
            Filters
          </Button>
        </div>
      </div>

      <div className="dashboard-grid">
        <Panel title="Examination performance trend" icon={TrendingUp}>
          <div className="chart-note">
            Class average percentage across completed and ongoing assessments
          </div>
          {charts.examTrend.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={200} minWidth={0}>
                <LineChart
                  data={charts.examTrend}
                  margin={{ top: 10, right: 12, bottom: 5, left: -12 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => v + "%"}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <Tooltip
                    formatter={(v) => [v + "%", "Average"]}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="average"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No examination marks yet"
              detail="Entered examination scores will plot here."
            />
          )}
        </Panel>

        <Panel title="Class-wise average & attendance" icon={BarChart3}>
          <div className="chart-note">
            Average examination score compared with class attendance rate
          </div>
          {charts.classAverages.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={200} minWidth={0}>
                <BarChart
                  data={charts.classAverages}
                  margin={{ top: 10, right: 12, bottom: 5, left: -12 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => v + "%"}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <Tooltip
                    formatter={(v, k) => [v + "%", k]}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="average"
                    name="Exam avg"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="attendance"
                    name="Attendance"
                    fill="#14b8a6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState />
          )}
        </Panel>

        <Panel title="Marks distribution" icon={Award}>
          <div className="chart-note">
            Number of students across percentage ranges (excludes absent/missing)
          </div>
          {charts.marksDistribution.some((b) => b.students > 0) ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={190} minWidth={0}>
                <BarChart
                  data={charts.marksDistribution}
                  margin={{ top: 10, right: 12, bottom: 5, left: -16 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="band"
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
                    dataKey="students"
                    name="Students"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No distribution data"
              detail="Scores will appear once examinations are marked."
            />
          )}
        </Panel>

        <Panel title="Subject & component performance" icon={BookOpen}>
          <div className="chart-note">
            Average percentage by assessment component and homework trend
          </div>
          {charts.componentComparison.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={190} minWidth={0}>
                <BarChart
                  data={charts.componentComparison}
                  margin={{ top: 10, right: 12, bottom: 5, left: -12 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border)"
                    strokeDasharray="3 4"
                  />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => v + "%"}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                  />
                  <Tooltip
                    formatter={(v) => [v + "%", "Average"]}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                    }}
                  />
                  <Bar
                    dataKey="average"
                    name="Avg %"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No component scores"
              detail="Component comparisons appear once marks are entered."
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Student performance directory"
        icon={Users}
        action={
          <FilterDropdown
            label="Sort students"
            value={sortBy}
            onChange={setSortBy}
            options={[
              ["name", "Sort: Name (A–Z)"],
              ["exam-desc", "Exam avg (High–Low)"],
              ["exam-asc", "Exam avg (Low–High)"],
              ["att-desc", "Attendance (High–Low)"],
              ["hw-desc", "Homework (High–Low)"],
            ]}
          />
        }
      >
        {filteredDirectory.length ? (
          <DataTable
            headings={[
              "Student",
              "Class",
              "Roll no.",
              "Average marks",
              "Attendance",
              "Homework",
              "Progress",
              "Details",
            ]}
          >
            {filteredDirectory.map((row, idx) => (
              <tr key={row.student.id}>
                <td>
                  <div className="student-name">
                    <StudentAvatar name={row.student.name} index={idx} />
                    <b>{row.student.name}</b>
                  </div>
                </td>
                <td data-label="Class">{row.classInfo.label}</td>
                <td data-label="Roll no.">{row.student.roll}</td>
                <td data-label="Average marks">{pct(row.avgExamPct)}</td>
                <td
                  data-label="Attendance"
                  className={
                    row.attendancePct != null && row.attendancePct < 75
                      ? "low"
                      : ""
                  }
                >
                  {pct(row.attendancePct)}
                </td>
                <td data-label="Homework">{pct(row.homework.rate)}</td>
                <td data-label="Progress">
                  <StatusBadge
                    tone={
                      row.needsSupport
                        ? "amber"
                        : row.progressLabel === "Strong progress"
                          ? "green"
                          : "blue"
                    }
                  >
                    {row.progressLabel}
                  </StatusBadge>
                </td>
                <td>
                  <Link
                    className="text-btn"
                    to={`/teacher/performance/student/${row.student.id}`}
                  >
                    View details
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title="No matching students"
            detail="Adjust your search or filters."
          />
        )}
      </Panel>

      {mobileFilters && (
        <BottomSheet
          title="Filter performance"
          onClose={() => setMobileFilters(false)}
        >
          <div className="mobile-filter-stack">
            {filterControls}
            <div className="actions end">
              <Button
                onClick={() => {
                  setClassId("");
                  setSection("");
                  setSubjectId("");
                  setExamId("");
                  setFromDate("");
                  setToDate("");
                  setMobileFilters(false);
                }}
              >
                Reset
              </Button>
              <Button kind="primary" onClick={() => setMobileFilters(false)}>
                Apply
              </Button>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
