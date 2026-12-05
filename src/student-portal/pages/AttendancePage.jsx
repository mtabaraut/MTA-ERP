import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import {
  Button,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { generateFeeReportPdf } from "../../shared/utils/clerkPdfExport.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";

export default function AttendancePage({ workspace }) {
  const { student, attendance, studentClass, activeSession, settings } =
    workspace;
  const { notify } = useToast();
  const [statusFilter, setStatusFilter] = useState("");
  const currentYm = today().slice(0, 7);
  const [month, setMonth] = useState(currentYm);

  const monthDays = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    if (!y || !m) return [];
    const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const byDate = new Map(attendance.dailyRecords.map((r) => [r.date, r]));
    const holidaySet = new Set(attendance.holidays);
    const out = [];
    const refToday = today();
    for (let day = 1; day <= total; day++) {
      const iso = `${month}-${String(day).padStart(2, "0")}`;
      const dow = new Date(iso + "T12:00:00Z").getUTCDay();
      const rec = byDate.get(iso);
      let state = "neutral";
      let label = "Unmarked";
      if (holidaySet.has(iso) || dow === 0) {
        state = "holiday";
        label = dow === 0 ? "Sun" : "Holiday";
      } else if (iso > refToday) {
        state = "neutral";
        label = "Upcoming";
      } else if (rec?.status === "Present") {
        state = "present";
        label = "Present";
      } else if (rec?.status === "Absent") {
        state = "absent";
        label = "Absent";
      } else if (rec?.status === "Late") {
        state = "late";
        label = "Late";
      } else if (rec?.status) {
        state = "leave";
        label = rec.status;
      }
      out.push({ day, iso, state, label });
    }
    return out;
  }, [month, attendance]);

  const filteredRecords = useMemo(
    () =>
      attendance.dailyRecords.filter(
        (r) =>
          (!month || r.date.startsWith(month)) &&
          (!statusFilter || r.status === statusFilter),
      ),
    [attendance.dailyRecords, month, statusFilter],
  );

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (attendance.overallPct / 100) * ringCircumference;

  return (
    <>
      <PageHeader
        title="My Attendance"
        subtitle="Verified daily registers marked by teachers (holidays and future dates excluded)."
        action={
          <Button
            icon={Download}
            onClick={async () => {
              await generateFeeReportPdf({
                db: { settings, classes: [studentClass].filter(Boolean), sections: [] },
                title: `ATTENDANCE SUMMARY · ${student.name}`,
                subtitle: `Admission ${student.admission} · Session ${activeSession?.name || ""} · Overall ${attendance.overallPct}%`,
                headers: ["Date", "Status"],
                rows: attendance.dailyRecords.map((r) => [
                  displayDate(r.date),
                  r.status,
                ]),
              });
              notify("Attendance summary PDF downloaded");
            }}
          >
            Download Summary PDF
          </Button>
        }
      />

      <div className="student-two-col">
        <Panel title="Overall Attendance Standing">
          <div
            className="padded"
            style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}
          >
            <svg width="110" height="110" viewBox="0 0 110 110" aria-label={`Overall attendance ${attendance.overallPct}%`}>
              <circle
                cx="55"
                cy="55"
                r={ringRadius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="10"
              />
              <circle
                cx="55"
                cy="55"
                r={ringRadius}
                fill="none"
                stroke="#16a34a"
                strokeWidth="10"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                strokeLinecap="round"
                transform="rotate(-90 55 55)"
              />
              <text
                x="55"
                y="60"
                textAnchor="middle"
                fontSize="20"
                fontWeight="700"
                fill="currentColor"
              >
                {attendance.overallPct}%
              </text>
            </svg>
            <div className="student-stats-grid" style={{ flex: 1 }}>
              <div className="student-stat-card">
                <small>Working Days</small>
                <strong>{attendance.workingDays}</strong>
              </div>
              <div className="student-stat-card">
                <small>Present</small>
                <strong>{attendance.presentDays}</strong>
              </div>
              <div className="student-stat-card">
                <small>Absent</small>
                <strong>{attendance.absentDays}</strong>
              </div>
              <div className="student-stat-card">
                <small>Late / This Month</small>
                <strong>
                  {attendance.lateDays} / {attendance.monthPct}%
                </strong>
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Month-wise Attendance Trend (%)">
          <div className="padded" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendance.monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis domain={[0, 100]} fontSize={11} />
                <Tooltip />
                <Bar dataKey="percentage" name="Attendance %" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Monthly Attendance Calendar">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions between" style={{ flexWrap: "wrap" }}>
            <input
              type="month"
              aria-label="Select month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
            <div className="actions">
              {["", "Present", "Absent", "Late"].map((st) => (
                <Button
                  key={st || "all"}
                  kind={statusFilter === st ? "primary" : undefined}
                  onClick={() => setStatusFilter(st)}
                >
                  {st || "All"}
                </Button>
              ))}
            </div>
          </div>

          <div className="student-cal-grid">
            {monthDays.map((cell) => (
              <div key={cell.iso} className={`student-cal-cell ${cell.state}`}>
                <strong>{cell.day}</strong>
                <span>{cell.label}</span>
              </div>
            ))}
          </div>

          <small className="muted">
            Notice a marking error? Submit a correction request from{" "}
            <strong>My Profile → Request Profile Correction</strong> or contact your class teacher.
          </small>

          <div style={{ display: "grid", gap: 6 }}>
            {filteredRecords.slice(0, 15).map((r) => (
              <div
                key={r.date}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderBottom: "1px solid var(--border)",
                  paddingBottom: 6,
                }}
              >
                <span>{displayDate(r.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </>
  );
}
