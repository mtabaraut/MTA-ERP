import { useState } from "react";
import { Field, Modal, Button } from "../../shared/components/ui/index.jsx";
import {
  recordStaffAttendance,
  submitClerkLeave,
} from "../../shared/services/adminService.js";
import { today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
export function StaffAttendanceForm({ db, onClose }) {
  const [error, setError] = useState(""),
    { notify } = useToast();
  return (
    <Modal title="Record staff attendance" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await recordStaffAttendance(form);
            notify("Staff register updated");
            onClose();
          } catch (err) {
            setError(err.message);
          }
        }}
      >
        <div className="form-grid">
          <Field label="Staff member">
            <select required name="staffId">
              <option value="">Select employee</option>
              {[...db.teachers, ...db.clerks]
                .filter((s) => s.status !== "Archived")
                .map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name} · {s.employeeId}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Attendance date">
            <input
              name="date"
              type="date"
              max={today()}
              defaultValue={today()}
              required
            />
          </Field>
          <Field label="Status">
            <select name="status">
              {[
                "Present",
                "Absent",
                "Late",
                "Half Day",
                "On Leave",
                "Holiday",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Check-in">
            <input type="time" name="checkInTime" />
          </Field>
          <Field label="Check-out">
            <input type="time" name="checkOutTime" />
          </Field>
          <Field label="Reason" wide>
            <textarea name="reason" required />
          </Field>
        </div>
        {error && <p className="error">{error}</p>}
        <footer className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary">
            Confirm attendance
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export function ClerkLeaveForm({ db, onClose }) {
  const [error, setError] = useState(""),
    { notify } = useToast();
  return (
    <Modal title="Record clerk leave" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await submitClerkLeave(f.clerkId, f);
            notify("Application submitted for review");
            onClose();
          } catch (err) {
            setError(err.message);
          }
        }}
      >
        <div className="form-grid">
          <Field label="Clerk">
            <select name="clerkId" required>
              <option value="">Select clerk</option>
              {db.clerks
                .filter((c) => c.status !== "Archived")
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Leave category">
            <select required name="leaveTypeId">
              {db.leaveTypes.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" required name="startDate" />
          </Field>
          <Field label="End date">
            <input type="date" required name="endDate" />
          </Field>
          <Field label="Reason" wide>
            <textarea required name="reason" />
          </Field>
        </div>
        {error && <p className="error">{error}</p>}
        <Button kind="primary" type="submit">
          Submit application
        </Button>
      </form>
    </Modal>
  );
}
