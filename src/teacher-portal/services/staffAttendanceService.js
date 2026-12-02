import { change, logActivity } from "./store.js";
import { isDate, schoolTime, today, weekday } from "../../shared/utils/dates.js";
import { teacherId } from "../data/seed.js";

function toMinutes(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function formatDurationMinutes(minutes) {
  if (!minutes || minutes <= 0) return "—";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${String(mins).padStart(2, "0")}m`;
}

export function computeStaffAttendanceSummary(db, monthPrefix = "") {
  const records = (db.staffAttendance || []).filter(
    (r) => !monthPrefix || r.date.startsWith(monthPrefix),
  );
  const workingRecords = records.filter((r) => r.status !== "Holiday");
  const presentDays = records.filter((r) =>
    ["Present", "Late", "Half Day"].includes(r.status),
  ).length;
  const absentDays = records.filter((r) => r.status === "Absent").length;
  const lateArrivals = records.filter((r) => r.isLate).length;
  const earlyDepartures = records.filter((r) => r.isEarlyDeparture).length;
  const approvedLeaveDays = records.filter(
    (r) => r.status === "On Leave",
  ).length;
  const totalMinutes = records.reduce(
    (n, r) => n + (r.workingMinutes || 0),
    0,
  );
  const attendancePct = workingRecords.length
    ? Math.round((presentDays * 100) / workingRecords.length)
    : null;

  return {
    totalRecords: records.length,
    presentDays,
    absentDays,
    lateArrivals,
    earlyDepartures,
    approvedLeaveDays,
    totalMinutes,
    attendancePct,
  };
}

export const staffAttendanceService = {
  checkIn(remarks = "") {
    return change((db) => {
      const date = today();
      if (weekday(date) === 0) {
        throw Error("Sunday is a scheduled non-working day.");
      }
      const isHoliday = (db.academicEvents || []).some(
        (e) => e.category === "Holidays" && e.date === date,
      );
      if (isHoliday) {
        throw Error("Today is marked as a school holiday.");
      }
      const onApprovedLeave = (db.leaveApplications || []).some(
        (a) =>
          a.status === "Approved" &&
          !a.halfDay &&
          date >= a.startDate &&
          date <= a.endDate,
      );
      if (onApprovedLeave) {
        throw Error("You have approved full-day leave for today.");
      }

      const existing = (db.staffAttendance || []).find((r) => r.date === date);
      if (existing?.checkInTime) {
        throw Error("You have already checked in today.");
      }

      const policy = db.staffAttendancePolicy || {
        scheduledStart: "08:00",
        scheduledEnd: "14:30",
        lateGraceMinutes: 15,
        earlyGraceMinutes: 15,
      };
      const nowTime = schoolTime();
      const nowMins = toMinutes(nowTime);
      const startMins = toMinutes(policy.scheduledStart);
      const isLate =
        nowMins != null &&
        startMins != null &&
        nowMins > startMins + (policy.lateGraceMinutes || 0);

      const record = {
        id: `sa_${teacherId}_${date}`,
        teacherId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        date,
        status: isLate ? "Late" : "Present",
        checkInTime: nowTime,
        checkOutTime: null,
        workingMinutes: 0,
        isLate,
        isEarlyDeparture: false,
        remarks: remarks.trim(),
        isDemo: true,
        submitted: false,
      };

      db.staffAttendance = [
        record,
        ...(db.staffAttendance || []).filter((r) => r.date !== date),
      ];
      logActivity(db, `Demo staff check-in recorded at ${nowTime}`);
    });
  },

  checkOut(remarks = "") {
    return change((db) => {
      const date = today();
      const record = (db.staffAttendance || []).find((r) => r.date === date);
      if (!record || !record.checkInTime) {
        throw Error("Check in first before checking out.");
      }
      if (record.checkOutTime) {
        throw Error("You have already checked out today.");
      }

      const policy = db.staffAttendancePolicy || {
        scheduledStart: "08:00",
        scheduledEnd: "14:30",
        lateGraceMinutes: 15,
        earlyGraceMinutes: 15,
      };
      const nowTime = schoolTime();
      const outMins = toMinutes(nowTime);
      const inMins = toMinutes(record.checkInTime);
      const schedEndMins = toMinutes(policy.scheduledEnd);
      const workingMinutes =
        outMins != null && inMins != null ? Math.max(0, outMins - inMins) : 0;
      const isEarly =
        outMins != null &&
        schedEndMins != null &&
        weekday(date) !== 6 &&
        outMins < schedEndMins - (policy.earlyGraceMinutes || 0);

      record.checkOutTime = nowTime;
      record.workingMinutes = workingMinutes;
      record.isEarlyDeparture = isEarly;
      if (remarks.trim()) {
        record.remarks = record.remarks
          ? `${record.remarks} · ${remarks.trim()}`
          : remarks.trim();
      }
      record.submitted = true;
      logActivity(db, `Demo staff check-out recorded at ${nowTime}`);
    });
  },

  requestCorrection({
    date,
    correctionType,
    requestedCorrection,
    reason,
    attachments = [],
  }) {
    return change((db) => {
      if (!isDate(date) || date > today()) {
        throw Error("Choose a valid attendance date up to today.");
      }
      if (!correctionType?.trim() || !requestedCorrection?.trim() || !reason?.trim()) {
        throw Error(
          "Select correction type and enter requested details and reason.",
        );
      }

      const duplicate = (db.staffAttendanceCorrectionRequests || []).some(
        (r) =>
          r.date === date && ["Pending", "Under Review"].includes(r.status),
      );
      if (duplicate) {
        throw Error(
          "An attendance correction request for this date is already pending review.",
        );
      }

      const existing = (db.staffAttendance || []).find((r) => r.date === date);
      const existingSummary = existing
        ? `${existing.status}${existing.checkInTime ? ` · In ${existing.checkInTime}` : ""}${existing.checkOutTime ? ` · Out ${existing.checkOutTime}` : ""}`
        : "No attendance record found";

      db.staffAttendanceCorrectionRequests = [
        {
          id: crypto.randomUUID(),
          teacherId,
          academicSessionId: db.sessionId,
          sessionId: db.sessionId,
          date,
          existingRecord: existingSummary,
          correctionType: correctionType.trim(),
          requestedCorrection: requestedCorrection.trim(),
          reason: reason.trim(),
          attachments: Array.isArray(attachments) ? attachments : [],
          status: "Pending",
          reviewRemarks: "",
          createdAt: new Date().toISOString(),
        },
        ...(db.staffAttendanceCorrectionRequests || []),
      ];
      logActivity(db, `Staff attendance correction requested for ${date}`);
    });
  },
};
