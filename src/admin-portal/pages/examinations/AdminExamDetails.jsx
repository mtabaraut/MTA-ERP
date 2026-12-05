import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  BellRing,
  CheckCircle2,
  Edit,
  RefreshCw,
  Send,
  Users,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { MarksEntryRegister } from "../../../shared/components/MarksEntryRegister.jsx";
import {
  getAdminExaminationDetail,
  publishExamination,
  reassignResponsibilityTeacher,
  saveMarksAsAdmin,
  sendMarksReminder,
  syncExaminationRoster,
  updateResponsibilityDeadline,
} from "../../../shared/services/examinationService.js";
import { MarksMonitoringView } from "../../components/examinations/MarksMonitoringView.jsx";
import { ExamResultsView } from "../../components/examinations/ExamResultsView.jsx";
import { useToast } from "../../../shared/context/ToastContext.jsx";

const DETAIL_TABS = [
  ["overview", "Overview"],
  ["classes", "Classes & Subjects"],
  ["allocation", "Teacher Allocation"],
  ["monitoring", "Marks Monitoring"],
  ["marks", "Student Marks"],
  ["results", "Results"],
  ["settings", "Settings"],
];

export default function AdminExamDetails({ db, sessionId }) {
  const { examId, responsibilityId: routeRespId } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const detail = useMemo(
    () => getAdminExaminationDetail(db, examId),
    [db, examId],
  );

  const [tab, setTab] = useState(() => (routeRespId ? "marks" : "overview"));
  const [selectedRespId, setSelectedRespId] = useState(
    () => routeRespId || "",
  );
  const [editModal, setEditModal] = useState(null); // { type, item }
  const [modalValue, setModalValue] = useState("");
  const [modalReason, setModalReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!detail) {
    return (
      <>
        <Link className="text-btn" to="/admin/examinations">
          Back to examinations
        </Link>
        <EmptyState
          title="Examination not found"
          detail="Choose an examination from the Examinations dashboard."
        />
      </>
    );
  }

  const {
    exam,
    session,
    scheme,
    examClasses,
    examSubjects,
    responsibilities,
    validation,
    revisionHistory,
    resultVersions,
    auditLogs,
  } = detail;

  const activeRespBundle =
    responsibilities.find((r) => r.responsibility.id === selectedRespId) ||
    responsibilities[0] ||
    null;

  const totalStudents = responsibilities.reduce(
    (n, r) => n + r.summary.totalStudents,
    0,
  );
  const enteredStudents = responsibilities.reduce(
    (n, r) => n + r.summary.enteredCount,
    0,
  );
  const overallProgress = totalStudents
    ? Math.round((enteredStudents * 100) / totalStudents)
    : 0;
  const assignedTeacherIds = new Set(
    responsibilities
      .map((r) => r.responsibility.responsibleTeacherId)
      .filter(Boolean),
  );
  const pendingResps = responsibilities.filter(
    (r) => !["Submitted", "Approved", "Locked"].includes(r.responsibility.status),
  );

  async function handlePublishExam() {
    setBusy(true);
    try {
      await publishExamination(exam.id, "Published examination from Admin details");
      notify("Examination published to assigned Teacher Portals");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncRoster() {
    setBusy(true);
    try {
      const added = await syncExaminationRoster(
        exam.id,
        "Synced eligible student roster",
      );
      notify(
        added > 0
          ? `Added ${added} newly enrolled student(s) to examination roster`
          : "Examination roster is up to date",
      );
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function submitEditModal(e) {
    e.preventDefault();
    if (!editModal) return;
    setBusy(true);
    try {
      if (editModal.type === "teacher") {
        await reassignResponsibilityTeacher(
          editModal.item.responsibility.id,
          modalValue,
          modalReason,
        );
        notify("Responsible teacher updated");
      } else if (editModal.type === "deadline") {
        await updateResponsibilityDeadline(
          editModal.item.responsibility.id,
          modalValue,
          modalReason,
        );
        notify("Deadline updated");
      }
      setEditModal(null);
      setModalValue("");
      setModalReason("");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-exam-details">
      <Link className="text-btn" to="/admin/examinations">
        Back to examinations
      </Link>

      <PageHeader
        title={exam.name}
        subtitle={`${exam.examType} · Session ${session?.name || ""} · ${examClasses.length} class-section(s)`}
      >
        <StatusBadge>{exam.status}</StatusBadge>
        <StatusBadge>{exam.resultStatus || "Not Generated"}</StatusBadge>
        <Link className="btn" to={`/admin/examinations/${exam.id}/edit`}>
          <Edit size={16} />
          Edit configuration
        </Link>
        {exam.status === "Draft" ? (
          <Button
            kind="primary"
            icon={Send}
            disabled={busy}
            onClick={handlePublishExam}
          >
            Publish examination
          </Button>
        ) : (
          <Button
            icon={RefreshCw}
            disabled={busy}
            onClick={handleSyncRoster}
          >
            Sync student roster
          </Button>
        )}
      </PageHeader>

      <Tabs items={DETAIL_TABS} value={tab} onChange={setTab} />

      {tab === "overview" && (
        <div className="dashboard-split">
          <Panel title="Examination summary">
            <div className="padded">
              <dl className="admin-details">
                <div>
                  <dt>Academic session</dt>
                  <dd>{session?.name || "—"}</dd>
                </div>
                <div>
                  <dt>Examination dates</dt>
                  <dd>
                    {displayDate(exam.startDate || exam.examDate)} –{" "}
                    {displayDate(exam.endDate || exam.examDate)}
                  </dd>
                </div>
                <div>
                  <dt>Marks entry window</dt>
                  <dd>
                    {displayDate(exam.marksEntryOpenDate || exam.startDate)} –{" "}
                    {displayDate(exam.marksEntryDeadline)}
                  </dd>
                </div>
                <div>
                  <dt>Selected classes</dt>
                  <dd>{examClasses.map((c) => c.label).join(", ")}</dd>
                </div>
                <div>
                  <dt>Total subjects</dt>
                  <dd>{examSubjects.length} subject entries</dd>
                </div>
                <div>
                  <dt>Assigned teachers</dt>
                  <dd>{assignedTeacherIds.size} teacher(s)</dd>
                </div>
                <div>
                  <dt>Total eligible entries</dt>
                  <dd>
                    {enteredStudents} / {totalStudents} students (
                    {overallProgress}%)
                  </dd>
                </div>
                <div>
                  <dt>Result status</dt>
                  <dd>
                    <StatusBadge>{exam.resultStatus || "Not Generated"}</StatusBadge>
                  </dd>
                </div>
              </dl>
              <div style={{ marginTop: 12 }}>
                <small>Overall marks entry progress</small>
                <ProgressBar value={overallProgress} />
              </div>
            </div>
          </Panel>

          <Panel title={`Pending responsibilities (${pendingResps.length})`}>
            {pendingResps.length ? (
              pendingResps.slice(0, 8).map((item) => (
                <div className="admin-line" key={item.responsibility.id}>
                  <div>
                    <b>
                      {item.classLabel} · {item.subject?.name}
                    </b>
                    <small>
                      {item.teacher?.name || "Unassigned"} ·{" "}
                      {item.summary.enteredCount}/{item.summary.totalStudents}{" "}
                      entered
                    </small>
                  </div>
                  <div className="actions">
                    <StatusBadge>{item.responsibility.status}</StatusBadge>
                    <Button
                      onClick={() => {
                        setSelectedRespId(item.responsibility.id);
                        setTab("marks");
                      }}
                    >
                      Enter / View
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="padded">
                <StatusBadge tone="green">
                  <CheckCircle2 size={14} /> All responsibilities submitted or
                  approved
                </StatusBadge>
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === "classes" && (
        <Panel
          title="Configured classes, subjects & marks"
          action={
            <Button icon={Users} onClick={handleSyncRoster} disabled={busy}>
              Sync roster
            </Button>
          }
        >
          <div className="admin-records">
            <table>
              <thead>
                <tr>
                  <th>Class & Section</th>
                  <th>Subject</th>
                  <th>Max Marks</th>
                  <th>Passing</th>
                  <th>Components</th>
                  <th>Exam Date</th>
                  <th>Deadline</th>
                </tr>
              </thead>
              <tbody>
                {examSubjects.map((es) => (
                  <tr key={es.id}>
                    <td data-label="Class">{es.classLabel}</td>
                    <td data-label="Subject">
                      <strong>{es.subject?.name || es.subjectId}</strong>
                      {es.optional && <small className="muted">Optional</small>}
                    </td>
                    <td data-label="Max Marks">{es.maxMarks}</td>
                    <td data-label="Passing">{es.passingMarks}</td>
                    <td data-label="Components">
                      {es.components
                        .map((c) => `${c.name} (${c.maxMarks})`)
                        .join(", ")}
                    </td>
                    <td data-label="Exam Date">
                      {displayDate(es.examDate || exam.startDate)}
                    </td>
                    <td data-label="Deadline">
                      {displayDate(
                        es.marksEntryDeadline || exam.marksEntryDeadline,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "allocation" && (
        <Panel title="Teacher marks-entry responsibilities">
          <div className="admin-records">
            <table>
              <thead>
                <tr>
                  <th>Class & Section</th>
                  <th>Subject</th>
                  <th>Responsible Teacher</th>
                  <th>Students</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {responsibilities.map((item) => (
                  <tr key={item.responsibility.id}>
                    <td data-label="Class">{item.classLabel}</td>
                    <td data-label="Subject">{item.subject?.name}</td>
                    <td data-label="Teacher">
                      <strong>{item.teacher?.name || "Unassigned"}</strong>
                      <small className="muted">
                        {item.teacher?.employeeId || ""}
                      </small>
                    </td>
                    <td data-label="Students">{item.summary.totalStudents}</td>
                    <td data-label="Deadline">
                      {displayDate(
                        item.responsibility.deadline || exam.marksEntryDeadline,
                      )}
                    </td>
                    <td data-label="Status">
                      <StatusBadge>{item.responsibility.status}</StatusBadge>
                    </td>
                    <td data-label="Actions">
                      <div className="actions">
                        <Button
                          onClick={() => {
                            setEditModal({ type: "teacher", item });
                            setModalValue(
                              item.responsibility.responsibleTeacherId || "",
                            );
                            setModalReason("");
                          }}
                        >
                          Change teacher
                        </Button>
                        <Button
                          onClick={() => {
                            setEditModal({ type: "deadline", item });
                            setModalValue(
                              item.responsibility.deadline ||
                                exam.marksEntryDeadline,
                            );
                            setModalReason("");
                          }}
                        >
                          Deadline
                        </Button>
                        {item.responsibility.responsibleTeacherId &&
                          item.responsibility.responsibleTeacherId !==
                            "admin-self" && (
                            <Button
                              icon={BellRing}
                              onClick={async () => {
                                await sendMarksReminder(
                                  item.responsibility.id,
                                  "",
                                );
                                notify("In-app reminder sent");
                              }}
                            >
                              Remind
                            </Button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "monitoring" && (
        <MarksMonitoringView
          db={db}
          sessionId={sessionId}
          fixedExamId={exam.id}
          onOpenMarksEditor={(item) => {
            setSelectedRespId(item.responsibility.id);
            setTab("marks");
            navigate(
              `/admin/examinations/${exam.id}/marks/${item.responsibility.id}`,
              { replace: true },
            );
          }}
        />
      )}

      {tab === "marks" && (
        <div className="admin-marks-editor-tab">
          <Panel
            title="Admin direct marks entry & correction"
            action={
              activeRespBundle && (
                <StatusBadge>
                  {activeRespBundle.responsibility.status}
                </StatusBadge>
              )
            }
          >
            <div className="padded actions between">
              <Field label="Select class & subject responsibility">
                <select
                  value={activeRespBundle?.responsibility.id || ""}
                  onChange={(e) => setSelectedRespId(e.target.value)}
                >
                  {responsibilities.map((r) => (
                    <option
                      key={r.responsibility.id}
                      value={r.responsibility.id}
                    >
                      {r.classLabel} · {r.subject?.name} (
                      {r.teacher?.name || "Unassigned"}) —{" "}
                      {r.responsibility.status}
                    </option>
                  ))}
                </select>
              </Field>
              {activeRespBundle && (
                <div className="muted" style={{ fontSize: 12 }}>
                  Responsible:{" "}
                  <strong>
                    {activeRespBundle.teacher?.name || "Unassigned"}
                  </strong>{" "}
                  · Max Marks: <strong>{activeRespBundle.examSubject?.maxMarks}</strong>{" "}
                  · Passing:{" "}
                  <strong>{activeRespBundle.examSubject?.passingMarks}</strong>
                </div>
              )}
            </div>
          </Panel>

          {activeRespBundle ? (
            <MarksEntryRegister
              key={activeRespBundle.responsibility.id}
              exam={exam}
              examSubject={activeRespBundle.examSubject}
              responsibility={activeRespBundle.responsibility}
              components={activeRespBundle.components}
              scheme={scheme}
              roster={activeRespBundle.roster}
              existingMarks={(db.studentMarks || []).filter(
                (m) =>
                  m.responsibilityId === activeRespBundle.responsibility.id ||
                  (m.examId === exam.id &&
                    m.classId === activeRespBundle.responsibility.classId &&
                    m.subjectId === activeRespBundle.responsibility.subjectId),
              )}
              locked={false}
              isAdmin={true}
              onNotify={notify}
              onSaveDraft={async (entries, reasonText) => {
                try {
                  await saveMarksAsAdmin(
                    activeRespBundle.responsibility.id,
                    entries,
                    { reason: reasonText, action: "save" },
                  );
                  notify("Marks saved by Super Admin");
                  return true;
                } catch (err) {
                  notify(err.message, true);
                  return false;
                }
              }}
              onSubmit={async (entries, reasonText) => {
                try {
                  await saveMarksAsAdmin(
                    activeRespBundle.responsibility.id,
                    entries,
                    { reason: reasonText, action: "submit" },
                  );
                  notify("Marks saved and marked Submitted");
                  return true;
                } catch (err) {
                  notify(err.message, true);
                  return false;
                }
              }}
              onAdminApprove={async (entries, reasonText) => {
                try {
                  await saveMarksAsAdmin(
                    activeRespBundle.responsibility.id,
                    entries,
                    { reason: reasonText, action: "approve" },
                  );
                  notify("Marks saved and approved");
                  return true;
                } catch (err) {
                  notify(err.message, true);
                  return false;
                }
              }}
            />
          ) : (
            <EmptyState
              title="No subjects configured"
              detail="Add subjects to this examination to enter marks."
            />
          )}

          {revisionHistory.length > 0 && (
            <Panel title="Marks revision & correction audit history">
              <div className="admin-records">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Student</th>
                      <th>Subject</th>
                      <th>Original</th>
                      <th>Updated</th>
                      <th>Actor</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revisionHistory.map((h) => {
                      const stu = (db.students || []).find(
                        (s) => s.id === h.studentId,
                      );
                      const subj = (db.subjects || []).find(
                        (s) => s.id === h.subjectId,
                      );
                      return (
                        <tr key={h.id}>
                          <td data-label="When">
                            {new Date(h.timestamp).toLocaleString("en-IN")}
                          </td>
                          <td data-label="Student">
                            {stu?.name || h.studentId}
                          </td>
                          <td data-label="Subject">
                            {subj?.name || h.subjectId}
                          </td>
                          <td data-label="Original">
                            {h.previousStatus === "Present"
                              ? h.originalTotal ?? "—"
                              : h.previousStatus}
                          </td>
                          <td data-label="Updated">
                            {h.updatedStatus === "Present"
                              ? h.updatedTotal ?? "—"
                              : h.updatedStatus}
                          </td>
                          <td data-label="Actor">
                            {h.actorName} ({h.actorRole})
                          </td>
                          <td data-label="Reason">{h.reason}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === "results" && (
        <ExamResultsView db={db} sessionId={sessionId} fixedExamId={exam.id} />
      )}

      {tab === "settings" && (
        <div className="dashboard-split">
          <Panel title="Examination rules & grading">
            <div className="padded">
              <dl className="admin-details">
                <div>
                  <dt>Grading scheme</dt>
                  <dd>
                    {scheme.name} (Pass {scheme.passPercentage}%)
                  </dd>
                </div>
                <div>
                  <dt>Passing criteria</dt>
                  <dd>
                    {exam.passingCriteria === "overall"
                      ? "Overall percentage only"
                      : "Pass every subject & overall %"}
                  </dd>
                </div>
                <div>
                  <dt>Decimal marks</dt>
                  <dd>{exam.allowDecimals ? "Permitted" : "Whole numbers only"}</dd>
                </div>
                <div>
                  <dt>Exempt entries</dt>
                  <dd>{exam.allowExempt ? "Allowed" : "Not enabled"}</dd>
                </div>
                <div>
                  <dt>Student ranking</dt>
                  <dd>
                    {exam.rankingEnabled
                      ? `Enabled (${exam.tieHandling})`
                      : "Disabled"}
                  </dd>
                </div>
                <div>
                  <dt>Finalisation readiness</dt>
                  <dd>
                    {validation.ready
                      ? "Ready to finalise"
                      : `${validation.issues.length} pending item(s)`}
                  </dd>
                </div>
              </dl>
              <div style={{ marginTop: 14 }}>
                <Link
                  className="btn"
                  to={`/admin/examinations/${exam.id}/edit`}
                >
                  Modify rules in Wizard
                </Link>
              </div>
            </div>
          </Panel>

          <Panel title="Result versions & activity">
            {resultVersions.length ? (
              resultVersions.map((rv) => (
                <div className="admin-line" key={rv.id}>
                  <div>
                    <b>
                      Version {rv.versionNumber} · {rv.status}
                    </b>
                    <small>
                      {new Date(rv.generatedAt).toLocaleString("en-IN")} ·{" "}
                      {rv.reason}
                    </small>
                  </div>
                  <StatusBadge>{rv.status}</StatusBadge>
                </div>
              ))
            ) : (
              <div className="padded muted">
                No finalised result versions yet.
              </div>
            )}
            {auditLogs.slice(0, 6).map((a) => (
              <div className="admin-line" key={a.id}>
                <div>
                  <b>{a.action}</b>
                  <small>
                    {new Date(a.timestamp).toLocaleString("en-IN")} ·{" "}
                    {a.reason || a.entityType}
                  </small>
                </div>
              </div>
            ))}
          </Panel>
        </div>
      )}

      {editModal && (
        <Modal
          title={
            editModal.type === "teacher"
              ? "Change responsible teacher"
              : "Update marks entry deadline"
          }
          onClose={() => setEditModal(null)}
        >
          <form onSubmit={submitEditModal}>
            {editModal.type === "teacher" ? (
              <Field label="Responsible teacher">
                <select
                  required
                  value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                >
                  <option value="">Select teacher</option>
                  <option value="admin-self">
                    Super Admin enters marks directly
                  </option>
                  {(db.teachers || [])
                    .filter((t) => t.status !== "Archived")
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.employeeId})
                      </option>
                    ))}
                </select>
              </Field>
            ) : (
              <Field label="New marks entry deadline">
                <input
                  type="date"
                  required
                  value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                />
              </Field>
            )}
            <Field label="Reason for change">
              <textarea
                required
                rows="3"
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                placeholder="Enter reason for audit log"
              />
            </Field>
            <div className="actions end" style={{ marginTop: 14 }}>
              <Button onClick={() => setEditModal(null)}>Cancel</Button>
              <Button kind="primary" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Confirm"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
