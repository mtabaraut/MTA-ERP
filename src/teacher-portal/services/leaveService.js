import { change, logActivity } from "./store.js";
import { dayOffset, isDate, weekday } from "../../shared/utils/dates.js";
import { classInfo } from "../utils/records.js";
import { teacherId } from "../data/seed.js";

const ACTIVE_LEAVE_STATES = [
  "Submitted",
  "Under Review",
  "Approved",
  "Cancellation Requested",
];

export function calculateRequestedDays(db, { startDate, endDate, halfDay }) {
  if (!isDate(startDate) || !isDate(endDate)) return 0;
  if (endDate < startDate) return -1;

  const holidayDates = new Set(
    (db.academicEvents || [])
      .filter((e) => e.category === "Holidays")
      .map((e) => e.date),
  );

  if (halfDay) {
    if (startDate !== endDate) return -2;
    if (weekday(startDate) === 0 || holidayDates.has(startDate)) return 0;
    return 0.5;
  }

  let count = 0;
  let cursor = startDate;
  for (let i = 0; i < 90 && cursor <= endDate; i++) {
    if (weekday(cursor) !== 0 && !holidayDates.has(cursor)) {
      count += 1;
    }
    cursor = dayOffset(1, cursor);
  }
  return count;
}

export function findAffectedPeriods(db, startDate, endDate) {
  if (!isDate(startDate) || !isDate(endDate) || endDate < startDate) return [];
  const holidayDates = new Set(
    (db.academicEvents || [])
      .filter((e) => e.category === "Holidays")
      .map((e) => e.date),
  );
  const affected = [];
  let cursor = startDate;
  for (let i = 0; i < 30 && cursor <= endDate; i++) {
    const dow = weekday(cursor);
    if (dow !== 0 && !holidayDates.has(cursor)) {
      const periods = (db.timetables || []).filter(
        (p) => p.day === dow && p.classId,
      );
      periods.forEach((p) => {
        const cls = classInfo(db, p.classId);
        affected.push({
          key: `${cursor}_${p.id}`,
          date: cursor,
          periodId: p.id,
          period: p.period,
          start: p.start,
          end: p.end,
          label: `${cls?.label || p.classId} · Period ${p.period} (${p.start}–${p.end})`,
          subject: cls?.subject?.name || "",
        });
      });
    }
    cursor = dayOffset(1, cursor);
  }
  return affected;
}

export function computeLeaveBalances(db) {
  const apps = db.leaveApplications || [];
  return (db.leaveTypes || []).map((lt) => {
    const bal = (db.leaveBalances || []).find((b) => b.leaveTypeId === lt.id);
    const allocated = bal?.allocated ?? lt.annualEntitlement ?? 0;
    const used = apps
      .filter((a) => a.leaveTypeId === lt.id && a.status === "Approved")
      .reduce((n, a) => n + (a.requestedDays || 0), 0);
    const pending = apps
      .filter(
        (a) =>
          a.leaveTypeId === lt.id &&
          ["Submitted", "Under Review"].includes(a.status),
      )
      .reduce((n, a) => n + (a.requestedDays || 0), 0);
    const available = lt.balanceTracked
      ? Math.max(0, allocated - used - pending)
      : null;

    return {
      leaveType: lt,
      allocated,
      used,
      pending,
      available,
    };
  });
}

export const leaveService = {
  save(input, nextState = "Draft") {
    return change((db) => {
      if (!["Draft", "Submitted"].includes(nextState)) {
        throw Error("Teachers cannot approve or reject their own leave.");
      }

      const old = (db.leaveApplications || []).find((a) => a.id === input.id);
      if (input.id && !old) throw Error("Leave application not found.");
      if (old && old.status !== "Draft") {
        throw Error("Only draft leave applications can be edited.");
      }

      const leaveType = (db.leaveTypes || []).find(
        (lt) => lt.id === input.leaveTypeId,
      );
      if (!leaveType) throw Error("Select a valid leave type.");
      if (!isDate(input.startDate) || !isDate(input.endDate)) {
        throw Error("Select valid start and end dates.");
      }
      if (input.endDate < input.startDate) {
        throw Error("End date cannot precede the start date.");
      }
      if (input.halfDay && !leaveType.allowHalfDay) {
        throw Error(`${leaveType.name} does not support half-day selection.`);
      }
      if (input.halfDay && input.startDate !== input.endDate) {
        throw Error("Half-day leave must start and end on the same date.");
      }

      const requestedDays = calculateRequestedDays(db, input);
      if (requestedDays <= 0) {
        throw Error(
          "Selected dates contain no working school days (Sundays and holidays are excluded).",
        );
      }

      if (nextState === "Submitted") {
        if (!input.reason?.trim()) {
          throw Error("Enter a reason for your leave application.");
        }
        const overlap = (db.leaveApplications || []).some(
          (a) =>
            a.id !== input.id &&
            ACTIVE_LEAVE_STATES.includes(a.status) &&
            !(input.endDate < a.startDate || input.startDate > a.endDate),
        );
        if (overlap) {
          throw Error(
            "You already have an active or approved leave overlapping these dates.",
          );
        }

        if (leaveType.balanceTracked) {
          const bal = computeLeaveBalances(db).find(
            (b) => b.leaveType.id === leaveType.id,
          );
          if (bal && requestedDays > bal.available) {
            throw Error(
              `Insufficient ${leaveType.name} balance (${bal.available} day(s) available).`,
            );
          }
        }
      }

      const now = new Date().toISOString();
      const record = {
        id: old?.id || "leave-" + crypto.randomUUID(),
        teacherId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        leaveTypeId: leaveType.id,
        startDate: input.startDate,
        endDate: input.endDate,
        halfDay: Boolean(input.halfDay),
        halfDaySlot: input.halfDay ? input.halfDaySlot || "First half" : "",
        requestedDays,
        reason: (input.reason || "").trim(),
        contactDuringLeave: (input.contactDuringLeave || "").trim(),
        remarks: (input.remarks || "").trim(),
        attachments: Array.isArray(input.attachments) ? input.attachments : [],
        handoverNotes: Array.isArray(input.handoverNotes)
          ? input.handoverNotes
          : [],
        status: nextState,
        submittedAt: nextState === "Submitted" ? now : null,
        createdAt: old?.createdAt || now,
        updatedAt: now,
      };

      db.leaveApplications = [
        record,
        ...(db.leaveApplications || []).filter((a) => a.id !== record.id),
      ];
      logActivity(
        db,
        `${leaveType.name} (${requestedDays}d) ${nextState === "Draft" ? "saved as draft" : "submitted"}`,
      );
    });
  },

  withdraw(applicationId) {
    return change((db) => {
      const app = (db.leaveApplications || []).find(
        (a) => a.id === applicationId,
      );
      if (!app || !["Submitted", "Under Review"].includes(app.status)) {
        throw Error("Only pending applications can be withdrawn.");
      }
      app.status = "Withdrawn";
      app.updatedAt = new Date().toISOString();
      logActivity(db, "Leave application withdrawn");
    });
  },

  requestCancellation(applicationId, reason) {
    return change((db) => {
      const app = (db.leaveApplications || []).find(
        (a) => a.id === applicationId,
      );
      if (!app || app.status !== "Approved") {
        throw Error("Only approved leave can be requested for cancellation.");
      }
      if (!reason?.trim()) {
        throw Error("Provide a reason for cancelling approved leave.");
      }
      app.status = "Cancellation Requested";
      app.cancellationReason = reason.trim();
      app.updatedAt = new Date().toISOString();
      logActivity(db, "Requested cancellation of approved leave");
    });
  },

  removeDraft(applicationId) {
    return change((db) => {
      const app = (db.leaveApplications || []).find(
        (a) => a.id === applicationId,
      );
      if (!app || app.status !== "Draft") {
        throw Error("Only draft leave applications can be deleted.");
      }
      db.leaveApplications = db.leaveApplications.filter(
        (a) => a.id !== applicationId,
      );
      logActivity(db, "Draft leave application deleted");
    });
  },
};
