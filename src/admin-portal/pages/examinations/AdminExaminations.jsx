import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileSpreadsheet,
  Globe,
  Plus,
  Send,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  PageHeader,
  Panel,
  ProgressBar,
  SearchBar,
  StatCard,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { resolveExaminationSettings } from "../../../shared/utils/examinationUtils.js";
import {
  buildExaminationStats,
  listAdminExaminations,
  publishExamination,
} from "../../../shared/services/examinationService.js";
import { MarksMonitoringView } from "../../components/examinations/MarksMonitoringView.jsx";
import { ExamResultsView } from "../../components/examinations/ExamResultsView.jsx";
import { ExamSettingsView } from "../../components/examinations/ExamSettingsView.jsx";
import { useToast } from "../../../shared/context/ToastContext.jsx";

const SECTIONS = [
  ["examinations", "Examinations"],
  ["monitoring", "Marks Monitoring"],
  ["results", "Results"],
  ["settings", "Examination Settings"],
];

export default function AdminExaminations({ db, sessionId, section = "examinations" }) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const activeSection = SECTIONS.some(([k]) => k === section)
    ? section
    : "examinations";

  const [filterSessionId, setFilterSessionId] = useState(sessionId || "");
  const [classId, setClassId] = useState("");
  const [examType, setExamType] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");

  const effectiveSessionId = filterSessionId || sessionId;
  const examSettings = resolveExaminationSettings(db);

  const stats = useMemo(
    () => buildExaminationStats(db, effectiveSessionId),
    [db, effectiveSessionId],
  );

  const examList = useMemo(
    () =>
      listAdminExaminations(db, {
        sessionId: filterSessionId,
        classId,
        examType,
        status,
        search,
      }),
    [db, filterSessionId, classId, examType, status, search],
  );

  const statCards = [
    [FileSpreadsheet, "Total examinations", stats.totalExaminations, "blue"],
    [ClipboardCheck, "Active examinations", stats.activeExaminations, "violet"],
    [CheckCircle2, "Completed examinations", stats.completedExaminations, "teal"],
    [Clock3, "Pending submissions", stats.pendingSubmissions, "amber"],
    [Send, "Submitted marks", stats.submittedMarks, "green"],
    [Globe, "Ready to publish", stats.resultsReadyForPublication, "blue"],
  ];

  async function quickPublish(examId) {
    setBusyId(examId);
    try {
      await publishExamination(examId, "Published examination to teachers");
      notify("Examination published to assigned Teacher Portals");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="admin-examinations-page">
      <PageHeader
        title="Examination management"
        subtitle="Create multi-class examinations, monitor teacher marks submissions, verify scores, and publish official PDF results."
      >
        <Link className="btn primary" to="/admin/examinations/create">
          <Plus size={16} />
          Create examination
        </Link>
      </PageHeader>

      <div className="stats-grid exam-stats-6">
        {statCards.map(([Icon, label, value, tone]) => (
          <StatCard
            key={label}
            icon={Icon}
            label={label}
            value={value}
            tone={tone}
          />
        ))}
      </div>

      <Tabs
        items={SECTIONS}
        value={activeSection}
        onChange={(next) =>
          navigate(
            next === "examinations"
              ? "/admin/examinations"
              : `/admin/examinations/${next}`,
          )
        }
      />

      {activeSection === "examinations" && (
        <Panel title="Examinations directory">
          <div className="padded exam-toolbar">
            <SearchBar
              placeholder="Search examination, type or class"
              value={search}
              onChange={setSearch}
            />
            <div className="exam-filter-grid">
              <Field label="Academic session">
                <select
                  value={filterSessionId}
                  onChange={(e) => setFilterSessionId(e.target.value)}
                >
                  <option value="">All sessions</option>
                  {(db.academicSessions || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Class">
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                >
                  <option value="">All classes</option>
                  {(db.classes || [])
                    .filter((c) => c.status !== "Archived")
                    .map((c) => {
                      const sec = (db.sections || []).find(
                        (s) => s.id === c.sectionId,
                      )?.name;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {sec ? " · " + sec : ""}
                        </option>
                      );
                    })}
                </select>
              </Field>
              <Field label="Examination type">
                <select
                  value={examType}
                  onChange={(e) => setExamType(e.target.value)}
                >
                  <option value="">All types</option>
                  {examSettings.examTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {["Draft", "Published", "Ongoing", "Completed", "Locked"].map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ),
                  )}
                </select>
              </Field>
            </div>
          </div>

          {examList.length ? (
            <div className="admin-records">
              <table>
                <thead>
                  <tr>
                    <th>Examination</th>
                    <th>Session</th>
                    <th>Classes</th>
                    <th>Subjects</th>
                    <th>Exam Dates</th>
                    <th>Marks Deadline</th>
                    <th>Submission Progress</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {examList.map((row) => {
                    const { exam } = row;
                    return (
                      <tr key={exam.id}>
                        <td data-label="Examination">
                          <Link
                            className="text-btn"
                            to={`/admin/examinations/${exam.id}`}
                          >
                            <strong>{exam.name}</strong>
                          </Link>
                          <small className="muted">{exam.examType}</small>
                        </td>
                        <td data-label="Session">{row.session?.name || "—"}</td>
                        <td data-label="Classes">
                          {row.classes.length <= 2
                            ? row.classes.map((c) => c.label).join(", ") || "—"
                            : `${row.classes.slice(0, 2).map((c) => c.label).join(", ")} +${row.classes.length - 2}`}
                        </td>
                        <td data-label="Subjects">{row.subjectsCount}</td>
                        <td data-label="Exam Dates">
                          {displayDate(exam.startDate || exam.examDate)}
                          {exam.endDate && exam.endDate !== exam.startDate
                            ? ` – ${displayDate(exam.endDate)}`
                            : ""}
                        </td>
                        <td data-label="Deadline">
                          {displayDate(exam.marksEntryDeadline)}
                        </td>
                        <td data-label="Progress">
                          <div style={{ minWidth: 120 }}>
                            <small>
                              {row.submittedCount}/{row.responsibilitiesCount}{" "}
                              submitted · {row.progressPct}% marks
                            </small>
                            <ProgressBar value={row.progressPct} />
                          </div>
                        </td>
                        <td data-label="Status">
                          <div className="actions">
                            <StatusBadge>{exam.status}</StatusBadge>
                            {exam.resultStatus &&
                              exam.resultStatus !== "Not Generated" && (
                                <StatusBadge tone="teal">
                                  {exam.resultStatus}
                                </StatusBadge>
                              )}
                          </div>
                        </td>
                        <td data-label="Actions">
                          <div className="actions">
                            <Link
                              className="btn"
                              to={`/admin/examinations/${exam.id}`}
                            >
                              Manage
                            </Link>
                            {exam.status === "Draft" && (
                              <Button
                                kind="primary"
                                disabled={busyId === exam.id}
                                onClick={() => quickPublish(exam.id)}
                              >
                                Publish
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No matching examinations"
              detail="Create a new examination or adjust your search and filters."
            />
          )}
        </Panel>
      )}

      {activeSection === "monitoring" && (
        <MarksMonitoringView
          db={db}
          sessionId={effectiveSessionId}
          onOpenMarksEditor={(item) =>
            navigate(
              `/admin/examinations/${item.exam.id}/marks/${item.responsibility.id}`,
            )
          }
        />
      )}

      {activeSection === "results" && (
        <ExamResultsView db={db} sessionId={effectiveSessionId} />
      )}

      {activeSection === "settings" && <ExamSettingsView db={db} />}
    </div>
  );
}
