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
import { isResponsibilityEditableByTeacher } from "../utils/examinationUtils.js";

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
  "teacherRemarks",
  "homework",
  "learningResources",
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
  assignmentSubmissions: ["homework", "assignmentId"],
  assignmentEvaluations: ["homework", "assignmentId"],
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
  const allResponsibilities = (db.examinationResponsibilities || []).filter(
    (r) => r.responsibleTeacherId === id && active(r),
  );
  const visibleExams = (db.examinations || []).filter(
    (e) =>
      e.status !== "Draft" &&
      e.status !== "Archived" &&
      active(e) &&
      allResponsibilities.some((r) => r.examId === e.id),
  );
  const visibleExamIds = new Set(visibleExams.map((e) => e.id));
  const responsibilities = allResponsibilities.filter((r) =>
    visibleExamIds.has(r.examId),
  );
  const respIds = new Set(responsibilities.map((r) => r.id));
  const examClasses = (db.examinationClasses || []).filter(
    (ec) =>
      visibleExamIds.has(ec.examId) &&
      responsibilities.some(
        (r) => r.examId === ec.examId && r.classId === ec.classId,
      ),
  );
  const examSubjects = (db.examinationSubjects || []).filter((es) =>
    responsibilities.some(
      (r) =>
        r.examId === es.examId &&
        r.classId === es.classId &&
        r.subjectId === es.subjectId,
    ),
  );
  const examSubjectIds = new Set(examSubjects.map((es) => es.id));
  const assessmentComponents = (db.assessmentComponents || []).filter(
    (c) =>
      visibleExamIds.has(c.examId) &&
      (!c.examSubjectId || examSubjectIds.has(c.examSubjectId)),
  );
  const examRoster = (db.examinationStudentRoster || []).filter((r) =>
    responsibilities.some(
      (resp) => resp.examId === r.examId && resp.classId === r.classId,
    ),
  );

  const classes = new Set([
    ...assignments.map((a) => a.classId),
    ...responsibilities.map((r) => r.classId),
  ]);
  const subjectIds = new Set([
    ...assignments.map((a) => a.subjectId),
    ...responsibilities.map((r) => r.subjectId),
  ]);
  const rosterStudentIds = new Set(examRoster.map((r) => r.studentId));
  const view = {
    schema: db.schema,
    examinationSchema: db.examinationSchema,
    sessionId: db.sessionId,
    teacherId: id,
    academicSessions: [...db.academicSessions].sort(
      (a, b) => Number(b.id === db.sessionId) - Number(a.id === db.sessionId),
    ),
    teachers: db.teachers.filter((t) => t.id === id),
    teacherAssignments: assignments,
    classes: db.classes.filter((c) => classes.has(c.id)),
    sections: db.sections,
    subjects: db.subjects.filter((s) => subjectIds.has(s.id)),
    students: db.students.filter(
      (s) =>
        (classes.has(s.classId) && s.status === "Active" && active(s)) ||
        rosterStudentIds.has(s.id),
    ),
    attendance: db.attendance.filter(
      (r) => classes.has(r.classId) && active(r),
    ),
    staffAttendancePolicy: db.staffAttendancePolicy,
    gradingSchemes: db.gradingSchemes,
    examinationSettings: db.examinationSettings,
    examinations: visibleExams,
    examinationClasses: examClasses,
    examinationSubjects: examSubjects,
    examinationResponsibilities: responsibilities,
    examinationStudentRoster: examRoster,
    assessmentComponents,
    studentMarks: (db.studentMarks || []).filter(
      (m) =>
        respIds.has(m.responsibilityId) ||
        responsibilities.some(
          (r) =>
            r.examId === m.examId &&
            r.classId === m.classId &&
            r.subjectId === m.subjectId,
        ),
    ),
    marksSubmissions: (db.marksSubmissions || []).filter(
      (s) =>
        respIds.has(s.responsibilityId) ||
        responsibilities.some(
          (r) =>
            r.examId === s.examId &&
            r.classId === s.classId &&
            r.subjectId === s.subjectId,
        ),
    ),
    marksCorrectionRequests: (db.marksCorrectionRequests || []).filter(
      (c) =>
        respIds.has(c.responsibilityId) ||
        responsibilities.some(
          (r) =>
            r.examId === c.examId &&
            r.classId === c.classId &&
            r.subjectId === c.subjectId,
        ),
    ),
    marksRevisionHistory: (db.marksRevisionHistory || []).filter((h) =>
      respIds.has(h.responsibilityId),
    ),
    examinationResults: (db.examinationResults || []).filter(
      (res) =>
        res.published &&
        responsibilities.some(
          (r) => r.examId === res.examId && r.classId === res.classId,
        ),
    ),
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
    view[k] = (db[k] || []).filter(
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
    view[key] = (db[key] || []).filter((r) => ids.has(r[fk]));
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
  "assignmentSubmissions",
  "assignmentEvaluations",
  "learningResources",
  "syllabi",
  "syllabusChapters",
  "syllabusTopics",
  "syllabusProgress",
  "examinationResponsibilities",
  "marksSubmissions",
  "studentMarks",
  "marksCorrectionRequests",
  "marksRevisionHistory",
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
    mutator(after, actor);
    for (const key of writable) {
      const old = new Map((before[key] || []).map((r) => [r.id, r]));
      const next = new Map((after[key] || []).map((r) => [r.id, r]));
      const changed = (after[key] || []).filter(
        (r) => JSON.stringify(old.get(r.id)) !== JSON.stringify(r),
      );
      const removed = (before[key] || []).filter((r) => !next.has(r.id));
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
      if (key === "examinationResponsibilities") {
        for (const r of changed) {
          const prev = old.get(r.id);
          if (!prev) throw Error("Teachers cannot create examination responsibilities.");
          if (r.responsibleTeacherId !== prev.responsibleTeacherId) {
            throw Error("Teachers cannot reassign examination responsibilities.");
          }
          if (["Approved", "Locked"].includes(r.status)) {
            throw Error("Teachers cannot approve or lock examination marks.");
          }
        }
        if (removed.length) {
          throw Error("Teachers cannot remove examination responsibilities.");
        }
      }
      if (key === "marksSubmissions") {
        for (const r of changed) {
          if (["Approved", "Locked"].includes(r.status)) {
            throw Error("Teachers cannot approve or lock marks submissions.");
          }
        }
      }
      if (key === "studentMarks") {
        const respById = new Map(
          before.examinationResponsibilities.map((r) => [r.id, r]),
        );
        for (const r of [...changed, ...removed]) {
          const resp =
            respById.get(r.responsibilityId) ||
            before.examinationResponsibilities.find(
              (x) =>
                x.examId === r.examId &&
                x.classId === r.classId &&
                x.subjectId === r.subjectId,
            );
          if (!resp) {
            throw Error("You are not authorized to enter marks for this class and subject.");
          }
          const exam = before.examinations.find((e) => e.id === resp.examId);
          if (!exam || ["Draft", "Locked", "Archived"].includes(exam.status)) {
            throw Error("Marks cannot be modified for this examination.");
          }
          if (!isResponsibilityEditableByTeacher(resp.status)) {
            throw Error(
              `Marks are ${resp.status} and cannot be edited without Admin review.`,
            );
          }
        }
      }
      const ids = new Set([...changed, ...removed].map((r) => r.id));
      for (const r of changed) {
        if (!old.has(r.id) && (db[key] || []).some((x) => x.id === r.id))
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
      db[key] = [...changed, ...(db[key] || []).filter((r) => !ids.has(r.id))];
    }
    if (JSON.stringify(before.preferences) !== JSON.stringify(after.preferences))
      db.teacherPreferences[id] = after.preferences;
    return project(db, id);
  });
}
