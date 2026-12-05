import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  X,
  Clock3,
  CheckCheck,
  RotateCcw,
  Save,
  Send,
  LockKeyhole,
  ClipboardCheck,
} from "lucide-react";
import {
  PageHeader,
  Panel,
  Button,
  Field,
  SelectInput,
  DatePicker,
  SearchBar,
  StudentAvatar,
  StatusBadge,
  EmptyState,
  ConfirmDialog,
  Modal,
  DataTable,
} from "../../shared/components/ui/index.jsx";
import { isDate, today, displayDate } from "../../shared/utils/dates.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import { attendanceService } from "../services/attendanceService.js";
import {
  roster,
  classInfo,
  statuses,
  attendanceStats,
  pct,
} from "../utils/records.js";

const icons = [Check, X, Clock3];

function Register({ classId, date }) {
  const { db, run } = useTeacherPortal(),
    students = roster(db, classId),
    id = classId + "_" + date,
    rec = db.attendance.find((r) => r.id === id),
    requests = db.attendanceCorrectionRequests.filter((r) => r.recordId === id);
  const [local, setLocal] = useState(null),
    [q, setQ] = useState(""),
    [dialog, setDialog] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const approved = requests.some((r) => r.status === "Approved"),
    locked = rec?.status === "Submitted" && !approved,
    marks = locked ? rec.marks : (local ?? rec?.marks ?? {});
  const counts = statuses.map(
      (value) => students.filter((s) => marks[s.id] === value).length,
    ),
    unmarked = students.length - counts.reduce((a, b) => a + b, 0);
  const results = students.filter((s) =>
    (s.name + " " + s.roll).toLowerCase().includes(q.toLowerCase()),
  );
  async function save(submit) {
    setBusy(true);
    if (
      await run(
        attendanceService.save(classId, date, marks, submit),
        submit ? "Attendance submitted" : "Attendance draft saved",
      )
    ) {
      setLocal(null);
      setDialog("");
    }
    setBusy(false);
  }
  return (
    <>
      <div className="count-bar">
        {[
          ["Total students", students.length],
          ...statuses.map((s, i) => [s, counts[i]]),
          ["Unmarked", unmarked],
        ].map(([s, n]) => (
          <div key={s}>
            <strong>{n}</strong>
            <span>{s}</span>
          </div>
        ))}
      </div>
      {locked && (
        <div className="callout actions between">
          <span>
            <LockKeyhole size={16} /> Submitted register · read-only
          </span>
          {requests.some((r) => r.status === "Pending") ? (
            <StatusBadge>Pending</StatusBadge>
          ) : (
            <Button onClick={() => setDialog("correct")}>
              Request correction
            </Button>
          )}
        </div>
      )}
      {rec?.reviewRemarks && <p className="callout">Administrative correction · {rec.reviewRemarks}</p>}
      {requests.filter(r=>r.reviewRemarks).map(r=><p className="callout" key={r.id}>{r.status} · {r.reviewRemarks}</p>)}
      {approved && (
        <div className="callout">
          Correction approved. Update the register and submit your changes.
        </div>
      )}
      <Panel
        title="Class register"
        icon={ClipboardCheck}
        action={<StatusBadge>{rec?.status || "Unmarked"}</StatusBadge>}
      >
        <div className="filters inset">
          <SearchBar value={q} onChange={setQ} placeholder="Search students" />
          {!locked && (
            <>
              <Button
                icon={CheckCheck}
                onClick={() =>
                  setLocal(
                    Object.fromEntries(students.map((s) => [s.id, "Present"])),
                  )
                }
              >
                Mark all present
              </Button>
              <Button icon={RotateCcw} onClick={() => setDialog("reset")}>
                Reset
              </Button>
            </>
          )}
        </div>
        {results.length ? (
          results.map((s) => (
            <div className="register-row" key={s.id}>
              <div className="student-name">
                <StudentAvatar name={s.name} index={s.roll} />
                <span>
                  <strong>{s.name}</strong>
                  <small>
                    Roll {String(s.roll).padStart(2, "0")} ·{" "}
                    <span
                      className={
                        attendanceStats(db, classId, s.id) < 75 ? "low" : ""
                      }
                    >
                      {pct(attendanceStats(db, classId, s.id))} attendance
                    </span>
                  </small>
                </span>
              </div>
              {locked ? (
                <StatusBadge>{marks[s.id]}</StatusBadge>
              ) : (
                <div
                  className="mark-options"
                  role="group"
                  aria-label={"Attendance for " + s.name}
                >
                  {statuses.map((v, i) => {
                    const Icon = icons[i];
                    return (
                      <button
                        className={v.toLowerCase()}
                        key={v}
                        aria-pressed={marks[s.id] === v}
                        onClick={() => setLocal({ ...marks, [s.id]: v })}
                      >
                        <Icon size={15} />
                        {v}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))
        ) : (
          <EmptyState />
        )}
      </Panel>
      {!locked && (
        <div className="submit-bar">
          <small>
            {unmarked
              ? unmarked + " students unmarked"
              : "Every student marked"}
          </small>
          {!approved && (
            <Button icon={Save} disabled={busy} onClick={() => save(false)}>
              Save draft
            </Button>
          )}
          <Button
            kind="primary"
            icon={Send}
            disabled={busy || unmarked > 0}
            onClick={() => setDialog("submit")}
          >
            Submit attendance
          </Button>
        </div>
      )}
      {dialog === "submit" && (
        <ConfirmDialog
          title="Submit this register?"
          label="Confirm submission"
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={() => save(true)}
        >
          <p>
            {classInfo(db, classId).label} · {displayDate(date)}
          </p>
          <p>
            {counts[0]} present, {counts[1]} absent and {counts[2]} late.
            Further changes require an approved correction.
          </p>
        </ConfirmDialog>
      )}
      {dialog === "reset" && (
        <ConfirmDialog
          title="Reset attendance marks?"
          label="Reset marks"
          onClose={() => setDialog("")}
          onConfirm={() => {
            setLocal({});
            setDialog("");
          }}
        >
          <p>
            Clear all marks in this register. Save a draft to keep the reset.
          </p>
        </ConfirmDialog>
      )}
      {dialog === "correct" && (
        <Modal
          title="Request an attendance correction"
          onClose={() => setDialog("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  attendanceService.request(id, reason),
                  "Correction requested",
                )
              )
                setDialog("");
              setBusy(false);
            }}
          >
            <Field label="What needs to change?">
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Identify the student and explain the correction."
              />
            </Field>
            <p className="muted">
              Requests stay pending until a school approver reviews them.
            </p>
            <Button type="submit" kind="primary" disabled={busy}>
              Send request
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

function History({ open }) {
  const { db } = useTeacherPortal(),
    [month, setMonth] = useState(today().slice(0, 7)),
    [c, setC] = useState(""),
    [status, setStatus] = useState("");
  const records = db.attendance
    .filter(
      (r) =>
        (!c || r.classId === c) &&
        r.date.startsWith(month) &&
        (!status || r.status === status),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const marked = records
      .filter((r) => r.status === "Submitted")
      .flatMap((r) => Object.values(r.marks)),
    present = marked.filter((m) => m !== "Absent").length;
  return (
    <>
      <div className="filters">
        <Field label="History month">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </Field>
        <Field label="Class">
          <SelectInput
            label="History class"
            value={c}
            onChange={setC}
            options={[
              ["", "All classes"],
              ...db.classes.map((x) => [x.id, classInfo(db, x.id).label]),
            ]}
          />
        </Field>
        <Field label="Register status">
          <SelectInput
            label="History status"
            value={status}
            onChange={setStatus}
            options={[["", "All statuses"], "Submitted", "Draft"]}
          />
        </Field>
      </div>
      <div className="info-strip">
        <div>
          {records.filter((r) => r.status === "Submitted").length} submitted
          registers
        </div>
        <div>
          {marked.length
            ? pct(Math.round((100 * present) / marked.length))
            : "—"}{" "}
          student attendance
        </div>
        <div>{marked.length - present} absences</div>
      </div>
      <Panel title="Attendance history">
        {records.length ? (
          <DataTable
            headings={[
              "Class",
              "Date",
              "Present / absent / late",
              "Status",
              "Register",
            ]}
          >
            {records.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{classInfo(db, r.classId).label}</b>
                </td>
                <td data-label="Date">{displayDate(r.date)}</td>
                <td data-label="Present / absent / late">
                  {statuses
                    .map(
                      (v) =>
                        Object.values(r.marks).filter((m) => m === v).length,
                    )
                    .join(" / ")}
                </td>
                <td data-label="Status">
                  <StatusBadge>{r.status}</StatusBadge>
                </td>
                <td>
                  <button
                    className="text-btn"
                    onClick={() => open(r.classId, r.date)}
                  >
                    Open register
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        ) : (
          <EmptyState
            title="No registers for this selection"
            detail="Try another month or class."
          />
        )}
      </Panel>
    </>
  );
}

export default function Attendance() {
  const { db } = useTeacherPortal(),
    [params] = useSearchParams(),
    loc = useLocation(),
    navigate = useNavigate();
  const tab = loc.pathname.endsWith("/history") ? "history" : "mark";
  const initial =
    db.classes.find((c) => c.id === params.get("class")) ||
    db.classes.find(
      (c) =>
        !db.attendance.some(
          (r) =>
            r.classId === c.id &&
            r.date === today() &&
            r.status === "Submitted",
        ),
    ) ||
    db.classes[0];
  const paramDate = params.get("date");
  const [classId, setClass] = useState(initial?.id || ""),
    [date, setDate] = useState(
      paramDate && isDate(paramDate) && paramDate <= today()
        ? paramDate
        : today(),
    );

  useEffect(() => {
    const requestedClass = params.get("class");
    const requestedDate = params.get("date");
    if (requestedClass && db.classes.some((c) => c.id === requestedClass)) {
      setClass(requestedClass);
    }
    if (requestedDate && isDate(requestedDate) && requestedDate <= today()) {
      setDate(requestedDate);
    }
  }, [params, db.classes]);

  if (!initial) return <><PageHeader title="Student attendance"/><EmptyState title="No assigned classes" detail="A class allocation enables attendance marking." /></>;
  return (
    <>
      <PageHeader
        title="Student attendance"
        subtitle="Mark your class register and review attendance history."
      />
      <div className="tabs">
        <button
          aria-pressed={tab === "mark"}
          onClick={() => navigate("/teacher/attendance")}
        >
          Mark attendance
        </button>
        <button
          aria-pressed={tab === "history"}
          onClick={() => navigate("/teacher/attendance/history")}
        >
          Attendance history
        </button>
      </div>
      {tab === "history" ? (
        <History
          open={(c, d) =>
            navigate(
              "/teacher/attendance?class=" +
                encodeURIComponent(c) +
                "&date=" +
                encodeURIComponent(d),
            )
          }
        />
      ) : (
        <>
          <div className="filters">
            <Field label="Class and section">
              <SelectInput
                label="Class and section"
                value={classId}
                onChange={setClass}
                options={db.classes.map((c) => [
                  c.id,
                  classInfo(db, c.id).label,
                ])}
              />
            </Field>
            <DatePicker
              label="Attendance date"
              value={date}
              max={today()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          {date && date <= today() ? (
            <Register key={classId + date} classId={classId} date={date} />
          ) : (
            <EmptyState
              title="Select an attendance date"
              detail="Choose today or an earlier date to open a register."
            />
          )}
        </>
      )}
    </>
  );
}
