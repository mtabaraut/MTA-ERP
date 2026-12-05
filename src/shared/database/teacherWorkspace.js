import { writePermission } from "../constants/permissions.js";
import { today } from "../utils/dates.js";
import {
  audit,
  defaultPreferences,
  readDatabase,
  transaction,
} from "./database.js";
import { sessionFor } from "../services/authService.js";
import { buildDerivedNotifications } from "../../teacher-portal/services/noticeService.js";

export function effective(row, date = today()) {
  return (
    !["Archived", "Inactive", "Cancelled"].includes(row.status) &&
    (!row.startDate || row.startDate <= date) &&
    (!row.endDate || row.endDate >= date)
  );
}
function teacherContext(db, write = false) {
  const actor = sessionFor(db);
  const id =
    actor?.role === "teacher"
      ? actor.profileId
      : actor?.role === "admin"
        ? actor.actingTeacherId
        : null;
  if (!id || !db.teachers.some((t) => t.id === id))
    throw Error("A teacher workspace is required.");
  if (write && actor.mode === "Preview")
    throw Error(
      "Preview Mode is read-only. Return to Portal Access to make an administrative change.",
    );
  return { id, actor };
}

const ownedCollections = [
  "syllabi",
  "syllabusChapters",
  "syllabusTopics",
  "syllabusProgress",
  "examinations",
  "studentMarks",
  "marksSubmissions",
  "marksCorrectionRequests",
  "teacherRemarks",
  "homework",
  "tasks",
  "staffAttendance",
  "staffAttendanceCorrectionRequests",
  "leaveApplications",
  "leaveBalances",
  "conversations",
  "parentTeacherMeetings",
  "teacherReviews",
  "noticeAcknowledgements",
  "notifications",
  "activity",
  "payrollRecords",
  "lessonPlans",
  "timetables",
  "attendanceCorrectionRequests",
];
const relationships = {
  homeworkSubmissions: ["homework", "homeworkId"],
  assessmentComponents: ["examinations", "examId"],
  taskSubmissions: ["tasks", "taskId"],
  taskReviews: ["tasks", "taskId"],
  taskActivity: ["tasks", "taskId"],
  leaveApprovals: ["leaveApplications", "applicationId"],
  messages: ["conversations", "conversationId"],
  guardianRelationships: ["students", "studentId"],
};
function project(db, id) {
  const active = (row) => !row.sessionId || row.sessionId === db.sessionId;
  const assignments = db.teacherAssignments.filter(
    (a) =>
      a.teacherId === id &&
      active(a) &&
      effective(a) &&
      db.classes.some((c) => c.id === a.classId && c.status !== "Archived") &&
      db.subjects.some((s) => s.id === a.subjectId && s.status !== "Archived"),
  );
  const classes = new Set(assignments.map((a) => a.classId));
  const view = {
    schema: db.schema,
    sessionId: db.sessionId,
    teacherId: id,
    academicSessions: [...db.academicSessions].sort(
      (a, b) => Number(b.id === db.sessionId) - Number(a.id === db.sessionId),
    ),
    teachers: db.teachers.filter((t) => t.id === id),
    teacherAssignments: assignments,
    classes: db.classes.filter((c) => classes.has(c.id)),
    sections: db.sections,
    subjects: db.subjects.filter((s) =>
      assignments.some((a) => a.subjectId === s.id),
    ),
    students: db.students.filter(
      (s) => classes.has(s.classId) && s.status === "Active" && active(s),
    ),
    attendance: db.attendance.filter(
      (r) => classes.has(r.classId) && active(r),
    ),
    staffAttendancePolicy: db.staffAttendancePolicy,
    gradingSchemes: db.gradingSchemes,
    leaveTypes: db.leaveTypes,
    messageTemplates: db.messageTemplates,
    preferences: { ...defaultPreferences, ...db.teacherPreferences[id] },
    academicEvents: db.academicEvents.filter(
      (r) =>
        active(r) &&
        r.status !== "Archived" &&
        (!r.ownerTeacherId || r.ownerTeacherId === id) &&
        (!r.classId || classes.has(r.classId)),
    ),
    notices: db.notices
      .filter(
        (r) =>
          active(r) &&
          r.status !== "Archived" &&
          (!r.targetRole || ["All", "Teacher"].includes(r.targetRole)) &&
          (!r.teacherId || r.teacherId === id) &&
          (!r.classId || classes.has(r.classId)),
      )
      .map((r) => ({ ...r, read: r.readBy?.includes(id) || false })),
  };
  for (const k of ownedCollections)
    view[k] = db[k].filter(
      (r) =>
        r.teacherId === id &&
        r.status !== "Archived" &&
        active(r) &&
        (!r.classId || classes.has(r.classId)) &&
        (!r.classId ||
          !r.subjectId ||
          assignments.some(
            (a) => a.classId === r.classId && a.subjectId === r.subjectId,
          )) &&
        (k !== "payrollRecords" || r.status === "Published") &&
        (k !== "timetables" || !r.status || r.status === "Published"),
    );
  for (const [key, [parent, fk]] of Object.entries(relationships)) {
    const ids = new Set(view[parent].map((r) => r.id));
    view[key] = db[key].filter((r) => ids.has(r[fk]));
  }
  view.notifications = buildDerivedNotifications(view);
  return view;
}
export function readTeacherWorkspace() {
  const db = readDatabase();
  return project(db, teacherContext(db).id);
}
const writable = [
  "teachers",
  "attendance",
  "attendanceCorrectionRequests",
  "homework",
  "homeworkSubmissions",
  "syllabi",
  "syllabusChapters",
  "syllabusTopics",
  "syllabusProgress",
  "marksSubmissions",
  "studentMarks",
  "marksCorrectionRequests",
  "teacherRemarks",
  "academicEvents",
  "notices",
  "noticeAcknowledgements",
  "tasks",
  "taskSubmissions",
  "taskActivity",
  "staffAttendance",
  "staffAttendanceCorrectionRequests",
  "leaveApplications",
  "conversations",
  "messages",
  "parentTeacherMeetings",
  "notifications",
  "activity",
  "lessonPlans",
];
export async function changeTeacherWorkspace(mutator) {
  return transaction((db) => {
    const { id, actor } = teacherContext(db, true);
    const before = project(db, id),
      after = structuredClone(before);
    mutator(after);
    for (const key of writable) {
      const old = new Map(before[key].map((r) => [r.id, r]));
      const next = new Map(after[key].map((r) => [r.id, r]));
      const changed = after[key].filter(
        (r) => JSON.stringify(old.get(r.id)) !== JSON.stringify(r),
      );
      const removed = before[key].filter((r) => !next.has(r.id));
      if (!changed.length && !removed.length) continue;
      const permission = writePermission[key];
      if (
        actor.role === "teacher" &&
        permission &&
        !db.users
          .find((u) => u.id === actor.userId)
          ?.permissions?.includes(permission)
      )
        throw Error(
          "Your account does not have permission for " + permission + ".",
        );
      const ids = new Set([...changed, ...removed].map((r) => r.id));
      for (const r of changed) {
        if (!old.has(r.id) && db[key].some((x) => x.id === r.id))
          throw Error("Record belongs to another workspace.");
        if (key === "notices") {
          const saved = db.notices.find((x) => x.id === r.id);
          r.readBy = [
            ...new Set([
              ...(saved.readBy || []).filter((t) => t !== id),
              ...(r.read ? [id] : []),
            ]),
          ];
          delete r.read;
        }
        if (
          actor.actingTeacherId ||
          [
            "studentMarks",
            "attendance",
            "tasks",
            "lessonPlans",
            "leaveApplications",
          ].includes(key)
        )
          audit(
            db,
            actor,
            old.has(r.id) ? "Updated record" : "Created record",
            key,
            r.id,
            old.get(r.id),
            r,
          );
      }
      if (actor.actingTeacherId)
        for (const r of removed)
          audit(db, actor, "Removed draft", key, r.id, r, null);
      db[key] = [...changed, ...db[key].filter((r) => !ids.has(r.id))];
    }
    db.teacherPreferences[id] = after.preferences;
    return project(db, id);
  });
}
