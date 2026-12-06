import { useState } from "react";
import {
  Button,
  Field,
  Panel,
  Modal,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { today, days } from "../../shared/utils/dates.js";
import { classLabel } from "../catalog.js";
import {
  endAllocations,
  recordExport,
} from "../../shared/services/adminService.js";
import {
  evaluateStudentExamMark,
  resolveGradingScheme,
} from "../../teacher-portal/utils/gradingUtils.js";
import { downloadPdfDocument } from "../../shared/utils/exportUtils.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { effective } from "../../shared/database/teacherWorkspace.js";
export function WeekGrid({ db, rows, onPick }) {
  const [day, setDay] = useState(
    new Date(today() + "T12:00:00Z").getUTCDay() || 1,
  );
  const active = rows.filter((r) => r.status !== "Archived");
  const periods = [...new Set(active.map((r) => r.start))].sort(),
    key = (r) => (r.classId ? classLabel(db, r.classId) : r.label || r.kind);
  return (
    <Panel title="Weekly timetable">
      <div className="admin-week-grid">
        {periods.length ? (
          <table>
            <thead>
              <tr>
                <th>Start</th>
                {days.slice(1).map((d) => (
                  <th key={d}>{d.slice(0, 3)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map((time) => (
                <tr key={time}>
                  <th>{time}</th>
                  {days.slice(1).map((d, i) => (
                    <td key={d}>
                      {active
                        .filter((r) => r.start === time && r.day === i + 1)
                        .map((r) => (
                          <button key={r.id} onClick={() => onPick(r)}>
                            <strong>{key(r)}</strong>
                            <small>
                              {r.start}–{r.end}
                            </small>
                          </button>
                        ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="padded">No periods match this view.</p>
        )}
      </div>
      <div className="week-mobile padded">
        <Field label="Schedule day">
          <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {days.slice(1).map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        {active
          .filter((r) => r.day === day)
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((r) => (
            <button className="admin-line" key={r.id} onClick={() => onPick(r)}>
              {key(r)}{" "}
              <b>
                {r.start}–{r.end}
              </b>
            </button>
          ))}
        {!active.some((r) => r.day === day) && <p>No periods scheduled.</p>}
      </div>
    </Panel>
  );
}
export function AllocationCoverage({ db, sessionId }) {
  const [show, setShow] = useState(false),
    [ids, setIds] = useState([]),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    { notify } = useToast();
  const rows = db.teacherAssignments.filter(
    (r) => r.sessionId === sessionId && effective(r),
  );
  const classes = db.classes.filter(
    (c) => c.sessionId === sessionId && c.status !== "Archived",
  );
  const missingClasses = classes.filter(
      (c) => !rows.some((a) => a.classId === c.id),
    ),
    missingSubjects = db.subjects.filter(
      (s) => s.status !== "Archived" && !rows.some((a) => a.subjectId === s.id),
    );
  return (
    <details className="panel admin-expand">
      <summary>Allocation coverage and workload</summary>
      <div className="padded">
        <p>
          Unassigned classes ·{" "}
          {missingClasses.map((c) => classLabel(db, c.id)).join(", ") || "None"}
        </p>
        <p>
          Unassigned subjects ·{" "}
          {missingSubjects.map((s) => s.name).join(", ") || "None"}
        </p>
        {db.teachers.map((t) => (
          <div className="admin-line" key={t.id}>
            {t.name}
            <b>{rows.filter((r) => r.teacherId === t.id).length} allocations</b>
          </div>
        ))}
        <Button onClick={() => setShow(true)}>End multiple allocations</Button>
      </div>
      {show && (
        <Modal title="End teaching allocations" onClose={() => setShow(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await endAllocations(ids, reason);
                notify("Allocations ended");
                setShow(false);
                setIds([]);
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            {rows.map((r) => (
              <label key={r.id} className="check-label">
                <input
                  type="checkbox"
                  checked={ids.includes(r.id)}
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? [...ids, r.id]
                        : ids.filter((id) => id !== r.id),
                    )
                  }
                />
                {db.teachers.find((t) => t.id === r.teacherId)?.name} ·{" "}
                {classLabel(db, r.classId)} ·{" "}
                {db.subjects.find((s) => s.id === r.subjectId)?.name}
              </label>
            ))}
            <Field label="Reason for ending allocations">
              <textarea
                value={reason}
                required
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={!ids.length}>
              Confirm removal
            </Button>
          </form>
        </Modal>
      )}
    </details>
  );
}
export function AttendanceSummary({ db, sessionId }) {
  const [date, setDate] = useState(today()),
    [classId, setClassId] = useState("");
  const classes = db.classes.filter(
    (c) =>
      c.sessionId === sessionId &&
      c.status !== "Archived" &&
      (!classId || c.id === classId),
  );
  const rows = db.attendance.filter(
      (r) =>
        r.date === date &&
        r.status === "Submitted" &&
        classes.some((c) => c.id === r.classId),
    ),
    absent = rows.flatMap((r) =>
      Object.entries(r.marks)
        .filter(([, v]) => v === "Absent")
        .map(([id]) => db.students.find((s) => s.id === id)?.name || id),
    ),
    pending = classes.filter((c) => !rows.some((r) => r.classId === c.id)),
    marks = rows.flatMap((r) => Object.values(r.marks));
  return (
    <details className="panel admin-expand">
      <summary>Daily attendance summary</summary>
      <div className="padded form-grid">
        <Field label="Register date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label="Summary class">
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">All classes</option>
            {db.classes
              .filter((c) => c.sessionId === sessionId)
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {classLabel(db, c.id)}
                </option>
              ))}
          </select>
        </Field>
        <p>
          Attendance ·{" "}
          {marks.length
            ? Math.round(
                (100 * marks.filter((m) => m !== "Absent").length) /
                  marks.length,
              ) + "%"
            : "Awaiting registers"}
        </p>
        <p>
          Pending registers ·{" "}
          {pending.map((c) => classLabel(db, c.id)).join(", ") || "None"}
        </p>
        <p className="span2">
          Absent students · {absent.join(", ") || "None recorded"}
        </p>
      </div>
    </details>
  );
}
export function Results({ db, exam, student }) {
  const rows = db.studentMarks
    .filter(
      (m) =>
        (!exam || m.examId === exam.id) &&
        (!student || m.studentId === student.id),
    )
    .map((m) => {
      const e = db.examinations.find((r) => r.id === m.examId),
        s = db.students.find((r) => r.id === m.studentId);
      if (!e) return null;
      const state =
        db.marksSubmissions.find((r) => r.examId === e.id)?.status || "Draft";
      const result = evaluateStudentExamMark({
        exam: e,
        markRecord: m,
        components: db.assessmentComponents.filter((c) => c.examId === e.id),
        scheme: resolveGradingScheme(db, e.gradingSchemeId),
      });
      return {
        record: m.id,
        name: student ? e.name : s?.name || m.studentId,
        state,
        result,
        exam: e.name,
      };
    })
    .filter(Boolean);
  const [selected, setSelected] = useState(""),
    view = rows.filter((r) => !selected || r.record === selected),
    { notify } = useToast();
  return (
    <details className="record-fold">
      <summary>
        {student ? "Student report card" : "Class results and report cards"}
      </summary>
      {!rows.length ? (
        <p>No marks recorded.</p>
      ) : (
        <div className="padded">
          <Field label="Result selection">
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">All results</option>
              {rows.map((r) => (
                <option value={r.record} key={r.record}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          {view.map((r) => (
            <div key={r.record} className="admin-line">
              <span>
                {r.name}
                <small>
                  {r.result.total ?? "—"} / {r.result.maxMarks} ·{" "}
                  {r.result.grade}
                </small>
              </span>
              <StatusBadge>{r.state}</StatusBadge>
            </div>
          ))}
          <Button
            onClick={async () => {
              try {
                const approved = view.filter((r) => r.state === "Approved");
                if (!approved.length)
                  throw Error(
                    "Approve the marks before generating report cards.",
                  );
                await recordExport(
                  "studentMarks",
                  approved.length,
                  "Report card PDF",
                );
                downloadPdfDocument("report-card.pdf", {
                  title: "School report card",
                  subtitle:
                    (student?.name || exam?.name) + " · Mother Teresa Academy",
                  watermark: "OFFICIAL REPORT CARD",
                  lines: approved.flatMap((r) => [
                    r.name,
                    r.exam,
                    "Result: " +
                      (r.result.total ?? r.result.examStatus) +
                      " / " +
                      r.result.maxMarks +
                      "    Grade: " +
                      r.result.grade,
                    " ",
                  ]),
                });
              } catch (e) {
                notify(e.message, true);
              }
            }}
          >
            Download approved report card
          </Button>
        </div>
      )}
    </details>
  );
}
