import { useMemo, useState } from "react";
import { Edit3 } from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { submitAttendanceCorrectionViaClerk } from "../../shared/services/clerkOperationsService.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel } from "../hooks/useClerkWorkspace.js";

export function StudentAttendanceViewPage({ workspace }) {
  const { db, can, isPreview } = workspace;
  const { notify } = useToast();
  const [classId, setClassId] = useState(db.classes?.[0]?.id || "");
  const [dateFilter, setDateFilter] = useState("");
  const [editTarget, setEditTarget] = useState(null);
  const [correctedStatus, setCorrectedStatus] = useState("Present");
  const [reason, setReason] = useState("");

  const registers = useMemo(
    () =>
      (db.attendance || [])
        .filter(
          (a) =>
            (!classId || a.classId === classId) &&
            (!dateFilter || a.date === dateFilter),
        )
        .sort((a, b) => String(b.date).localeCompare(String(a.date))),
    [db.attendance, classId, dateFilter],
  );

  const selectedReg = registers[0] || null;
  const markEntries = useMemo(() => {
    if (!selectedReg) return [];
    return Object.entries(selectedReg.marks || {}).map(([studentId, status]) => ({
      studentId,
      status,
      student: db.students.find((s) => s.id === studentId),
    }));
  }, [selectedReg, db.students]);

  return (
    <>
      <PageHeader
        title="Student Attendance Register"
        subtitle="Inspect daily attendance submitted by class teachers."
      />
      <Panel title="Class Register">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <Field label="Class & Section">
              <select value={classId} onChange={(e) => setClassId(e.target.value)}>
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>{classLabel(db, c.id)}</option>
                ))}
              </select>
            </Field>
            <Field label="Register Date">
              <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                <option value="">Latest recorded date</option>
                {(db.attendance || [])
                  .filter((a) => !classId || a.classId === classId)
                  .map((a) => (
                    <option key={a.id} value={a.date}>{displayDate(a.date)}</option>
                  ))}
              </select>
            </Field>
          </div>

          {selectedReg ? (
            <>
              <div className="muted" style={{ fontSize: 13 }}>
                Showing register for <strong>{classLabel(db, selectedReg.classId)}</strong>{" "}
                on <strong>{displayDate(selectedReg.date)}</strong> ({markEntries.length} student(s))
              </div>
              {markEntries.map(({ studentId, status, student }) => (
                <div
                  key={studentId}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 10,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{student?.name || studentId}</strong> ({student?.admission || "—"})
                  </div>
                  <div className="actions">
                    <StatusBadge status={status} />
                    {can("attendance.correct") && !isPreview && (
                      <Button
                        icon={Edit3}
                        onClick={() => {
                          setEditTarget({ attendanceId: selectedReg.id, studentId, student });
                          setCorrectedStatus(status);
                          setReason("");
                        }}
                      >
                        Correct
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <EmptyState title="No attendance registers found" body="Choose another class or date." />
          )}
        </div>
      </Panel>

      {editTarget && (
        <Modal
          title={`Correct Attendance · ${editTarget.student?.name || ""}`}
          onClose={() => setEditTarget(null)}
        >
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await submitAttendanceCorrectionViaClerk(
                  editTarget.attendanceId,
                  editTarget.studentId,
                  correctedStatus,
                  reason,
                );
                notify("Attendance updated & logged");
                setEditTarget(null);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Corrected Status">
              <select
                value={correctedStatus}
                onChange={(e) => setCorrectedStatus(e.target.value)}
              >
                <option value="Present">Present</option>
                <option value="Absent">Absent</option>
                <option value="Late">Late</option>
              </select>
            </Field>
            <Field label="Reason for Correction *">
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Medical note verified at office"
              />
            </Field>
            <Button type="submit" kind="primary">Save Correction</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function StaffAttendanceViewPage({ workspace }) {
  const { db } = workspace;
  const [date, setDate] = useState(today());

  const records = useMemo(
    () => (db.staffAttendance || []).filter((a) => !date || a.date === date),
    [db.staffAttendance, date],
  );

  return (
    <>
      <PageHeader
        title="Staff Attendance Overview"
        subtitle="Inspect daily teacher and clerk office attendance records."
      />
      <Panel title="Daily Staff Log">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <Field label="Filter Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {records.map((rec) => {
            const staff =
              db.teachers.find((t) => t.id === rec.teacherId) ||
              db.clerks.find((c) => c.id === rec.clerkId);
            return (
              <div
                key={rec.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <strong>{staff?.name || rec.teacherId || rec.clerkId}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {displayDate(rec.date)} · In: {rec.checkInTime || "—"} · Out:{" "}
                    {rec.checkOutTime || "—"}
                  </div>
                </div>
                <StatusBadge status={rec.status} />
              </div>
            );
          })}
          {!records.length && (
            <EmptyState
              title="No staff attendance entries for this date"
              body="Select another working day."
            />
          )}
        </div>
      </Panel>
    </>
  );
}
