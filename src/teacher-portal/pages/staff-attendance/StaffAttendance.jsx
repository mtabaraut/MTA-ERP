import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileWarning,
  Info,
  LogIn,
  LogOut,
  Plus,
} from "lucide-react";
import {
  Button,
  DataTable,
  DatePicker,
  EmptyState,
  Field,
  FilesList,
  FileUpload,
  FilterDropdown,
  Modal,
  PageHeader,
  Panel,
  SelectInput,
  StatCard,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import {
  displayDate,
  monthKey,
  schoolTime,
  today,
} from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import {
  computeStaffAttendanceSummary,
  formatDurationMinutes,
  staffAttendanceService,
} from "../../services/staffAttendanceService.js";

const CORRECTION_TYPES = [
  "Missing check-in",
  "Missing check-out",
  "Incorrect attendance status",
  "Incorrect recorded time",
];

export default function StaffAttendance() {
  const { db, run, notify } = useTeacherPortal();
  const loc = useLocation();
  const navigate = useNavigate();
  const tab = loc.pathname.endsWith("/corrections")
    ? "corrections"
    : loc.pathname.endsWith("/history")
      ? "history"
      : "today";

  const dToday = today();
  const [liveTime, setLiveTime] = useState(() => schoolTime());
  const [remarks, setRemarks] = useState("");
  const [month, setMonth] = useState(monthKey(dToday));
  const [statusFilter, setStatusFilter] = useState("");
  const [corrOpen, setCorrOpen] = useState(false);
  const [corrForm, setCorrForm] = useState({
    date: dToday,
    correctionType: CORRECTION_TYPES[0],
    requestedCorrection: "",
    reason: "",
    attachments: [],
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setLiveTime(schoolTime()), 30000);
    return () => clearInterval(id);
  }, []);

  const policy = db.staffAttendancePolicy || {
    scheduledStart: "08:00",
    scheduledEnd: "14:30",
    lateGraceMinutes: 15,
  };
  const todayRecord = (db.staffAttendance || []).find((r) => r.date === dToday);
  const monthSummary = computeStaffAttendanceSummary(db, month);
  const overallSummary = computeStaffAttendanceSummary(db, "");

  const historyRecords = (db.staffAttendance || [])
    .filter(
      (r) =>
        (!month || r.date.startsWith(month)) &&
        (!statusFilter || r.status === statusFilter),
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const correctionRequests = db.staffAttendanceCorrectionRequests || [];

  const kpis = [
    [
      CheckCircle2,
      "Present days",
      monthSummary.presentDays,
      "green",
    ],
    [
      AlertTriangle,
      "Late arrivals",
      monthSummary.lateArrivals,
      "amber",
    ],
    [
      Clock3,
      "Early departures",
      monthSummary.earlyDepartures,
      "rose",
    ],
    [
      CalendarDays,
      "Approved leave",
      monthSummary.approvedLeaveDays,
      "violet",
    ],
    [
      CheckCircle2,
      "Monthly attendance",
      monthSummary.attendancePct != null
        ? monthSummary.attendancePct + "%"
        : "—",
      "teal",
    ],
    [
      Clock3,
      "Monthly hours",
      formatDurationMinutes(monthSummary.totalMinutes),
      "blue",
    ],
  ];

  return (
    <>
      <PageHeader
        title="My staff attendance"
        subtitle="Personal daily check-in, working duration, monthly history and correction requests."
      >
        <Button icon={Plus} onClick={() => setCorrOpen(true)}>
          Request correction
        </Button>
      </PageHeader>

      <div className="callout actions between">
        <span>
          <Info size={16} /> <strong>Demo Attendance:</strong> Browser
          timestamps are saved locally for demonstration and are not
          authoritative biometric or server timestamps.
        </span>
        <StatusBadge tone="neutral">Demo Mode</StatusBadge>
      </div>

      <Tabs
        items={[
          ["today", "Daily attendance"],
          ["history", "Attendance history"],
          [
            "corrections",
            `Correction requests (${correctionRequests.length})`,
          ],
        ]}
        value={tab}
        onChange={(nextTab) =>
          navigate(
            nextTab === "history"
              ? "/teacher/my-attendance/history"
              : nextTab === "corrections"
                ? "/teacher/my-attendance/corrections"
                : "/teacher/my-attendance",
          )
        }
      />

      {tab === "today" && (
        <>
          <Panel
            title="Today's attendance register"
            icon={Clock3}
            action={
              <StatusBadge>
                {todayRecord?.status || "Not Checked In"}
              </StatusBadge>
            }
          >
            <div className="padded staff-attendance-hero">
              <div className="staff-time-block">
                <small className="eyebrow">
                  {displayDate(dToday, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </small>
                <strong className="staff-live-clock">{liveTime} IST</strong>
                <small className="muted">
                  Scheduled hours: {policy.scheduledStart} –{" "}
                  {policy.scheduledEnd} (grace {policy.lateGraceMinutes} min)
                </small>
              </div>

              <div className="staff-punch-status">
                <div>
                  <small>Check-in</small>
                  <strong>{todayRecord?.checkInTime || "Not recorded"}</strong>
                  {todayRecord?.isLate && <StatusBadge>Late</StatusBadge>}
                </div>
                <div>
                  <small>Check-out</small>
                  <strong>{todayRecord?.checkOutTime || "Not recorded"}</strong>
                  {todayRecord?.isEarlyDeparture && (
                    <StatusBadge>Early Departure</StatusBadge>
                  )}
                </div>
                <div>
                  <small>Working duration</small>
                  <strong>
                    {formatDurationMinutes(todayRecord?.workingMinutes)}
                  </strong>
                </div>
              </div>

              <div className="staff-punch-controls">
                <Field label="Daily attendance remarks (optional)">
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. Morning assembly duty or lab preparation"
                    disabled={Boolean(todayRecord?.checkOutTime)}
                  />
                </Field>
                <div className="actions">
                  <Button
                    kind="primary"
                    icon={LogIn}
                    disabled={busy || Boolean(todayRecord?.checkInTime)}
                    onClick={async () => {
                      setBusy(true);
                      const ok = await run(
                        staffAttendanceService.checkIn(remarks),
                        "Demo check-in recorded",
                      );
                      if (ok) setRemarks("");
                      setBusy(false);
                    }}
                  >
                    {todayRecord?.checkInTime ? "Checked in" : "Check in"}
                  </Button>
                  <Button
                    icon={LogOut}
                    disabled={
                      busy ||
                      !todayRecord?.checkInTime ||
                      Boolean(todayRecord?.checkOutTime)
                    }
                    onClick={async () => {
                      setBusy(true);
                      const ok = await run(
                        staffAttendanceService.checkOut(remarks),
                        "Demo check-out recorded",
                      );
                      if (ok) setRemarks("");
                      setBusy(false);
                    }}
                  >
                    {todayRecord?.checkOutTime ? "Checked out" : "Check out"}
                  </Button>
                </div>
              </div>
            </div>
          </Panel>

          <div className="stats-grid">
            {kpis.map(([Icon, label, value, tone]) => (
              <StatCard
                key={label}
                icon={Icon}
                label={label}
                value={value}
                tone={tone}
              />
            ))}
          </div>

          <Panel title="Recent attendance log" icon={CalendarDays}>
            <DataTable
              headings={[
                "Date",
                "Status",
                "Check-in",
                "Check-out",
                "Working hours",
                "Remarks",
              ]}
            >
              {historyRecords.slice(0, 7).map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>
                      {displayDate(r.date, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                    </b>
                  </td>
                  <td data-label="Status">
                    <div className="actions">
                      <StatusBadge>{r.status}</StatusBadge>
                      {r.isEarlyDeparture && (
                        <StatusBadge>Early Departure</StatusBadge>
                      )}
                    </div>
                  </td>
                  <td data-label="Check-in">{r.checkInTime || "—"}</td>
                  <td data-label="Check-out">{r.checkOutTime || "—"}</td>
                  <td data-label="Working hours">
                    {formatDurationMinutes(r.workingMinutes)}
                  </td>
                  <td data-label="Remarks">{r.remarks || "—"}</td>
                </tr>
              ))}
            </DataTable>
          </Panel>
        </>
      )}

      {tab === "history" && (
        <>
          <div className="filters">
            <Field label="Month">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              />
            </Field>
            <FilterDropdown
              label="Attendance status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                ["", "All statuses"],
                "Present",
                "Late",
                "Absent",
                "On Leave",
                "Holiday",
              ]}
            />
          </div>

          <div className="info-strip">
            <div>Present: {monthSummary.presentDays} day(s)</div>
            <div>Late arrivals: {monthSummary.lateArrivals}</div>
            <div>
              Working hours:{" "}
              {formatDurationMinutes(monthSummary.totalMinutes)}
            </div>
            <div>
              Session attendance:{" "}
              {overallSummary.attendancePct != null
                ? overallSummary.attendancePct + "%"
                : "—"}
            </div>
          </div>

          <Panel title="Monthly staff attendance log" icon={CalendarDays}>
            {historyRecords.length ? (
              <DataTable
                headings={[
                  "Date",
                  "Status",
                  "Check-in",
                  "Check-out",
                  "Working hours",
                  "Remarks",
                ]}
              >
                {historyRecords.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>
                        {displayDate(r.date, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </b>
                    </td>
                    <td data-label="Status">
                      <div className="actions">
                        <StatusBadge>{r.status}</StatusBadge>
                        {r.isEarlyDeparture && (
                          <StatusBadge>Early Departure</StatusBadge>
                        )}
                      </div>
                    </td>
                    <td data-label="Check-in">{r.checkInTime || "—"}</td>
                    <td data-label="Check-out">{r.checkOutTime || "—"}</td>
                    <td data-label="Working hours">
                      {formatDurationMinutes(r.workingMinutes)}
                    </td>
                    <td data-label="Remarks">{r.remarks || "—"}</td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <EmptyState
                title="No attendance records for this month"
                detail="Try selecting another month or status."
              />
            )}
          </Panel>
        </>
      )}

      {tab === "corrections" && (
        <Panel
          title="Attendance correction requests"
          icon={FileWarning}
          action={
            <Button kind="primary" icon={Plus} onClick={() => setCorrOpen(true)}>
              New request
            </Button>
          }
        >
          {correctionRequests.length ? (
            correctionRequests.map((req) => (
              <article className="notice padded-notice" key={req.id}>
                <div className="actions between">
                  <small>
                    {displayDate(req.date)} · {req.correctionType}
                  </small>
                  <StatusBadge>{req.status}</StatusBadge>
                </div>
                <h3>{req.requestedCorrection}</h3>
                <p>
                  <strong>Existing:</strong> {req.existingRecord}
                </p>
                <p>
                  <strong>Reason:</strong> {req.reason}
                </p>
                {req.reviewRemarks && (
                  <small className="muted">
                    Reviewer note: {req.reviewRemarks}
                  </small>
                )}
              </article>
            ))
          ) : (
            <EmptyState
              title="No correction requests"
              detail="Submit a correction request if a check-in or status needs review."
            />
          )}
        </Panel>
      )}

      {corrOpen && (
        <Modal
          title="Request staff attendance correction"
          onClose={() => setCorrOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  staffAttendanceService.requestCorrection(corrForm),
                  "Attendance correction request submitted",
                )
              ) {
                setCorrForm({
                  date: dToday,
                  correctionType: CORRECTION_TYPES[0],
                  requestedCorrection: "",
                  reason: "",
                  attachments: [],
                });
                setCorrOpen(false);
              }
              setBusy(false);
            }}
          >
            <DatePicker
              label="Attendance date"
              required
              max={dToday}
              value={corrForm.date}
              onChange={(e) =>
                setCorrForm((f) => ({ ...f, date: e.target.value }))
              }
            />
            <Field label="Correction type">
              <SelectInput
                label="Correction type"
                value={corrForm.correctionType}
                onChange={(v) =>
                  setCorrForm((f) => ({ ...f, correctionType: v }))
                }
                options={CORRECTION_TYPES}
              />
            </Field>
            <Field label="Requested correction">
              <input
                required
                value={corrForm.requestedCorrection}
                onChange={(e) =>
                  setCorrForm((f) => ({
                    ...f,
                    requestedCorrection: e.target.value,
                  }))
                }
                placeholder="e.g. Check-in 07:55 AM (biometric queue)"
              />
            </Field>
            <Field label="Reason">
              <textarea
                required
                rows="3"
                value={corrForm.reason}
                onChange={(e) =>
                  setCorrForm((f) => ({ ...f, reason: e.target.value }))
                }
                placeholder="Provide context for coordinator / principal approval."
              />
            </Field>
            <div>
              <FileUpload
                label="Supporting attachment (optional)"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                onChange={async (e) => {
                  const selected = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (!selected.length) return;
                  try {
                    const files = await uploadFiles(selected, {
                      folder: "mta-erp/staff-attendance",
                    });
                    setCorrForm((f) => ({
                      ...f,
                      attachments: [...f.attachments, ...files],
                    }));
                  } catch (err) {
                    notify(err.message, true);
                  }
                }}
              />
              <FilesList
                files={corrForm.attachments}
                onRemove={(fid) =>
                  setCorrForm((f) => ({
                    ...f,
                    attachments: f.attachments.filter((x) => x.id !== fid),
                  }))
                }
              />
            </div>
            <div className="actions end">
              <Button onClick={() => setCorrOpen(false)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Submit request
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
