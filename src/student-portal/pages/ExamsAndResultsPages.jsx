import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Printer } from "lucide-react";
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { generateExamDateSheetPdf } from "../../shared/utils/clerkPdfExport.js";
import { downloadStudentReportCardPdf } from "../../shared/utils/examPdfExport.js";
import { displayDate } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";

export function StudentExamsPage({ workspace }) {
  const {
    examinations,
    studentClass,
    subjects,
    settings,
    academicSessions,
    classes,
    sections,
  } = workspace;
  const { notify } = useToast();

  return (
    <>
      <PageHeader
        title="My Examination Schedule"
        subtitle="Published examination dates, timings and rooms for your class."
        action={
          <Button icon={Printer} onClick={() => window.print()}>
            Print Schedule
          </Button>
        }
      />

      {examinations.length ? (
        <div style={{ display: "grid", gap: 16 }}>
          {examinations.map((ex) => (
            <Panel
              key={ex.id}
              title={`${ex.name} (${ex.examType})`}
              action={
                <Button
                  icon={Download}
                  onClick={async () => {
                    await generateExamDateSheetPdf({
                      db: {
                        settings,
                        academicSessions,
                        classes,
                        sections,
                        subjects,
                        teachers: [],
                      },
                      exam: ex,
                      scheduleRows: ex.papers.map((p) => ({
                        ...p,
                        classId: studentClass?.id,
                      })),
                    });
                    notify(`Downloaded date sheet for ${ex.name}`);
                  }}
                >
                  Date Sheet PDF
                </Button>
              }
            >
              <div className="padded" style={{ display: "grid", gap: 10 }}>
                <div className="muted" style={{ fontSize: 13 }}>
                  Exam Window: {displayDate(ex.startDate)} – {displayDate(ex.endDate)} ·{" "}
                  <StatusBadge status={ex.status} />
                </div>
                {ex.papers.map((paper) => (
                  <div
                    key={paper.id}
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: 10,
                      padding: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong>{paper.subjectName}</strong>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {displayDate(paper.examDate)} · {paper.startTime}–{paper.endTime} ·{" "}
                        {paper.room} · {paper.instructions}
                      </div>
                    </div>
                    <strong>Max {paper.maxMarks} marks</strong>
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No published examinations yet"
          detail="Upcoming date sheets appear here once published by the school."
        />
      )}
    </>
  );
}

export function StudentResultsPage({ workspace }) {
  const {
    results,
    student,
    studentClass,
    studentSection,
    academicSessions,
    classes,
    sections,
    settings,
  } = workspace;
  const { notify } = useToast();

  const trendData = [...results]
    .reverse()
    .map((r) => ({ name: r.examName, percentage: r.percentage ?? 0 }));

  return (
    <>
      <PageHeader
        title="My Published Results"
        subtitle="Official report cards released by School Administration."
      />

      {results.length > 0 && (
        <Panel title="My Examination Progress (%)">
          <div className="padded" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="percentage"
                  name="Percentage %"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}

      {results.length ? (
        <div style={{ display: "grid", gap: 16 }}>
          {results.map((res) => (
            <Panel
              key={res.id}
              title={res.examName}
              action={
                <div className="actions">
                  <Button
                    icon={Printer}
                    onClick={() => window.print()}
                  >
                    Print
                  </Button>
                  <Button
                    kind="primary"
                    icon={Download}
                    onClick={async () => {
                      await downloadStudentReportCardPdf({
                        db: {
                          settings,
                          academicSessions,
                          classes,
                          sections,
                        },
                        exam: {
                          id: res.examId,
                          name: res.examName,
                          examType: res.examType,
                          academicSessionId: res.sessionId,
                          sessionId: res.sessionId,
                          resultStatus: "Published",
                          rankingEnabled: res.rank != null,
                        },
                        classResult: {
                          classId: res.classId || studentClass?.id,
                          classLabel: `${studentClass?.name || ""}${studentSection?.name ? " · " + studentSection.name : ""}`,
                          rows: [],
                        },
                        studentRow: {
                          student,
                          roll: student.roll,
                          admission: student.admission,
                          studentName: student.name,
                          totalObtained: res.totalObtained,
                          totalMaxMarks: res.totalMaxMarks,
                          percentage: res.percentage,
                          grade: res.grade,
                          gradeLabel: res.gradeLabel,
                          resultStatus: res.resultStatus,
                          rank: res.rank,
                          subjectEntries: (res.subjects || []).map((sub) => ({
                            applicable: sub.applicable !== false,
                            subject: { name: sub.subjectName },
                            examSubject: {
                              maxMarks: sub.maxMarks,
                              passingMarks: sub.passingMarks,
                            },
                            evalRes: {
                              maxMarks: sub.maxMarks,
                              passingMarks: sub.passingMarks,
                              total: sub.obtainedMarks,
                              percentage: sub.percentage,
                              grade: sub.grade,
                              passed: sub.passed,
                              examStatus: sub.examStatus,
                            },
                            components: sub.components || [],
                            markRecord: {
                              scores: Object.fromEntries(
                                (sub.components || []).map((c) => [c.id, c.obtained]),
                              ),
                            },
                          })),
                        },
                      });
                      notify(`Downloaded official report card for ${res.examName}`);
                    }}
                  >
                    Report Card PDF
                  </Button>
                </div>
              }
            >
              <div className="padded" style={{ display: "grid", gap: 12 }}>
                <div className="student-stats-grid">
                  <div className="student-stat-card">
                    <small>Total Marks</small>
                    <strong>
                      {res.totalObtained} / {res.totalMaxMarks}
                    </strong>
                  </div>
                  <div className="student-stat-card">
                    <small>Percentage</small>
                    <strong>{res.percentage}%</strong>
                  </div>
                  <div className="student-stat-card">
                    <small>Overall Grade</small>
                    <strong>{res.grade || "—"}</strong>
                  </div>
                  <div className="student-stat-card">
                    <small>Status</small>
                    <StatusBadge status={res.resultStatus} />
                  </div>
                </div>

                <div style={{ display: "grid", gap: 8 }}>
                  {(res.subjects || [])
                    .filter((s) => s.applicable !== false)
                    .map((sub) => (
                      <div
                        key={sub.subjectId}
                        style={{
                          border: "1px solid var(--border)",
                          borderRadius: 8,
                          padding: 10,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 8,
                        }}
                      >
                        <div>
                          <strong>{sub.subjectName}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {sub.examStatus === "Absent"
                              ? "Absent"
                              : `Marks: ${sub.obtainedMarks ?? "—"} / ${sub.maxMarks} (Pass: ${sub.passingMarks})`}
                            {sub.components?.length > 1 &&
                              ` · ${sub.components.map((c) => `${c.name}: ${c.obtained ?? "—"}`).join(", ")}`}
                          </div>
                        </div>
                        <div className="actions">
                          <strong>{sub.grade}</strong>
                          <StatusBadge
                            status={
                              sub.passed === true
                                ? "Pass"
                                : sub.passed === false
                                  ? "Needs Improvement"
                                  : sub.examStatus
                            }
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No published results available"
          detail="Your official results will appear here once published by School Administration."
        />
      )}
    </>
  );
}
