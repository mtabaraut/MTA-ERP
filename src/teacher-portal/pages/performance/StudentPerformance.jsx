import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  ClipboardCheck,
  MessageSquarePlus,
  NotebookPen,
  TrendingUp,
} from "lucide-react";
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  PageHeader,
  Panel,
  StatCard,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { pct } from "../../utils/records.js";
import { performanceService } from "../../services/performanceService.js";

export default function StudentPerformance() {
  const { db, run } = useTeacherPortal();
  const { studentId } = useParams();
  const detail = performanceService.getStudentDetail(db, studentId);

  const [note, setNote] = useState(detail?.remark?.note || "");
  const [supportPlan, setSupportPlan] = useState(
    detail?.remark?.supportPlan || "",
  );
  const [busy, setBusy] = useState(false);

  if (!detail) {
    return (
      <>
        <Link className="text-btn" to="/teacher/performance">
          All student performance
        </Link>
        <EmptyState
          title="Student record unavailable"
          detail="Choose a student from your assigned classes."
        />
      </>
    );
  }

  const {
    student,
    classInfo: cls,
    attendancePct,
    attendanceHistory,
    homeworkHistory,
    homeworkSummary,
    examHistory,
    latestExam,
    previousExam,
    avgExamPct,
    progressLabel,
  } = detail;

  const trendData = examHistory
    .filter((r) => r.evalRes.examStatus === "Present" && r.evalRes.complete)
    .map((r) => ({
      name: r.exam.name.split(" — ")[0],
      percentage: r.evalRes.percentage,
    }));

  const delta =
    latestExam && previousExam
      ? Math.round(
          (latestExam.evalRes.percentage - previousExam.evalRes.percentage) * 10,
        ) / 10
      : null;

  return (
    <>
      <Link className="text-btn" to="/teacher/performance">
        Back to performance analytics
      </Link>

      <PageHeader
        title={student.name}
        subtitle={`${cls.label} · Roll ${String(student.roll).padStart(2, "0")} · ${student.admission}`}
      >
        <StatusBadge
          tone={
            progressLabel === "May benefit from additional support"
              ? "amber"
              : progressLabel === "Strong progress"
                ? "green"
                : "blue"
          }
        >
          {progressLabel}
        </StatusBadge>
      </PageHeader>

      <div className="profile-banner">
        <StudentAvatar name={student.name} index={student.roll} />
        <div>
          <span className="hero-label">ACADEMIC OVERVIEW</span>
          <h2>{student.name}</h2>
          <p>
            {cls.label} · {cls.subject.name}
          </p>
          <small>
            Admission {student.admission} · Status {student.status}
          </small>
        </div>
      </div>

      <div className="stats-grid phase2-stats-4">
        <StatCard
          icon={Award}
          label="Average exam %"
          value={pct(avgExamPct)}
          tone="violet"
        />
        <StatCard
          icon={ClipboardCheck}
          label="Attendance rate"
          value={pct(attendancePct)}
          tone="teal"
        />
        <StatCard
          icon={NotebookPen}
          label="Homework completion"
          value={pct(homeworkSummary.rate)}
          tone="green"
        />
        <StatCard
          icon={TrendingUp}
          label="Latest vs previous"
          value={delta == null ? "—" : `${delta > 0 ? "+" : ""}${delta}%`}
          tone={delta != null && delta < 0 ? "amber" : "blue"}
        />
      </div>

      <div className="dashboard-grid">
        <Panel title="Performance trend" icon={TrendingUp}>
          {trendData.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={200} minWidth={0}>
                <LineChart
                  data={trendData}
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
                    formatter={(v) => [v + "%", "Score"]}
                    contentStyle={{
                      background: "var(--card)",
                      borderColor: "var(--border)",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="percentage"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState
              title="No completed examination marks"
              detail="Performance trends will appear once assessments are recorded."
            />
          )}
        </Panel>

        <Panel title="Teacher remarks & support notes" icon={MessageSquarePlus}>
          <form
            className="padded form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              await run(
                performanceService.saveRemark(student.id, {
                  note,
                  supportPlan,
                }),
                "Support note saved",
              );
              setBusy(false);
            }}
          >
            <Field wide label="Observation / academic remark">
              <textarea
                rows="3"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Record strengths, concept areas to reinforce, or class participation notes."
              />
            </Field>
            <Field wide label="Academic support plan">
              <textarea
                rows="2"
                value={supportPlan}
                onChange={(e) => setSupportPlan(e.target.value)}
                placeholder="Optional follow-up practice or peer support note."
              />
            </Field>
            <div className="actions end span2">
              <Button type="submit" kind="primary" disabled={busy}>
                Save remark
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Examination history" icon={Award}>
          {examHistory.length ? (
            <DataTable
              headings={["Examination", "Date", "Marks", "Percentage", "Grade"]}
            >
              {examHistory.map(({ exam, evalRes }) => (
                <tr key={exam.id}>
                  <td>
                    <Link
                      className="text-btn"
                      to={`/teacher/examinations/${exam.id}`}
                    >
                      {exam.name}
                    </Link>
                  </td>
                  <td data-label="Date">{displayDate(exam.examDate)}</td>
                  <td data-label="Marks">
                    {evalRes.examStatus !== "Present"
                      ? evalRes.examStatus
                      : evalRes.complete
                        ? `${evalRes.total} / ${evalRes.maxMarks}`
                        : "Pending"}
                  </td>
                  <td data-label="Percentage">{pct(evalRes.percentage)}</td>
                  <td data-label="Grade">
                    <StatusBadge tone="blue">{evalRes.grade}</StatusBadge>
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : (
            <EmptyState
              title="No examination records"
              detail="Assigned examinations will appear here."
            />
          )}
        </Panel>

        <Panel title="Recent attendance & homework" icon={ClipboardCheck}>
          <div className="padded">
            <h3>Recent attendance</h3>
            {attendanceHistory.length ? (
              attendanceHistory.slice(0, 6).map((a) => (
                <div className="mini-row" key={a.date}>
                  <span>{displayDate(a.date)}</span>
                  <StatusBadge>{a.status}</StatusBadge>
                </div>
              ))
            ) : (
              <p className="muted">No submitted registers yet.</p>
            )}
            <h3 style={{ marginTop: "16px" }}>Homework submissions</h3>
            {homeworkHistory.length ? (
              homeworkHistory.slice(0, 6).map(({ homework, submitted, remarks }) => (
                <Link
                  className="mini-row"
                  key={homework.id}
                  to={`/teacher/homework/${homework.id}`}
                >
                  <span>
                    <strong>{homework.title}</strong>
                    <small>
                      Due {displayDate(homework.due)}
                      {remarks ? ` · ${remarks}` : ""}
                    </small>
                  </span>
                  <StatusBadge>
                    {submitted ? "Submitted" : "Pending"}
                  </StatusBadge>
                </Link>
              ))
            ) : (
              <p className="muted">No published homework yet.</p>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
