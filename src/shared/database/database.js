import { seed } from "../../teacher-portal/data/seed.js";
import {
  DEFAULT_GRADING_SCHEMES,
  DEFAULT_LEAVE_TYPES,
  DEFAULT_SECTIONS,
  DEFAULT_SETTINGS,
  DEFAULT_STAFF_ATTENDANCE_POLICY,
  buildDefaultAcademicSessions,
} from "./defaults.js";
import { today } from "../utils/dates.js";
import {
  readJsonStore,
  writeJsonStore,
  withStoreLock,
} from "../utils/storage.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import { getFirebaseAuth, isFirebaseConfigured } from "../../config/firebase/index.js";
import { cloudData, commitCloudChange, startCloudWorkspace } from "./cloudWorkspace.js";
import { ensureExaminationSchema } from "../services/examinationMigration.js";
import { ensureClerkSchema } from "../services/clerkMigration.js";
import { ensureStudentSchema } from "../services/studentMigration.js";

export const STORE_KEY = STORAGE_KEYS.TEACHER_WORKSPACE;
export const CHANGE_EVENT = "mta-workspace-change";
export const defaultPreferences = {
  attendance: true,
  homework: true,
  school: true,
  timetable: true,
  syllabus: true,
  examinations: true,
  calendar: true,
  tasks: true,
  leave: true,
  communication: true,
  staffAttendance: true,
  language: "en-IN",
};
export const uid = () => crypto.randomUUID();

const EMPTY_COLLECTIONS = [
  "teachers",
  "clerks",
  "subjects",
  "classes",
  "teacherAssignments",
  "students",
  "studentCounters",
  "studentEnrollments",
  "guardianRelationships",
  "attendance",
  "attendanceCorrectionRequests",
  "timetables",
  "homework",
  "homeworkSubmissions",
  "syllabi",
  "syllabusChapters",
  "syllabusTopics",
  "syllabusProgress",
  "studentMarks",
  "marksSubmissions",
  "marksCorrectionRequests",
  "marksAuditLogs",
  "academicEvents",
  "notices",
  "noticeAcknowledgements",
  "notifications",
  "tasks",
  "taskSubmissions",
  "taskReviews",
  "taskActivity",
  "staffAttendance",
  "staffAttendanceCorrectionRequests",
  "leaveBalances",
  "leaveApplications",
  "leaveApprovals",
  "conversations",
  "messages",
  "parentTeacherMeetings",
  "teacherReviews",
  "teacherRemarks",
  "payrollRecords",
  "lessonPlans",
  "auditLogs",
  "activity",
];

function migrate(data) {
  if (
    data.schema !== 1 ||
    !Array.isArray(data.classes) ||
    !Array.isArray(data.teachers)
  )
    throw Error(
      "Unsupported or damaged school workspace. The saved copy is preserved.",
    );

  const defaults = buildDefaultAcademicSessions(today());
  if (!Array.isArray(data.academicSessions) || !data.academicSessions.length) {
    data.sessionId ??= defaults.sessionId;
    data.academicSessions = defaults.academicSessions;
  } else {
    data.sessionId ??= data.academicSessions[0].id;
  }

  for (const key of EMPTY_COLLECTIONS) data[key] ??= [];
  if (!Array.isArray(data.sections) || !data.sections.length) {
    data.sections = DEFAULT_SECTIONS.map((s) => ({ ...s }));
  }
  if (!Array.isArray(data.leaveTypes) || !data.leaveTypes.length) {
    data.leaveTypes = DEFAULT_LEAVE_TYPES.map((t) => ({ ...t }));
  }
  if (!Array.isArray(data.gradingSchemes) || !data.gradingSchemes.length) {
    data.gradingSchemes = DEFAULT_GRADING_SCHEMES.map((s) => ({
      ...s,
      bands: s.bands.map((b) => ({ ...b })),
    }));
  }
  data.staffAttendancePolicy ??= { ...DEFAULT_STAFF_ATTENDANCE_POLICY };
  data.settings ??= { ...DEFAULT_SETTINGS };

  const createdAt = new Date().toISOString();
  data.users ??= [];
  if (!data.users.some((u) => u.id === "super-admin" || u.role === "admin")) {
    data.users.push({
      id: "super-admin",
      role: "admin",
      name: "School Administrator",
      loginId: "admin",
      status: "Active",
      createdAt,
      permissions: [],
      revision: 1,
      passwordChangeRequired: false,
      salt: "admin-local-seed",
      verifier:
        "5d4e72e7ccab8de01364405145441e880d727a4daee37b8c0284b4b5a7bb511d",
    });
  }

  if (!data.studentEnrollments.length && data.students.length) {
    data.studentEnrollments = data.students.map((s) => ({
      id: "enrol-" + s.id,
      studentId: s.id,
      classId: s.classId,
      sessionId: s.sessionId,
      status: s.status,
    }));
  }
  for (const session of data.academicSessions)
    session.status ??= session.id === data.sessionId ? "Active" : "Archived";

  data.teacherPreferences ??= {};
  for (const t of data.teachers) {
    data.teacherPreferences[t.id] ??= {
      ...defaultPreferences,
      ...data.preferences,
    };
  }
  delete data.preferences;

  const fallbackTeacherId = data.teachers[0]?.id || "";
  if (fallbackTeacherId) {
    data.activity.forEach((r) => (r.teacherId ??= fallbackTeacherId));
    data.notices.forEach((r) => {
      if (!r.readBy) r.readBy = r.read ? [fallbackTeacherId] : [];
      delete r.read;
    });
  } else {
    data.notices.forEach((r) => {
      r.readBy ??= [];
      delete r.read;
    });
  }

  data.schema = 2;
  data.cleanSlate = 1;
  ensureExaminationSchema(data);
  ensureClerkSchema(data);
  ensureStudentSchema(data);
  return data;
}

export function readDatabase() {
  if (isFirebaseConfigured()) return structuredClone(cloudData());
  if (typeof document !== "undefined" && import.meta.env?.MODE !== "test") throw Error("Firebase configuration is required to access school records.");
  const saved = readJsonStore(STORE_KEY);
  if (saved?.schema === 2) {
    if (
      saved.examinationSchema === 1 &&
      saved.clerkSchema === 1 &&
      saved.studentSchema === 1
    )
      return saved;
    const upgraded = ensureStudentSchema(
      ensureClerkSchema(ensureExaminationSchema(saved)),
    );
    writeJsonStore(STORE_KEY, upgraded);
    return upgraded;
  }
  const data = migrate(saved ?? seed());
  writeJsonStore(STORE_KEY, data);
  return data;
}

export async function hydrateDatabaseFromFirestore() {
  if (!isFirebaseConfigured()) return readDatabase();
  const user = getFirebaseAuth().currentUser;
  if (!user) throw Error("Sign in to load school records.");
  return startCloudWorkspace(user);
}

export async function transaction(operation) {
  if (isFirebaseConfigured()) return withStoreLock(STORE_KEY, () => commitCloudChange(operation));
  return withStoreLock(STORE_KEY, async () => {
    const db = readDatabase();
    const result = await operation(db);
    writeJsonStore(STORE_KEY, db);
    if (typeof window !== "undefined")
      window.dispatchEvent(new Event(CHANGE_EVENT));
    return result;
  });
}

export function audit(
  db,
  actor,
  action,
  entityType,
  entityId,
  previous,
  updated,
  reason = "",
) {
  const clean = (value) =>
    value == null
      ? null
      : JSON.parse(
          JSON.stringify(value, (k, v) =>
            [
              "verifier",
              "salt",
              "password",
              "temporaryPassword",
              "photo",
            ].includes(k)
              ? undefined
              : v,
          ),
        );
  db.auditLogs.unshift({
    id: uid(),
    actorId: actor.userId,
    actingTeacherId: actor.actingTeacherId || null,
    action,
    entityType,
    entityId,
    timestamp: new Date().toISOString(),
    previous: clean(previous),
    updated: clean(updated),
    reason,
  });
}
