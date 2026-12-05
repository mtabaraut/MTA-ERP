import { teachingPermissions } from "../constants/permissions.js";
import {
  seed,
  seedPhase2,
  seedPhase3,
  teacherId,
  demoIdentity,
} from "../../teacher-portal/data/seed.js";
import { getMockPayrollRecords } from "../../teacher-portal/data/mockPayroll.js";
import { today } from "../utils/dates.js";
import {
  readJsonStore,
  writeJsonStore,
  withStoreLock,
} from "../utils/storage.js";
import { STORAGE_KEYS } from "../constants/storageKeys.js";
import { isFirebaseConfigured } from "../../config/firebase/index.js";
import {
  SCHOOL_WORKSPACE_ID,
  loadWorkspaceFromFirestore,
  syncWorkspaceToFirestore,
} from "../../teacher-portal/services/firestoreSync.js";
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

function migrate(data) {
  if (
    data.schema !== 1 ||
    !Array.isArray(data.classes) ||
    !Array.isArray(data.teachers)
  )
    throw Error(
      "Unsupported or damaged school workspace. The saved copy is preserved.",
    );
  const args = { ...data, date: today() };
  {
    for (const [key, value] of Object.entries(seedPhase2(args)))
      data[key] ??= value;
  }
  {
    for (const [key, value] of Object.entries(seedPhase3(args)))
      data[key] ??= value;
  }
  const createdAt = new Date().toISOString();
  data.users ??= [];
  let demo = data.users.find((x) => x.teacherId === teacherId);
  if (!demo) {
    demo = { id: "demo-user", teacherId, role: "teacher" };
    data.users.push(demo);
  }
  Object.assign(demo, {
    profileId: teacherId,
    loginId: demoIdentity.employeeId,
    status: "Active",
    createdAt,
    permissions: teachingPermissions,
    revision: 1,
    passwordChangeRequired: false,
    salt: "teacher-local-seed",
    verifier:
      "e16d91a1374ed79b3a8495ca0aa1f09e64e8e396b1709f4c00179974cb195c0c",
  });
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
  data.studentEnrollments = data.students.map((s) => ({
    id: "enrol-" + s.id,
    studentId: s.id,
    classId: s.classId,
    sessionId: s.sessionId,
    status: s.status,
  }));
  for (const session of data.academicSessions)
    session.status ??= session.id === data.sessionId ? "Active" : "Archived";
  data.payrollRecords = getMockPayrollRecords(
    data.teachers[0],
    data.academicSessions[0].name,
  ).map((row) => ({ ...row, sessionId: data.sessionId, status: "Published" }));
  for (const key of ["clerks", "lessonPlans", "auditLogs"]) data[key] ??= [];
  data.teacherPreferences = {
    [teacherId]: { ...defaultPreferences, ...data.preferences },
  };
  delete data.preferences;
  data.settings = {
    schoolName: "Mother Teresa Academy",
    timeZone: "Asia/Kolkata",
    workingDays: "Monday–Saturday",
  };
  data.activity.forEach((r) => (r.teacherId ??= teacherId));
  data.notices.forEach((r) => {
    r.readBy = r.read ? [teacherId] : [];
    delete r.read;
  });
  data.schema = 2;
  ensureExaminationSchema(data);
  ensureClerkSchema(data);
  ensureStudentSchema(data);
  return data;
}

export function readDatabase() {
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
  const remote = await loadWorkspaceFromFirestore({
    workspaceId: SCHOOL_WORKSPACE_ID,
    seedFactory: () => migrate(seed()),
  });
  const data = remote?.schema === 2 ? remote : migrate(remote ?? seed());
  writeJsonStore(STORE_KEY, data);
  return data;
}

export async function transaction(operation) {
  return withStoreLock(STORE_KEY, async () => {
    let db;
    if (isFirebaseConfigured()) {
      const cached = readJsonStore(STORE_KEY);
      db =
        cached?.schema === 2 ? cached : await hydrateDatabaseFromFirestore();
    } else {
      db = readDatabase();
    }
    const prevDb = isFirebaseConfigured() ? structuredClone(db) : null;
    const result = await operation(db);
    if (isFirebaseConfigured()) {
      await syncWorkspaceToFirestore(prevDb, db, {
        workspaceId: SCHOOL_WORKSPACE_ID,
      });
    }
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
