import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  RotateCcw,
  SlidersHorizontal,
  Unlock,
  UserCog,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  Panel,
  ProgressBar,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import {
  RESPONSIBILITY_STATUSES,
} from "../../../shared/utils/examinationUtils.js";
import {
  listMonitoringResponsibilities,
  reassignResponsibilityTeacher,
  reviewResponsibility,
  sendMarksReminder,
} from "../../../shared/services/examinationService.js";
import { useToast } from "../../../shared/context/ToastContext.jsx";

export function MarksMonitoringView({
  db,
  sessionId,
  fixedExamId = "",
  onOpenMarksEditor,
}) {
  const { notify } = useToast();
  const [examId, setExamId] = useState(fixedExamId);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [status, setStatus] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [viewMode, setViewMode] = useState("responsibilities"); // "responsibilities" | "teacher"
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [expandedTeachers, setExpandedTeachers] = useState({});
  const [modalAction, setModalAction] = useState(null); // { type, item }
  const [remarks, setRemarks] = useState("");
  const [newTeacherId, setNewTeacherId] = useState("");
  const [busy, setBusy] = useState(false);

  const activeExamId = fixedExamId || examId;

  const allForScope = useMemo(
    () =>
      listMonitoringResponsibilities(db, {
        sessionId,
        examId: activeExamId,
      }),
    [db, sessionId, activeExamId],
  );

  const items = useMemo(
    () =>
      listMonitoringResponsibilities(db, {
        sessionId,
        examId: activeExamId,
        classId,
        sectionId,
        subjectId,
        teacherId,
        status,
        overdueOnly,
      }),
    [
      db,
      sessionId,
      activeExamId,
      classId,
      sectionId,
      subjectId,
      teacherId,
      status,
      overdueOnly,
    ],
  );

  const quickCounts = useMemo(() => {
    const notStarted = allForScope.filter(
      (i) => i.responsibility.status === "Not Started",
    ).length;
    const inProgress = allForScope.filter(
      (i) => i.responsibility.status === "In Progress",
    ).length;
    const unsubmittedReady = allForScope.filter(
      (i) =>
        i.responsibility.status === "In Progress" &&
        i.summary.pendingCount === 0 &&
        i.summary.totalStudents > 0,
    ).length;
    const submitted = allForScope.filter(
      (i) => i.responsibility.status === "Submitted",
    ).length;
    const returned = allForScope.filter(
      (i) => i.responsibility.status === "Returned for Correction",
    ).length;
    const approved = allForScope.filter((i) =>
      ["Approved", "Locked"].includes(i.responsibility.status),
    ).length;
    const overdue = allForScope.filter((i) => i.summary.isOverdue).length;
    const unassigned = allForScope.filter(
      (i) => !i.responsibility.responsibleTeacherId,
    ).length;
    return {
      notStarted,
      inProgress,
      unsubmittedReady,
      submitted,
      returned,
      approved,
      overdue,
      unassigned,
    };
  }, [allForScope]);

  const teacherGroups = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      const tid = item.responsibility.responsibleTeacherId || "__unassigned__";
      const existing = map.get(tid) || {
        teacherId: tid,
        teacher: item.teacher,
        items: [],
        totalStudents: 0,
        enteredStudents: 0,
        submittedCount: 0,
        overdueCount: 0,
      };
      existing.items.push(item);
      existing.totalStudents += item.summary.totalStudents;
      existing.enteredStudents += item.summary.enteredCount;
      if (
        ["Submitted", "Approved", "Locked"].includes(item.responsibility.status)
      ) {
        existing.submittedCount += 1;
      }
      if (item.summary.isOverdue) existing.overdueCount += 1;
      map.set(tid, existing);
    });
    return [...map.values()].map((g) => ({
      ...g,
      completionPct: g.totalStudents
        ? Math.round((g.enteredStudents * 100) / g.totalStudents)
        : 0,
    }));
  }, [items]);

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modalAction) return;
    setBusy(true);
    try {
      const { type, item } = modalAction;
      if (type === "Approve" || type === "Return" || type === "Reopen") {
        await reviewResponsibility(item.responsibility.id, type, remarks);
        notify(
          type === "Approve"
            ? "Marks submission approved"
            : type === "Return"
              ? "Returned for teacher correction"
              : "Marks entry reopened",
        );
      } else if (type === "Reassign") {
        await reassignResponsibilityTeacher(
          item.responsibility.id,
          newTeacherId,
          remarks,
        );
        notify("Responsible teacher updated");
      } else if (type === "Reminder") {
        await sendMarksReminder(item.responsibility.id, remarks);
        notify(`Reminder sent to ${item.teacher?.name || "teacher"}`);
      }
      setModalAction(null);
      setRemarks("");
      setNewTeacherId("");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  const publishedExams = (db.examinations || []).filter(
    (e) =>
      e.status !== "Archived" &&
      e.status !== "Draft" &&
      (!sessionId || (e.academicSessionId || e.sessionId) === sessionId),
  );

  const filterBody = (
    <div className="exam-filter-grid">
      {!fixedExamId && (
        <Field label="Examination">
          <select value={examId} onChange={(e) => setExamId(e.target.value)}>
            <option value="">All published exams</option>
            {publishedExams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Class">
        <select value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">All classes</option>
          {(db.classes || [])
            .filter(
              (c) =>
                c.status !== "Archived" &&
                (!sessionId || c.sessionId === sessionId),
            )
            .map((c) => {
              const sec = db.sections.find((s) => s.id === c.sectionId)?.name;
              return (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {sec ? " · " + sec : ""}
                </option>
              );
            })}
        </select>
      </Field>
      <Field label="Section">
        <select
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          <option value="">All sections</option>
          {(db.sections || []).map((s) => (
            <option key={s.id} value={s.id}>
              Section {s.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Subject">
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
        >
          <option value="">All subjects</option>
          {(db.subjects || [])
            .filter((s) => s.status !== "Archived")
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Teacher">
        <select
          value={teacherId}
          onChange={(e) => setTeacherId(e.target.value)}
        >
          <option value="">All teachers</option>
          <option value="__unassigned__">Unassigned only</option>
          <option value="admin-self">Super Admin (Direct)</option>
          {(db.teachers || [])
            .filter((t) => t.status !== "Archived")
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.employeeId})
              </option>
            ))}
        </select>
      </Field>
      <Field label="Submission status">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {RESPONSIBILITY_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </Field>
      <label className="check-label" style={{ alignSelf: "end", minHeight: 44 }}>
        <input
          type="checkbox"
          checked={overdueOnly}
          onChange={(e) => setOverdueOnly(e.target.checked)}
        />
        Overdue only
      </label>
    </div>
  );

  return (
    <div className="exam-monitoring-wrap">
      <div className="monitor-pills">
        <button
          type="button"
          className={`monitor-pill ${status === "Not Started" ? "active" : ""}`}
          onClick={() =>
            setStatus(status === "Not Started" ? "" : "Not Started")
          }
        >
          <b>{quickCounts.notStarted}</b> Not started
        </button>
        <button
          type="button"
          className={`monitor-pill ${status === "In Progress" ? "active" : ""}`}
          onClick={() =>
            setStatus(status === "In Progress" ? "" : "In Progress")
          }
        >
          <b>{quickCounts.inProgress}</b> In progress (
          {quickCounts.unsubmittedReady} ready to submit)
        </button>
        <button
          type="button"
          className={`monitor-pill ${status === "Submitted" ? "active" : ""}`}
          onClick={() => setStatus(status === "Submitted" ? "" : "Submitted")}
        >
          <b>{quickCounts.submitted}</b> Submitted
        </button>
        <button
          type="button"
          className={`monitor-pill ${status === "Returned for Correction" ? "active" : ""}`}
          onClick={() =>
            setStatus(
              status === "Returned for Correction"
                ? ""
                : "Returned for Correction",
            )
          }
        >
          <b>{quickCounts.returned}</b> Returned
        </button>
        <button
          type="button"
          className={`monitor-pill ${status === "Approved" ? "active" : ""}`}
          onClick={() => setStatus(status === "Approved" ? "" : "Approved")}
        >
          <b>{quickCounts.approved}</b> Approved / Locked
        </button>
        <button
          type="button"
          className={`monitor-pill danger ${overdueOnly ? "active" : ""}`}
          onClick={() => setOverdueOnly(!overdueOnly)}
        >
          <b>{quickCounts.overdue}</b> Overdue
        </button>
        {quickCounts.unassigned > 0 && (
          <button
            type="button"
            className={`monitor-pill danger ${teacherId === "__unassigned__" ? "active" : ""}`}
            onClick={() =>
              setTeacherId(
                teacherId === "__unassigned__" ? "" : "__unassigned__",
              )
            }
          >
            <b>{quickCounts.unassigned}</b> Unassigned
          </button>
        )}
      </div>

      <Panel
        title="Marks submission monitoring"
        action={
          <div className="actions">
            <div className="segmented" role="group" aria-label="Monitoring view">
              <button
                type="button"
                aria-pressed={viewMode === "responsibilities"}
                onClick={() => setViewMode("responsibilities")}
              >
                Class-wise
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "teacher"}
                onClick={() => setViewMode("teacher")}
              >
                Teacher-wise
              </button>
            </div>
            <Button
              icon={SlidersHorizontal}
              className="mobile-only-btn"
              onClick={() => setShowMobileFilters(!showMobileFilters)}
            >
              Filters
            </Button>
          </div>
        }
      >
        <div className={`padded exam-filters-panel ${showMobileFilters ? "open" : ""}`}>
          {filterBody}
        </div>

        {!items.length ? (
          <EmptyState
            title="No matching responsibilities"
            detail="Publish an examination or adjust filters to inspect marks entry progress."
          />
        ) : viewMode === "teacher" ? (
          <div className="padded teacher-monitor-list">
            {teacherGroups.map((group) => {
              const isOpen = !!expandedTeachers[group.teacherId];
              return (
                <div className="teacher-group-card" key={group.teacherId}>
                  <button
                    type="button"
                    className="teacher-group-head"
                    onClick={() =>
                      setExpandedTeachers((prev) => ({
                        ...prev,
                        [group.teacherId]: !prev[group.teacherId],
                      }))
                    }
                  >
                    <div className="actions">
                      {isOpen ? (
                        <ChevronDown size={17} />
                      ) : (
                        <ChevronRight size={17} />
                      )}
                      <div>
                        <strong>
                          {group.teacher?.name || "Unassigned Teacher"}
                        </strong>
                        <small className="muted">
                          {group.teacher?.employeeId || "Needs assignment"} ·{" "}
                          {group.items.length} subject responsibility(ies)
                        </small>
                      </div>
                    </div>
                    <div className="actions">
                      {group.overdueCount > 0 && (
                        <StatusBadge tone="red">
                          {group.overdueCount} Overdue
                        </StatusBadge>
                      )}
                      <div style={{ minWidth: 110 }}>
                        <small>
                          {group.enteredStudents}/{group.totalStudents} (
                          {group.completionPct}%)
                        </small>
                        <ProgressBar value={group.completionPct} />
                      </div>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="teacher-group-items">
                      {group.items.map((item) => (
                        <ResponsibilityRowActions
                          key={item.responsibility.id}
                          item={item}
                          onOpenMarksEditor={onOpenMarksEditor}
                          onAction={(type) => {
                            setRemarks("");
                            setNewTeacherId(
                              item.responsibility.responsibleTeacherId || "",
                            );
                            setModalAction({ type, item });
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="admin-records">
            <table>
              <thead>
                <tr>
                  <th>Teacher</th>
                  {!fixedExamId && <th>Examination</th>}
                  <th>Class & Section</th>
                  <th>Subject</th>
                  <th>Progress</th>
                  <th>Updated / Submitted</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const { responsibility: r, teacher, exam, subject, summary } =
                    item;
                  return (
                    <tr key={r.id}>
                      <td data-label="Teacher">
                        <div>
                          <strong>
                            {teacher?.name || "Unassigned"}
                          </strong>
                          <small className="muted">
                            {teacher?.employeeId || "Assign teacher"}
                          </small>
                        </div>
                      </td>
                      {!fixedExamId && (
                        <td data-label="Examination">{exam?.name}</td>
                      )}
                      <td data-label="Class">{item.classLabel}</td>
                      <td data-label="Subject">{subject?.name || r.subjectId}</td>
                      <td data-label="Progress">
                        <div style={{ minWidth: 110 }}>
                          <small>
                            {summary.enteredCount}/{summary.totalStudents}{" "}
                            ({summary.completionPercentage}%) ·{" "}
                            {summary.pendingCount} pending
                          </small>
                          <ProgressBar value={summary.completionPercentage} />
                        </div>
                      </td>
                      <td data-label="Timestamps">
                        <small>
                          Upd:{" "}
                          {r.lastUpdatedAt
                            ? displayDate(r.lastUpdatedAt)
                            : "—"}
                        </small>
                        <small className="muted">
                          Sub:{" "}
                          {r.submittedAt ? displayDate(r.submittedAt) : "—"}
                        </small>
                      </td>
                      <td data-label="Deadline">
                        {displayDate(r.deadline || exam.marksEntryDeadline)}
                        {summary.isOverdue && (
                          <StatusBadge tone="red">Overdue</StatusBadge>
                        )}
                      </td>
                      <td data-label="Status">
                        <StatusBadge>{r.status}</StatusBadge>
                      </td>
                      <td data-label="Actions">
                        <div className="actions">
                          <Button
                            onClick={() => onOpenMarksEditor(item)}
                            icon={Edit3}
                          >
                            {r.status === "Not Started"
                              ? "Enter marks"
                              : summary.pendingCount > 0
                                ? "Enter pending"
                                : "View / Edit"}
                          </Button>
                          {r.status === "Submitted" && (
                            <>
                              <Button
                                kind="primary"
                                icon={CheckCircle2}
                                onClick={() => {
                                  setRemarks("Verified and approved.");
                                  setModalAction({ type: "Approve", item });
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                icon={RotateCcw}
                                onClick={() => {
                                  setRemarks("");
                                  setModalAction({ type: "Return", item });
                                }}
                              >
                                Return
                              </Button>
                            </>
                          )}
                          {["Approved", "Locked"].includes(r.status) && (
                            <Button
                              icon={Unlock}
                              onClick={() => {
                                setRemarks("");
                                setModalAction({ type: "Reopen", item });
                              }}
                            >
                              Reopen
                            </Button>
                          )}
                          <Button
                            icon={UserCog}
                            onClick={() => {
                              setRemarks("");
                              setNewTeacherId(r.responsibleTeacherId || "");
                              setModalAction({ type: "Reassign", item });
                            }}
                          >
                            Teacher
                          </Button>
                          {r.responsibleTeacherId &&
                            r.responsibleTeacherId !== "admin-self" &&
                            !["Approved", "Locked"].includes(r.status) && (
                              <Button
                                icon={BellRing}
                                onClick={() => {
                                  setRemarks("");
                                  setModalAction({ type: "Reminder", item });
                                }}
                              >
                                Remind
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
        )}
      </Panel>

      {modalAction && (
        <Modal
          title={
            modalAction.type === "Approve"
              ? "Approve marks submission"
              : modalAction.type === "Return"
                ? "Return marks for correction"
                : modalAction.type === "Reopen"
                  ? "Reopen marks entry"
                  : modalAction.type === "Reassign"
                    ? "Change responsible teacher"
                    : "Send in-app reminder"
          }
          onClose={() => setModalAction(null)}
        >
          <p className="muted" style={{ marginBottom: 12 }}>
            {modalAction.item.exam?.name} · {modalAction.item.classLabel} ·{" "}
            {modalAction.item.subject?.name}
          </p>
          <form onSubmit={handleModalSubmit}>
            {modalAction.type === "Reassign" && (
              <Field label="Responsible teacher">
                <select
                  required
                  value={newTeacherId}
                  onChange={(e) => setNewTeacherId(e.target.value)}
                >
                  <option value="">Choose teacher</option>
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
            )}
            <Field
              label={
                modalAction.type === "Reminder"
                  ? "Reminder message (optional)"
                  : modalAction.type === "Approve"
                    ? "Verification note (optional)"
                    : "Reason / remarks (required)"
              }
            >
              <textarea
                rows="3"
                required={["Return", "Reopen", "Reassign"].includes(
                  modalAction.type,
                )}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter remarks..."
              />
            </Field>
            <div className="actions end" style={{ marginTop: 14 }}>
              <Button onClick={() => setModalAction(null)}>Cancel</Button>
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

function ResponsibilityRowActions({ item, onOpenMarksEditor, onAction }) {
  const { responsibility: r, exam, subject, summary } = item;
  return (
    <div className="admin-line">
      <div>
        <b>
          {exam?.name} · {item.classLabel} · {subject?.name}
        </b>
        <small>
          {summary.enteredCount}/{summary.totalStudents} entered (
          {summary.completionPercentage}%) · Due{" "}
          {displayDate(r.deadline || exam.marksEntryDeadline)}
        </small>
      </div>
      <div className="actions">
        {summary.isOverdue && (
          <StatusBadge tone="red">
            <AlertTriangle size={11} /> Overdue
          </StatusBadge>
        )}
        <StatusBadge>{r.status}</StatusBadge>
        <Button onClick={() => onOpenMarksEditor(item)}>
          {r.status === "Not Started" ? "Enter marks" : "Edit / View"}
        </Button>
        {r.status === "Submitted" && (
          <>
            <Button kind="primary" onClick={() => onAction("Approve")}>
              Approve
            </Button>
            <Button onClick={() => onAction("Return")}>Return</Button>
          </>
        )}
        {["Approved", "Locked"].includes(r.status) && (
          <Button onClick={() => onAction("Reopen")}>Reopen</Button>
        )}
      </div>
    </div>
  );
}
