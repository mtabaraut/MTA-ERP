import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, Clock3, Save, Send } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DatePicker,
  Field,
  FilesList,
  FileUpload,
  FormInput,
  PageHeader,
  Panel,
  SelectInput,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import {
  calculateRequestedDays,
  computeLeaveBalances,
  findAffectedPeriods,
  leaveService,
} from "../../services/leaveService.js";

export default function ApplyLeave() {
  const { db, run, notify } = useTeacherPortal();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const draftId = params.get("draft");
  const existingDraft = (db.leaveApplications || []).find(
    (a) => a.id === draftId && a.status === "Draft",
  );

  const [form, setForm] = useState(() =>
    existingDraft
      ? { ...existingDraft }
      : {
          leaveTypeId: db.leaveTypes?.[0]?.id || "lt-cl",
          startDate: today(),
          endDate: today(),
          halfDay: false,
          halfDaySlot: "First half",
          reason: "",
          contactDuringLeave: db.teachers[0]?.phone || "",
          remarks: "",
          attachments: [],
          handoverNotes: [],
        },
  );
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [busy, setBusy] = useState(false);

  const leaveType = (db.leaveTypes || []).find(
    (lt) => lt.id === form.leaveTypeId,
  );
  const balances = computeLeaveBalances(db);
  const typeBalance = balances.find((b) => b.leaveType.id === form.leaveTypeId);

  const requestedDays = useMemo(
    () => calculateRequestedDays(db, form),
    [db, form],
  );
  const affectedPeriods = useMemo(
    () => findAffectedPeriods(db, form.startDate, form.endDate),
    [db, form.startDate, form.endDate],
  );

  const handoverByKey = new Map(
    (form.handoverNotes || []).map((n) => [n.key || n.periodId, n]),
  );

  function setHandover(periodItem, noteText) {
    setForm((f) => {
      const rest = (f.handoverNotes || []).filter(
        (n) => (n.key || n.periodId) !== periodItem.key,
      );
      if (!noteText.trim()) return { ...f, handoverNotes: rest };
      return {
        ...f,
        handoverNotes: [
          ...rest,
          {
            key: periodItem.key,
            periodId: periodItem.periodId,
            date: periodItem.date,
            label: periodItem.label,
            note: noteText,
            substituteTeacher: "Pending admin assignment",
          },
        ],
      };
    });
  }

  async function save(nextState) {
    setBusy(true);
    if (
      await run(
        leaveService.save(form, nextState),
        nextState === "Draft"
          ? "Leave draft saved"
          : "Leave application submitted",
      )
    ) {
      setConfirmSubmit(false);
      navigate("/teacher/leave");
    }
    setBusy(false);
  }

  return (
    <>
      <Link className="text-btn" to="/teacher/leave">
        Back to leave management
      </Link>

      <PageHeader
        title={existingDraft ? "Edit draft leave" : "Apply for leave"}
        subtitle="Check leave policy balance, affected timetable periods and add class handover notes."
      />

      <div className="dashboard-grid">
        <Panel title="Leave application" icon={CalendarDays}>
          <form
            className="padded form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmSubmit(true);
            }}
          >
            <Field label="Leave type">
              <SelectInput
                label="Leave type"
                value={form.leaveTypeId}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    leaveTypeId: v,
                    halfDay: false,
                  }))
                }
                options={(db.leaveTypes || []).map((lt) => [lt.id, lt.name])}
              />
            </Field>
            <Field label="Available balance">
              <input
                readOnly
                value={
                  typeBalance?.available != null
                    ? `${typeBalance.available} of ${typeBalance.allocated} days available`
                    : "Policy-based (no fixed balance)"
                }
              />
            </Field>
            <DatePicker
              label="Start date"
              required
              value={form.startDate}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  startDate: e.target.value,
                  endDate: f.halfDay ? e.target.value : f.endDate,
                }))
              }
            />
            <DatePicker
              label="End date"
              required
              min={form.startDate}
              disabled={form.halfDay}
              value={form.halfDay ? form.startDate : form.endDate}
              onChange={(e) =>
                setForm((f) => ({ ...f, endDate: e.target.value }))
              }
            />
            {leaveType?.allowHalfDay && (
              <div className="span2 actions between">
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={form.halfDay}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        halfDay: e.target.checked,
                        endDate: e.target.checked ? f.startDate : f.endDate,
                      }))
                    }
                  />
                  Half-day leave
                </label>
                {form.halfDay && (
                  <SelectInput
                    label="Half-day slot"
                    value={form.halfDaySlot}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, halfDaySlot: v }))
                    }
                    options={["First half", "Second half"]}
                  />
                )}
              </div>
            )}
            <div className="span2 callout actions between">
              <span>Calculated working leave days (excludes Sundays & holidays)</span>
              <StatusBadge tone={requestedDays > 0 ? "blue" : "red"}>
                {requestedDays > 0
                  ? `${requestedDays} day(s)`
                  : requestedDays === -1
                    ? "Invalid date range"
                    : "0 working days"}
              </StatusBadge>
            </div>
            <Field wide label="Reason for leave">
              <textarea
                required
                rows="3"
                value={form.reason}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reason: e.target.value }))
                }
                placeholder="State the reason clearly for coordinator and principal review."
              />
            </Field>
            <FormInput
              label="Contact number during leave"
              type="tel"
              value={form.contactDuringLeave}
              onChange={(e) =>
                setForm((f) => ({ ...f, contactDuringLeave: e.target.value }))
              }
            />
            <FormInput
              label="Additional remarks (optional)"
              value={form.remarks}
              onChange={(e) =>
                setForm((f) => ({ ...f, remarks: e.target.value }))
              }
            />
            <div className="span2">
              <FileUpload
                label="Supporting document (optional)"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                onChange={async (e) => {
                  const selected = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (!selected.length) return;
                  try {
                    const files = await uploadFiles(selected, {
                      folder: "mta-erp/leave",
                    });
                    setForm((f) => ({
                      ...f,
                      attachments: [...f.attachments, ...files],
                    }));
                  } catch (err) {
                    notify(err.message, true);
                  }
                }}
              />
              <FilesList
                files={form.attachments}
                onRemove={(fid) =>
                  setForm((f) => ({
                    ...f,
                    attachments: f.attachments.filter((x) => x.id !== fid),
                  }))
                }
              />
            </div>
            <div className="actions end span2">
              <Button
                icon={Save}
                disabled={busy}
                onClick={() => save("Draft")}
              >
                Save draft
              </Button>
              <Button
                type="submit"
                kind="primary"
                icon={Send}
                disabled={busy || requestedDays <= 0}
              >
                Review & submit
              </Button>
            </div>
          </form>
        </Panel>

        <Panel
          title={`Affected timetable periods (${affectedPeriods.length})`}
          icon={Clock3}
        >
          <div className="padded">
            <p className="muted" style={{ marginBottom: "12px" }}>
              Add optional class handover notes for periods scheduled during
              your requested dates. Official substitute assignment is managed by
              administration.
            </p>
            {affectedPeriods.length ? (
              <div className="topic-list">
                {affectedPeriods.map((item) => (
                  <div className="topic-row" key={item.key}>
                    <div className="topic-main">
                      <strong>{item.label}</strong>
                      <small>
                        {displayDate(item.date, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {item.subject}
                      </small>
                      <input
                        type="text"
                        aria-label={`Handover note for ${item.label}`}
                        value={handoverByKey.get(item.key)?.note || ""}
                        placeholder="Optional handover or worksheet instructions"
                        onChange={(e) => setHandover(item, e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                No scheduled teaching periods fall within these dates.
              </p>
            )}
          </div>
        </Panel>
      </div>

      {confirmSubmit && (
        <ConfirmDialog
          title="Submit leave application?"
          label="Confirm submission"
          busy={busy}
          onClose={() => setConfirmSubmit(false)}
          onConfirm={() => save("Submitted")}
        >
          <p>
            <strong>{leaveType?.name}</strong> · {requestedDays} working day(s)
          </p>
          <p>
            {displayDate(form.startDate)} to {displayDate(form.endDate)}
            {form.halfDay ? ` (${form.halfDaySlot})` : ""}
          </p>
          <p>
            {affectedPeriods.length} scheduled teaching period(s) affected.
            Teachers cannot approve their own leave applications.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
