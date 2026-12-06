import { Results } from "./AcademicViews.jsx";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Modal,
  Field,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
import {
  archiveRecord,
  manageAccount,
  review,
  correctAttendance,
  approvals,
  approvalTypes,
  recordExport,
  assignMany,
  updateAccount,
  provisionAccount,
  publishResults,
  correctMark,
} from "../../shared/services/adminService.js";
import {
  CLERK_PERMISSION_LABELS,
  DEFAULT_CLERK_PERMISSIONS,
} from "../../shared/constants/permissions.js";
import {
  recordLabel,
  collections,
  createLabels,
  roleFor,
  classLabel,
  permissionOptions,
  teachingPermissions,
} from "../catalog.js";
import { formatValue } from "./Forms.jsx";
import { StudentPhotoManager } from "../../shared/components/StudentPhotoManager.jsx";
import { StudentAccountManagementPanel } from "../../shared/components/StudentAccountManagementPanel.jsx";
import { downloadPdfDocument } from "../../shared/utils/exportUtils.js";

const friendly = (s) =>
  s.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (v) => v.toUpperCase());
const hidden = new Set([
  "id",
  "photo",
  "verifier",
  "salt",
  "readBy",
  "revision",
  "academicSessionId",
  "isSimulated",
  "recoveryEmailVerified",
]);
export function Details({ db, row }) {
  return (
    <dl className="admin-details">
      {Object.entries(row)
        .filter(([k, v]) => !hidden.has(k) && v !== "" && v != null)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{friendly(k)}</dt>
            <dd>{formatValue(db, k, v)}</dd>
          </div>
        ))}
    </dl>
  );
}
const teacherTabs = {
  Overview: null,
  "Personal information": "profile",
  "Assigned classes": "teacherAssignments",
  "Assigned subjects": "subjects",
  Timetable: "timetables",
  Attendance: "staffAttendance",
  "Syllabus progress": "syllabusTopics",
  Homework: "homework",
  Examinations: "examinations",
  "Lesson plans": "lessonPlans",
  "Assigned tasks": "tasks",
  "Leave history": "leaveApplications",
  "Salary records": "payrollRecords",
  "Professional reviews": "teacherReviews",
  "Account settings": "users",
  "Activity history": "auditLogs",
};
const studentTabs = {
  Overview: null,
  "Enrolment history": "studentEnrollments",
  Attendance: "attendance",
  Homework: "homeworkSubmissions",
  "Exam results": "studentMarks",
  "Account settings": "users",
  "Activity history": "auditLogs",
};
export function RecordDetail({ db, page, row, onClose, onEdit, onAction }) {
  const key = row.source || collections[page],
    person = roleFor[page],
    account = db.users.find((u) => u.profileId === row.id),
    [tab, setTab] = useState("Overview"),
    tabs =
      page === "teachers"
        ? teacherTabs
        : page === "students"
          ? studentTabs
          : null;
  const pending =
    approvalTypes[key] &&
    approvals(db).some((r) => r.id === row.id && r.source === key);
  const sub = tabs?.[tab];
  let linked = [];
  if (sub === "subjects")
    linked = db.subjects.filter((s) =>
      db.teacherAssignments.some(
        (a) => a.teacherId === row.id && a.subjectId === s.id,
      ),
    );
  else if (sub === "auditLogs")
    linked = db.auditLogs.filter(
      (a) =>
        a.entityId === row.id ||
        a.actingTeacherId === row.id ||
        a.updated?.teacherId === row.id ||
        a.updated?.studentId === row.id,
    );
  else if (sub === "attendance" && person === "student")
    linked = db.attendance
      .filter((r) => r.marks[row.id])
      .map((r) => ({ ...r, marks: { [row.id]: r.marks[row.id] } }));
  else if (sub && sub !== "profile")
    linked = db[sub].filter((r) =>
      [r.teacherId, r.studentId, r.profileId].includes(row.id),
    );
  const canEdit = createLabels[page] && row.status !== "Archived";
  return (
    <Modal
      title={recordLabel(db, key, row)}
      onClose={onClose}
      variant="admin-detail"
    >
      <div className="actions">
        {row.status && <StatusBadge>{row.status}</StatusBadge>}
        {canEdit && <Button onClick={onEdit}>Edit record</Button>}
        {page === "teachers" && (
          <Link className="btn" to={"/admin/portal-access?teacher=" + row.id}>
            Open Teacher Portal
          </Link>
        )}
        {pending && (
          <Button kind="primary" onClick={() => onAction("review")}>
            Review submission
          </Button>
        )}
        {["attendance", "staffAttendance"].includes(key) && (
          <Button onClick={() => onAction("correct")}>
            Correct attendance
          </Button>
        )}
        {person && !account && (
          <Button onClick={() => onAction("provision")}>
            Create login account
          </Button>
        )}
        {key === "studentMarks" && (
          <Button onClick={() => onAction("marks")}>Correct marks</Button>
        )}
        {key === "examinations" &&
          db.marksSubmissions.some(
            (s) => s.examId === row.id && s.status === "Approved",
          ) &&
          !row.publishedAt && (
            <Button onClick={() => onAction("publish")}>Publish results</Button>
          )}
        {(key === "users" || account) && (
          <>
            {row.role !== "admin" && (
              <Button onClick={() => onAction("account")}>
                Manage account
              </Button>
            )}
            {row.role !== "admin" && (
              <Button onClick={() => onAction("reset")}>
                Reset credentials
              </Button>
            )}
          </>
        )}
        {canEdit && (
          <Button onClick={() => onAction("archive")}>Archive</Button>
        )}
        {page === "students" && (
          <Button
            onClick={async () => {
              await recordExport("students", 1, "ID card");
              downloadPdfDocument("student-id.pdf", {
                title: "Mother Teresa Academy",
                subtitle: "Student identification",
                watermark: "MOTHER TERESA ACADEMY",
                lines: [
                  row.name,
                  row.studentId ? `Student ID: ${row.studentId}` : "",
                  row.admission,
                  classLabel(db, row.classId),
                  "Roll " + row.roll,
                ].filter(Boolean),
              });
            }}
          >
            Student ID card
          </Button>
        )}
      </div>
      {tabs && (
        <label className="field">
          <span>Detail section</span>
          <select value={tab} onChange={(e) => setTab(e.target.value)}>
            {Object.keys(tabs).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {key === "students" && (!sub || sub === "profile") && (
        <div style={{ margin: "12px 0", display: "grid", gap: 12 }}>
          <StudentPhotoManager student={row} />
        </div>
      )}
      {!sub || sub === "profile" ? (
        <>
          <Details {...{ db, row }} />
          {key === "students" && (
            <div style={{ marginTop: 14 }}>
              <StudentAccountManagementPanel
                db={db}
                student={row}
                isAdmin
                canManageAccounts
                canResetPassword
                canCreate
              />
            </div>
          )}
        </>
      ) : key === "students" && sub === "users" ? (
        <StudentAccountManagementPanel
          db={db}
          student={row}
          isAdmin
          canManageAccounts
          canResetPassword
          canCreate
        />
      ) : linked.length ? (
        linked.map((r) => (
          <details className="record-fold" key={r.id}>
            <summary>{recordLabel(db, sub, r)}</summary>
            <Details db={db} row={r} />
          </details>
        ))
      ) : (
        <p className="muted">No records in this section.</p>
      )}
      {key === "students" && <Results db={db} student={row} />}
      {key === "examinations" && (
        <>
          <Results db={db} exam={row} />
          <h3>Assessment components</h3>
          {db.assessmentComponents
            .filter((c) => c.examId === row.id)
            .map((c) => (
              <p key={c.id}>
                {c.name} · {c.maxMarks} marks
              </p>
            ))}
        </>
      )}
      {key === "notices" && (
        <p>
          {
            db.noticeAcknowledgements.filter((a) => a.noticeId === row.id)
              .length
          }{" "}
          acknowledgements
        </p>
      )}
      {key === "tasks" &&
        db.taskSubmissions
          .filter((s) => s.taskId === row.id)
          .map((s) => (
            <div className="callout" key={s.id}>
              {s.completionNotes}
            </div>
          ))}
      {key === "marksSubmissions" && (
        <details className="record-fold">
          <summary>Submitted student marks</summary>
          {db.studentMarks
            .filter((m) => m.examId === row.examId)
            .map((m) => (
              <div className="admin-line" key={m.id}>
                {formatValue(db, "studentId", m.studentId)}
                <strong>
                  {m.examStatus === "Present"
                    ? Object.values(m.scores).join(" / ")
                    : m.examStatus}
                </strong>
              </div>
            ))}
        </details>
      )}
      {key !== "auditLogs" && (
        <details className="record-fold">
          <summary>Record history</summary>
          {db.auditLogs
            .filter((a) => a.entityId === row.id)
            .map((a) => (
              <p key={a.id}>
                {new Date(a.timestamp).toLocaleString()} · {a.action} ·{" "}
                {a.reason}
              </p>
            ))}
          {!db.auditLogs.some((a) => a.entityId === row.id) && (
            <p>No recorded changes.</p>
          )}
        </details>
      )}
    </Modal>
  );
}
export function ActionDialog({ db, page, row, action, onClose, onSaved }) {
  const type = row.source || collections[page],
    u = type === "users" ? row : db.users.find((u) => u.profileId === row.id);
  const [reason, setReason] = useState(""),
    [decision, setDecision] = useState("Approve"),
    [status, setStatus] = useState(action === "account" ? u.status : "Present"),
    [student, setStudent] = useState(Object.keys(row.marks || {})[0] || ""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState(u?.role),
    [scores, setScores] = useState(row.scores || {}),
    [permissions, setPermissions] = useState(u?.permissions || []),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [times, setTimes] = useState({}),
    { notify } = useToast();
  const staff =
    type === "staffAttendance" || type === "staffAttendanceCorrectionRequests";
  const titles = {
    review: "Review submission",
    archive: "Archive record",
    correct: "Correct attendance",
    account: "Manage account",
    reset: "Reset account credentials",
    provision: "Create login account",
    publish: "Publish approved results",
    marks: "Correct examination marks",
  };
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let result;
      if (action === "archive") await archiveRecord(type, row.id, reason);
      if (action === "review")
        await review(type, row.id, decision, reason, { status, ...times });
      if (action === "correct")
        await correctAttendance(
          type,
          row.id,
          { status, studentId: student, ...times },
          reason,
        );
      if (action === "reset")
        result = await manageAccount(u.id, "reset", password, reason);
      if (action === "account")
        await updateAccount(u.id, { permissions, status, role }, reason);
      if (action === "provision")
        result = await provisionAccount(
          roleFor[page],
          row.id,
          { temporaryPassword: password },
          reason,
        );
      if (action === "publish") await publishResults(row.id, reason);
      if (action === "marks") await correctMark(row.id, scores, reason);
      notify("Changes saved");
      onSaved(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={titles[action]} onClose={onClose}>
      <p>{recordLabel(db, type, row)}</p>
      <form onSubmit={submit}>
        {action === "review" &&
          type === "leaveApplications" &&
          row.teacherId &&
          decision === "Approve" &&
          row.status !== "Cancellation Requested" && (
            <Field label="Substitute teacher (optional)">
              <select
                value={times.substituteId || ""}
                onChange={(e) =>
                  setTimes({ ...times, substituteId: e.target.value })
                }
              >
                <option value="">No substitute assigned</option>
                {db.teachers
                  .filter(
                    (t) => t.id !== row.teacherId && t.status !== "Archived",
                  )
                  .map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
        {action === "review" && (
          <>
            <p className="muted">
              {row.completionNotes ||
                row.content ||
                row.reason ||
                row.proposedCorrection ||
                row.description}
            </p>
            <Field label="Decision">
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                {["Approve", "Reject", "Request changes"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
          </>
        )}
        {action === "correct" && type === "attendance" && (
          <Field label="Student">
            <select
              value={student}
              onChange={(e) => setStudent(e.target.value)}
            >
              {Object.keys(row.marks).map((id) => (
                <option key={id} value={id}>
                  {formatValue(db, "studentId", id)} · {row.marks[id]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(action === "correct" ||
          (staff && decision === "Approve" && action === "review")) && (
          <>
            <Field label="Corrected status">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {(staff
                  ? [
                      "Present",
                      "Late",
                      "Absent",
                      "Half Day",
                      "On Leave",
                      "Holiday",
                    ]
                  : ["Present", "Absent", "Late"]
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            {staff &&
              ["checkInTime", "checkOutTime"].map((k) => (
                <Field key={k} label={friendly(k)}>
                  <input
                    type="time"
                    value={times[k] || ""}
                    onChange={(e) =>
                      setTimes({ ...times, [k]: e.target.value })
                    }
                  />
                </Field>
              ))}
          </>
        )}
        {action === "marks" &&
          db.assessmentComponents
            .filter((c) => c.examId === row.examId)
            .map((c) => (
              <Field key={c.id} label={c.name + " (max " + c.maxMarks + ")"}>
                <input
                  type="number"
                  min="0"
                  max={c.maxMarks}
                  required
                  value={scores[c.id] ?? ""}
                  onChange={(e) =>
                    setScores({ ...scores, [c.id]: e.target.value })
                  }
                />
              </Field>
            ))}
        {["reset", "provision"].includes(action) && (
          <Field label="New temporary password (auto-generated if blank)">
            <input
              type="password"
              minLength="8"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        {action === "account" && (
          <>
            <Field label="Account status">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </Field>
            {["teacher", "clerk"].includes(u.role) && (
              <Field label="Staff role">
                <select
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    setPermissions(
                      e.target.value === "teacher" ? teachingPermissions : [],
                    );
                  }}
                >
                  <option>teacher</option>
                  <option>clerk</option>
                </select>
              </Field>
            )}
            <h3>Module permissions</h3>
            {role === "clerk" && (
              <div className="actions" style={{ marginBottom: 8 }}>
                <Button
                  type="button"
                  onClick={() => setPermissions([...DEFAULT_CLERK_PERMISSIONS])}
                >
                  Default clerk set
                </Button>
                <Button
                  type="button"
                  onClick={() => setPermissions([...permissionOptions])}
                >
                  Select all
                </Button>
                <Button type="button" onClick={() => setPermissions([])}>
                  Clear
                </Button>
              </div>
            )}
            <div className="permission-grid">
              {(role === "teacher"
                ? teachingPermissions
                : permissionOptions
              ).map((p) => (
                <label className="check-label" key={p} title={p}>
                  <input
                    type="checkbox"
                    checked={permissions.includes(p)}
                    onChange={(e) =>
                      setPermissions(
                        e.target.checked
                          ? [...permissions, p]
                          : permissions.filter((x) => x !== p),
                      )
                    }
                  />
                  {role === "teacher" ? p : CLERK_PERMISSION_LABELS[p] || p}
                </label>
              ))}
            </div>
          </>
        )}
        <Field
          label={action === "review" ? "Review remarks" : "Reason for change"}
        >
          <textarea
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Confirm"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
export function AllocationBatch({ db, onClose }) {
  const [teacher, setTeacher] = useState(""),
    [subject, setSubject] = useState(""),
    [ids, setIds] = useState([]),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    { notify } = useToast();
  return (
    <Modal title="Assign multiple classes" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await assignMany({
              type: "teacherAssignments",
              items: ids.map((classId) => ({
                teacherId: teacher,
                classId,
                subjectId: subject,
                assignmentType: "Subject Teacher",
              })),
            });
            notify("Class allocations saved");
            onClose();
          } catch (ex) {
            setErr(ex.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Teacher">
          <select
            required
            value={teacher}
            onChange={(e) => setTeacher(e.target.value)}
          >
            <option value="">Select teacher</option>
            {db.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subject">
          <select
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          >
            <option value="">Select subject</option>
            {db.subjects.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        {db.classes
          .filter(
            (c) => c.sessionId === db.sessionId && c.status !== "Archived",
          )
          .map((c) => (
            <label key={c.id} className="check-label">
              <input
                type="checkbox"
                checked={ids.includes(c.id)}
                onChange={(e) =>
                  setIds(
                    e.target.checked
                      ? [...ids, c.id]
                      : ids.filter((i) => i !== c.id),
                  )
                }
              />
              {classLabel(db, c.id)}
            </label>
          ))}
        {err && <p className="error">{err}</p>}
        <Button kind="primary" type="submit" disabled={busy || !ids.length}>
          Confirm allocations
        </Button>
      </form>
    </Modal>
  );
}
