import { teachingPermissions } from "../../src/shared/constants/permissions.js";
import { STORAGE_KEYS } from "../../src/shared/constants/storageKeys.js";
import { today } from "../../src/shared/utils/dates.js";
import { ensureExaminationSchema } from "../../src/shared/services/examinationMigration.js";
import { ensureClerkSchema as ensureLegacyClerkSchema } from "./data/legacyClerkSeed.js";
import { ensureStudentSchema as ensureLegacyStudentSchema } from "./data/legacyStudentSeed.js";
import {
  seed as rawSeed,
  seedPhase2,
  seedPhase3,
  teacherId,
  demoIdentity,
} from "./data/seed.js";
import { getMockPayrollRecords } from "./data/mockPayroll.js";

export function createDemoSchema1() {
  return rawSeed();
}

export function buildDemoWorkspace() {
  const data = rawSeed();
  const args = { ...data, date: today() };
  for (const [key, value] of Object.entries(seedPhase2(args))) {
    data[key] ??= value;
  }
  for (const [key, value] of Object.entries(seedPhase3(args))) {
    data[key] ??= value;
  }
  const createdAt = new Date().toISOString();
  data.users ??= [];
  let demo = data.users.find((x) => x.teacherId === teacherId || x.id === "demo-user");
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
  for (const session of data.academicSessions) {
    session.status ??= session.id === data.sessionId ? "Active" : "Archived";
  }
  data.payrollRecords = getMockPayrollRecords(
    data.teachers[0],
    data.academicSessions[0].name,
  ).map((row) => ({ ...row, sessionId: data.sessionId, status: "Published" }));
  for (const key of ["clerks", "lessonPlans", "auditLogs"]) data[key] ??= [];
  data.teacherPreferences = {
    [teacherId]: {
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
    },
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
  data.cleanSlate = 1;
  ensureExaminationSchema(data);
  ensureLegacyClerkSchema(data);
  ensureLegacyStudentSchema(data);
  return data;
}

export function installDemoWorkspace() {
  const db = buildDemoWorkspace();
  globalThis.localStorage.setItem(
    STORAGE_KEYS.TEACHER_WORKSPACE,
    JSON.stringify(db),
  );
  return db;
}
