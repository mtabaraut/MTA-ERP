import { today, weekday, dayOffset, schoolTime } from "../../shared/utils/dates.js";

export const roster = (db, id) => db.students.filter((s) => s.classId === id);

export function classInfo(db, id) {
  const c = db.classes.find((x) => x.id === id);
  if (!c) return null;
  const assignment = db.teacherAssignments.find((x) => x.classId === id);
  const section = db.sections.find((x) => x.id === c.sectionId).name;
  return {
    ...c,
    section,
    label: c.name + " · " + section,
    assignment,
    subject: db.subjects.find((x) => x.id === assignment.subjectId),
  };
}

export const submitted = (db, id) =>
  db.homeworkSubmissions.filter((s) => s.homeworkId === id && s.submitted)
    .length;

export function homeworkStatus(db, h) {
  if (h.state !== "Published") return h.state;
  if (submitted(db, h.id) === roster(db, h.classId).length) return "Completed";
  if (h.due < today()) return "Overdue";
  return h.assigned > today() ? "Published" : "Active";
}

export const hasPendingSubmissions = (db, homework) =>
  ["Active", "Overdue"].includes(homeworkStatus(db, homework));

export const attendanceRate = (marks) =>
  marks.length
    ? Math.round(
        (marks.filter((m) => m === "Present" || m === "Late").length * 100) /
          marks.length,
      )
    : null;

export function attendanceStats(db, classId, studentId, month = "") {
  const records = db.attendance.filter(
    (r) =>
      r.classId === classId &&
      r.status === "Submitted" &&
      r.date.startsWith(month),
  );
  return attendanceRate(
    records.flatMap((r) =>
      studentId ? [r.marks[studentId]].filter(Boolean) : Object.values(r.marks),
    ),
  );
}

export const pct = (value) => (value == null ? "—" : value + "%");
export const lessons = (periods) => periods.filter((p) => p.classId);
export const schedule = (db, day = weekday()) =>
  db.timetables.filter((p) => p.day === day);

export function nextPeriod(db) {
  for (let offset = 0; offset < 8; offset++) {
    const date = dayOffset(offset),
      p = lessons(schedule(db, weekday(date))).find(
        (p) => offset > 0 || p.end > schoolTime(),
      );
    if (p)
      return { ...p, date, current: offset === 0 && p.start <= schoolTime() };
  }
}

export const statuses = ["Present", "Absent", "Late"];
export const homeworkStatuses = [
  "Draft",
  "Published",
  "Active",
  "Completed",
  "Overdue",
  "Archived",
];

export const notificationTypeKey = {
  "School notice": "school",
  Attendance: "attendance",
  Homework: "homework",
  Timetable: "timetable",
  Syllabus: "syllabus",
  Examination: "examinations",
  Calendar: "calendar",
  Task: "tasks",
  Leave: "leave",
  Communication: "communication",
  "Staff attendance": "staffAttendance",
};

export const visibleNotifications = (db, includeArchived = false) =>
  db.notifications.filter((n) => {
    if (!includeArchived && n.archived) return false;
    const key = notificationTypeKey[n.type];
    return !key || db.preferences[key] !== false;
  });
