import { today } from "../utils/dates.js";

export const DEFAULT_SETTINGS = Object.freeze({
  schoolName: "Mother Teresa Academy",
  timeZone: "Asia/Kolkata",
  workingDays: "Monday–Saturday",
});

export const DEFAULT_SECTIONS = Object.freeze([
  { id: "section-A", name: "A" },
  { id: "section-B", name: "B" },
]);

export const DEFAULT_STAFF_ATTENDANCE_POLICY = Object.freeze({
  scheduledStart: "08:00",
  scheduledEnd: "14:30",
  lateGraceMinutes: 15,
  earlyGraceMinutes: 15,
  timezone: "Asia/Kolkata",
});

export function schoolConfiguration(db) {
  return {
    settings: { ...DEFAULT_SETTINGS, ...db.settings },
    staffAttendancePolicy: { ...DEFAULT_STAFF_ATTENDANCE_POLICY, ...db.staffAttendancePolicy },
  };
}

export const DEFAULT_LEAVE_TYPES = Object.freeze([
  {
    id: "lt-cl",
    name: "Casual Leave",
    code: "CL",
    annualEntitlement: 12,
    balanceTracked: true,
    allowHalfDay: true,
    requiresDocumentAfterDays: 3,
    policyNote: "Up to 12 days per academic session.",
  },
  {
    id: "lt-sl",
    name: "Sick Leave",
    code: "SL",
    annualEntitlement: 10,
    balanceTracked: true,
    allowHalfDay: true,
    requiresDocumentAfterDays: 2,
    policyNote: "Medical note recommended for 2+ days.",
  },
  {
    id: "lt-el",
    name: "Earned Leave",
    code: "EL",
    annualEntitlement: 8,
    balanceTracked: true,
    allowHalfDay: false,
    requiresDocumentAfterDays: 5,
    policyNote: "Requires advance coordinator review.",
  },
  {
    id: "lt-em",
    name: "Emergency Leave",
    code: "EML",
    annualEntitlement: 4,
    balanceTracked: true,
    allowHalfDay: true,
    requiresDocumentAfterDays: 2,
    policyNote: "Urgent family or personal emergencies.",
  },
  {
    id: "lt-lwp",
    name: "Leave Without Pay",
    code: "LWP",
    annualEntitlement: 0,
    balanceTracked: false,
    allowHalfDay: true,
    requiresDocumentAfterDays: 5,
    policyNote: "Unpaid leave subject to management approval.",
  },
  {
    id: "lt-other",
    name: "Other Leave",
    code: "OTH",
    annualEntitlement: 0,
    balanceTracked: false,
    allowHalfDay: true,
    requiresDocumentAfterDays: 3,
    policyNote: "Official duty / academic workshop leave.",
  },
]);

export const DEFAULT_GRADING_SCHEMES = Object.freeze([
  {
    id: "scheme-cbse-8",
    name: "CBSE 8-Point Grading Scale",
    passPercentage: 33,
    bands: [
      { grade: "A1", min: 91, max: 100, label: "Outstanding" },
      { grade: "A2", min: 81, max: 90, label: "Excellent" },
      { grade: "B1", min: 71, max: 80, label: "Very Good" },
      { grade: "B2", min: 61, max: 70, label: "Good" },
      { grade: "C1", min: 51, max: 60, label: "Above Average" },
      { grade: "C2", min: 41, max: 50, label: "Average" },
      { grade: "D", min: 33, max: 40, label: "Pass" },
      { grade: "E", min: 0, max: 32, label: "May benefit from additional support" },
    ],
  },
  {
    id: "scheme-mastery-5",
    name: "Internal Mastery Scale",
    passPercentage: 35,
    bands: [
      { grade: "A+", min: 85, max: 100, label: "Exemplary" },
      { grade: "A", min: 70, max: 84, label: "Proficient" },
      { grade: "B", min: 55, max: 69, label: "Developing" },
      { grade: "C", min: 35, max: 54, label: "Foundational" },
      { grade: "S", min: 0, max: 34, label: "May benefit from additional support" },
    ],
  },
]);

export function buildDefaultAcademicSessions(date = today()) {
  const year =
    Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
  const sessionId = "session-" + year;
  const prevSessionId = "session-" + (year - 1);
  return {
    sessionId,
    academicSessions: [
      {
        id: sessionId,
        name: year + "–" + String(year + 1).slice(2),
        status: "Active",
      },
      {
        id: prevSessionId,
        name: year - 1 + "–" + String(year).slice(2),
        status: "Archived",
      },
    ],
  };
}
