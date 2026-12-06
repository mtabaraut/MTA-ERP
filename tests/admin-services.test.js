import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { authService, homeFor } from "../src/shared/services/authService.js";
import {
  readAdminWorkspace,
  registerPerson,
  saveRecord,
  archiveRecord,
  manageAccount,
  review,
  correctAttendance,
  editPerson,
  approvals,
} from "../src/shared/services/adminService.js";
import { readDatabase, STORE_KEY } from "../src/shared/database/database.js";
import { readTeacherWorkspace } from "../src/shared/database/teacherWorkspace.js";
import { seed } from "../src/teacher-portal/data/seed.js";
import { attendanceService } from "../src/teacher-portal/services/attendanceService.js";
import { homeworkService } from "../src/teacher-portal/services/homeworkService.js";
import { taskService } from "../src/teacher-portal/services/taskService.js";
import { marksService } from "../src/teacher-portal/services/marksService.js";
import { leaveService } from "../src/teacher-portal/services/leaveService.js";
import { syllabusService } from "../src/teacher-portal/services/syllabusService.js";
import { getCalendarEvents } from "../src/teacher-portal/services/calendarService.js";
import {
  canInitiateExternalContact,
  getParentDirectory,
} from "../src/teacher-portal/services/communicationService.js";
import { today, dayOffset, weekday } from "../src/shared/utils/dates.js";

class Storage {
  data = new Map();
  getItem(k) {
    return this.data.get(k) ?? null;
  }
  setItem(k, v) {
    this.data.set(k, String(v));
  }
  removeItem(k) {
    this.data.delete(k);
  }
}
const admin = () => authService.login("admin", "AdminDemo1", false);
const signIn = (c) => authService.login(c.loginId, c.temporaryPassword, false);
beforeEach(async () => {
  for (const k of ["localStorage", "sessionStorage"])
    Object.defineProperty(globalThis, k, {
      value: new Storage(),
      configurable: true,
    });
  await admin();
});
async function classroom() {
  const teacher = await registerPerson("teacher", { name: "Demo Teacher" });
  const cls = await saveRecord("classes", {
    name: "IX",
    sectionId: "section-A",
    capacity: 25,
  });
  const subject = await saveRecord("subjects", { name: "Applied Mathematics" });
  const assignment = await saveRecord("teacherAssignments", {
    teacherId: teacher.profileId,
    classId: cls,
    subjectId: subject,
    assignmentType: "Class Teacher",
  });
  const student = await registerPerson("student", {
    name: "Demo Learner",
    classId: cls,
    guardianName: "Demo Guardian",
  });
  return { teacher, cls, subject, assignment, student };
}
test("0. Clean slate starts with Super Admin and structural defaults only", () => {
  const fresh = readAdminWorkspace();
  assert.deepEqual(
    fresh.users.map((u) => [u.id, u.loginId, u.role]),
    [["super-admin", "admin", "admin"]],
  );
  for (const col of [
    "teachers",
    "clerks",
    "students",
    "classes",
    "subjects",
    "teacherAssignments",
    "attendance",
    "homework",
    "tasks",
    "payrollRecords",
    "leaveApplications",
    "conversations",
    "notices",
    "examinations",
    "studentMarks",
    "feeStructures",
    "feePayments",
    "admissionEnquiries",
    "certificateRecords",
    "learningResources",
  ]) {
    assert.equal(fresh[col].length, 0, `expected ${col} to start empty`);
  }
  assert.ok(fresh.academicSessions.length >= 1);
  assert.ok(fresh.sections.length >= 2);
  assert.ok(fresh.leaveTypes.length >= 1);
  assert.ok(fresh.gradingSchemes.length >= 1);
  assert.ok(fresh.feeCategories.length >= 1);
  assert.ok(fresh.certificateTemplates.length >= 1);
});
test("1. Register and sign in with one-time teacher credentials", async () => {
  const user = await registerPerson("teacher", { name: "Demo Teacher" });
  assert.ok(!localStorage.getItem(STORE_KEY).includes(user.temporaryPassword));
  await signIn(user);
  assert.equal(readTeacherWorkspace().teachers[0].name, "Demo Teacher");
  assert.equal(homeFor(authService.getSession()), "/google-setup");
});
test("2–3. Allocations, attendance choices and one shared student enrolment", async () => {
  const { teacher, cls, subject, student, assignment } = await classroom();
  await signIn(teacher);
  let view = readTeacherWorkspace();
  assert.deepEqual(
    view.classes.map((c) => c.id),
    [cls],
  );
  assert.deepEqual(
    view.subjects.map((s) => s.id),
    [subject],
  );
  assert.equal(view.students[0].id, student.profileId);
  assert.equal(view.guardianRelationships[0].studentId, student.profileId);
  await homeworkService.save(
    {
      classId: cls,
      subjectId: subject,
      title: "Math practice",
      description: "Practice",
      instructions: "Solve",
      assigned: today(),
      due: today(),
      maxMarks: 10,
      attachments: [],
    },
    "Published",
  );
  await admin();
  assert.equal(readAdminWorkspace().homework[0].teacherId, teacher.profileId);
  await archiveRecord("teacherAssignments", assignment, "Allocation ended");
  await signIn(teacher);
  view = readTeacherWorkspace();
  assert.equal(view.classes.length, 0);
  assert.equal(view.students.length, 0);
  await admin();
  assert.equal(readAdminWorkspace().homework[0].title, "Math practice");
});
test("4. Submitted attendance, reasoned correction and historical enrolment", async () => {
  const { teacher, student, cls } = await classroom();
  await signIn(teacher);
  await attendanceService.save(
    cls,
    today(),
    { [student.profileId]: "Present" },
    true,
  );
  await admin();
  const id = cls + "_" + today();
  await assert.rejects(
    correctAttendance(
      "attendance",
      id,
      { studentId: student.profileId, status: "Late" },
      "",
    ),
  );
  await correctAttendance(
    "attendance",
    id,
    { studentId: student.profileId, status: "Late" },
    "Verified the class register",
  );
  await signIn(teacher);
  assert.equal(
    readTeacherWorkspace().attendance[0].marks[student.profileId],
    "Late",
  );
  await admin();
  const transferCls = await saveRecord("classes", {
    name: "X",
    sectionId: "section-B",
    capacity: 30,
  });
  await editPerson(
    "student",
    student.profileId,
    { name: "Demo Learner", classId: transferCls },
    "Transferred",
  );
  assert.equal(
    readAdminWorkspace().studentEnrollments.filter(
      (s) => s.studentId === student.profileId,
    ).length,
    2,
  );
});
test("5. Assigned task, teacher submission, management review and feedback", async () => {
  const { teacher } = await classroom();
  const task = await saveRecord("tasks", {
    title: "Prepare worksheets",
    deadline: today(),
    teacherId: teacher.profileId,
  });
  await signIn(teacher);
  await taskService.submitWork(task, {
    completionNotes: "Prepared worksheets",
  });
  await admin();
  assert.ok(approvals(readAdminWorkspace()).some((a) => a.id === task));
  await review("tasks", task, "Approve", "Checked workbook");
  await signIn(teacher);
  assert.equal(readTeacherWorkspace().tasks[0].status, "Completed");
  assert.equal(
    readTeacherWorkspace().taskReviews[0].remarks,
    "Checked workbook",
  );
  await assert.rejects(
    taskService.updateProgress(task, { progressPercent: 50 }),
  );
});
test("6. Examination allocation, marks submission, approval and approved lock", async () => {
  const { teacher, cls, student, subject } = await classroom();
  const exam = await saveRecord("examinations", {
    name: "Mathematics assessment",
    classId: cls,
    subjectId: subject,
    examDate: today(),
    marksEntryDeadline: today(),
    components: [{ name: "Theory", maxMarks: 20 }],
  });
  await signIn(teacher);
  const view = readTeacherWorkspace(),
    component = view.assessmentComponents[0];
  assert.equal(view.examinations[0].id, exam);
  await marksService.submit(exam, {
    [student.profileId]: { scores: { [component.id]: 18 } },
  });
  await admin();
  await review("marksSubmissions", "sub-" + exam, "Approve", "Scores verified");
  await signIn(teacher);
  assert.equal(readTeacherWorkspace().marksSubmissions[0].status, "Approved");
  await assert.rejects(marksService.saveDraft(exam, {}));
});
test("7. Approved leave appears in attendance, calendar, balance and feedback", async () => {
  const { teacher } = await classroom();
  await signIn(teacher);
  let date = dayOffset(12);
  while (
    !weekday(date) ||
    readTeacherWorkspace().academicEvents.some(
      (e) => e.date === date && e.category === "Holidays",
    )
  )
    date = dayOffset(1, date);
  const view = await leaveService.save(
    {
      leaveTypeId: "lt-cl",
      startDate: date,
      endDate: date,
      reason: "Family event",
      attachments: [],
    },
    "Submitted",
  );
  const id = view.leaveApplications[0].id;
  await admin();
  await review("leaveApplications", id, "Approve", "Cover arranged");
  await signIn(teacher);
  const result = readTeacherWorkspace();
  assert.equal(result.leaveApplications[0].status, "Approved");
  assert.equal(
    result.staffAttendance.find((a) => a.date === date).status,
    "On Leave",
  );
  assert.ok(
    getCalendarEvents(result).some(
      (e) => e.date === date && e.category === "Personal leave",
    ),
  );
  assert.equal(result.leaveApprovals[0].managementRemarks, "Cover arranged");
});
test("8. Read-only preview, attributed administrative write and preserved identity", async () => {
  const { teacher, cls } = await classroom();
  await authService.openTeacher(teacher.profileId, "Preview");
  await assert.rejects(
    attendanceService.save(cls, today(), {}, false),
    /read-only/,
  );
  authService.exitContext();
  await authService.openTeacher(teacher.profileId, "Administrative");
  await attendanceService.save(cls, today(), {}, false);
  assert.equal(authService.getSession().userId, "super-admin");
  authService.exitContext();
  const a = readAdminWorkspace().auditLogs.find(
    (a) => a.entityType === "attendance",
  );
  assert.equal(a.actorId, "super-admin");
  assert.equal(a.actingTeacherId, teacher.profileId);
});
test("9. Clerk and student accounts, permissions and role routing", async () => {
  const clerk = await registerPerson("clerk", {
    name: "Demo Clerk",
    permissions: ["Student registration"],
  });
  await signIn(clerk);
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  assert.throws(readAdminWorkspace);
  await assert.rejects(registerPerson("teacher", { name: "Unauthorized" }));
  await admin();
  const { student } = await classroom();
  await signIn(student);
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  await authService.changePassword(student.temporaryPassword, "StudentStrong#2026");
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  assert.throws(readTeacherWorkspace);
});
test("10. Versioned migration preserves existing records and survives repeated reads", async () => {
  const old = seed();
  old.teachers = [{ id: "t-old", name: "Prior Teacher" }];
  old.homework = [{ id: "hw-old", title: "Saved before migration", teacherId: "t-old" }];
  old.lessonPlans = [
    { id: "old-plan", title: "Prior plan", teacherId: "t-old" },
  ];
  delete old.tasks;
  localStorage.setItem(STORE_KEY, JSON.stringify(old));
  let db = readDatabase();
  assert.equal(db.schema, 2);
  assert.equal(db.homework[0].title, "Saved before migration");
  assert.equal(db.lessonPlans[0].id, "old-plan");
  assert.ok(Array.isArray(db.tasks));
  const serialized = localStorage.getItem(STORE_KEY);
  assert.deepEqual(readDatabase(), db);
  assert.equal(localStorage.getItem(STORE_KEY), serialized);
});
test("11. Revocation invalidates an existing session and preserves records after reactivation", async () => {
  const { teacher } = await classroom();
  await signIn(teacher);
  const token = sessionStorage.getItem("mta.demo.session");
  await admin();
  await manageAccount(
    teacher.userId,
    "status",
    "Inactive",
    "Employment paused",
  );
  await assert.rejects(signIn(teacher));
  sessionStorage.setItem("mta.demo.session", token);
  assert.equal(authService.getSession(), null);
  assert.throws(readTeacherWorkspace);
  await admin();
  await manageAccount(teacher.userId, "status", "Active", "Staff returned");
  await signIn(teacher);
  assert.equal(readTeacherWorkspace().teacherAssignments.length, 1);
});
test("12. Teacher service access is restricted to own records and allocations", async () => {
  const { teacher } = await classroom();
  await signIn(teacher);
  await assert.rejects(
    authService.openTeacher("teacher-meera", "Administrative"),
  );
  assert.throws(readAdminWorkspace);
  await assert.rejects(taskService.startTask("task-0"));
  await assert.rejects(attendanceService.save("class-0", today(), {}, false));
  await assert.rejects(marksService.saveDraft("exam-ut1-c0", {}));
  assert.ok(!readTeacherWorkspace().payrollRecords.length);
});
test("Timetable, syllabus progress, targeted notices and payslips share records", async () => {
  const { teacher, cls, subject } = await classroom();
  const base = {
    teacherId: teacher.profileId,
    classId: cls,
    subjectId: subject,
  };
  const tt = {
    ...base,
    day: 1,
    period: 1,
    start: "08:10",
    end: "08:50",
    room: "Room Demo",
  };
  await saveRecord("timetables", tt);
  await assert.rejects(saveRecord("timetables", tt), /conflict/);
  const syl = await saveRecord("syllabi", {
    ...base,
    title: "Algebra",
    plannedCompletionDate: today(),
  });
  const ch = await saveRecord("syllabusChapters", {
    syllabusId: syl,
    title: "Equations",
  });
  const topic = await saveRecord("syllabusTopics", {
    chapterId: ch,
    title: "Solving equations",
  });
  await saveRecord("notices", {
    title: "Math meeting",
    teacherId: teacher.profileId,
    content: "Friday meeting",
  });
  await saveRecord("payrollRecords", {
    teacherId: teacher.profileId,
    monthKey: today().slice(0, 7),
    basic: 1000,
    allowances: 200,
    deduction: 50,
    status: "Published",
  });
  await signIn(teacher);
  let view = readTeacherWorkspace();
  assert.equal(view.timetables.length, 1);
  assert.equal(view.payrollRecords[0].netSalary, 1150);
  assert.ok(view.notifications.some((n) => n.title === "Math meeting"));
  await syllabusService.updateTopic(topic, { status: "Completed" });
  await admin();
  assert.equal(
    readAdminWorkspace().syllabusTopics.find((t) => t.id === topic).status,
    "Completed",
  );
});
test("Teacher permission edits take effect, lesson revisions can be resubmitted and a reviewed lesson can be conducted", async () => {
  const { teacher, assignment } = await classroom();
  const { lessonPlanService } =
    await import("../src/teacher-portal/services/lessonPlanService.js");
  const input = {
    assignment,
    title: "Graphing",
    content: "Plot linear equations",
    date: today(),
  };
  await signIn(teacher);
  const db = await lessonPlanService.submit(input);
  const id = db.lessonPlans[0].id;
  await admin();
  await review("lessonPlans", id, "Request changes", "Include an assessment");
  await signIn(teacher);
  assert.equal(
    readTeacherWorkspace().lessonPlans[0].feedback,
    "Include an assessment",
  );
  await lessonPlanService.submit({ ...input, content: "Plot and assess" }, id);
  await admin();
  await review("lessonPlans", id, "Approve", "Ready to teach");
  await signIn(teacher);
  await lessonPlanService.conduct(id);
  await admin();
  assert.equal(
    readAdminWorkspace().lessonPlans.find((l) => l.id === id).status,
    "Conducted",
  );
  await manageAccount(
    teacher.userId,
    "permissions",
    [],
    "Observation duties only",
  );
  await signIn(teacher);
  await assert.rejects(lessonPlanService.submit(input), /permission/);
});
test("Placeholder previews preserve the administrator and deny management writes", async () => {
  const clerk = await registerPerson("clerk", { name: "Preview Clerk" });
  await authService.openPlaceholder("clerk", clerk.profileId);
  assert.equal(authService.getSession().actingRole, "clerk");
  assert.equal(authService.getSession().userId, "super-admin");
  await assert.rejects(registerPerson("student", { name: "Wrong context" }));
  authService.exitContext();
  assert.ok(readAdminWorkspace().clerks.some((c) => c.id === clerk.profileId));
});
test("A session's working week, vacation and holidays affect working-day calculations", async () => {
  const { schoolWorkingDay } = await import("../src/shared/utils/dates.js");
  const sessionId = await saveRecord("academicSessions", {
    name: "Demo short term",
    startDate: "2030-01-01",
    endDate: "2030-03-31",
    workingDays: [1, 2, 3, 4, 5],
    vacationStart: "2030-01-07",
    vacationEnd: "2030-01-11",
    status: "Active",
  });
  await saveRecord("academicEvents", {
    title: "School holiday",
    date: "2030-01-14",
    category: "Holidays",
    sessionId,
  });
  const db = readAdminWorkspace();
  assert.equal(schoolWorkingDay(db, "2030-01-07"), false);
  assert.equal(schoolWorkingDay(db, "2030-01-12"), false);
  assert.equal(schoolWorkingDay(db, "2030-01-14"), false);
  assert.equal(schoolWorkingDay(db, "2030-01-15"), true);
});
test("An initial teaching allocation and account are created atomically", async () => {
  const { cls, subject } = await classroom();
  const input = {
    name: "Demo Initial Teacher",
    classId: cls,
    subjectId: subject,
  };
  const before = readAdminWorkspace();
  await assert.rejects(
    registerPerson("teacher", { ...input, classTeacher: true }),
  );
  assert.equal(readAdminWorkspace().users.length, before.users.length);
  const credentials = await registerPerson("teacher", input);
  await signIn(credentials);
  assert.equal(
    readTeacherWorkspace().teacherAssignments[0].classId,
    input.classId,
  );
});

test("Parent Contact Directory syncs live with Admin registration, edits, transfers, archiving and teacher access", async () => {
  const { teacher, cls, subject, assignment } = await classroom();
  const otherTeacher = await registerPerson("teacher", { name: "Unrelated Teacher" });
  const stuWithPhone = await registerPerson("student", {
    name: "Nikhil Sharma",
    classId: cls,
    guardianName: "Mr. Ramesh Sharma",
    relationship: "Father",
    phone: "9810554321",
  });
  const stuMissingPhone = await registerPerson("student", {
    name: "Kavya Verma",
    classId: cls,
    guardianName: "Mrs. Sunita Verma",
    relationship: "Mother",
  });

  // Assigned teacher sees both active students and live Call/WhatsApp links
  await signIn(teacher);
  let dir = getParentDirectory(readTeacherWorkspace());
  const nikhil = dir.entries.find((e) => e.student.id === stuWithPhone.profileId);
  const kavya = dir.entries.find((e) => e.student.id === stuMissingPhone.profileId);
  assert.ok(nikhil);
  assert.equal(nikhil.primaryContact.guardianName, "Mr. Ramesh Sharma");
  assert.equal(nikhil.primaryContact.phone.telHref, "tel:+919810554321");
  assert.equal(nikhil.primaryContact.phone.whatsappUrl, "https://wa.me/919810554321");
  assert.ok(kavya);
  assert.equal(kavya.primaryContact.phone.status, "missing");
  assert.equal(canInitiateExternalContact({ contact: kavya.primaryContact }), false);

  // Admin updates parent name & phone -> Teacher directory updates automatically
  await admin();
  await editPerson(
    "student",
    stuWithPhone.profileId,
    {
      name: "Nikhil Sharma",
      classId: cls,
      guardianName: "Mrs. Asha Sharma",
      relationship: "Mother",
      phone: "+91 9810998877",
    },
    "Updated primary guardian and mobile number",
  );
  await signIn(teacher);
  dir = getParentDirectory(readTeacherWorkspace());
  const updated = dir.entries.find((e) => e.student.id === stuWithPhone.profileId);
  assert.equal(updated.primaryContact.guardianName, "Mrs. Asha Sharma");
  assert.equal(updated.primaryContact.relationship, "Mother");
  assert.equal(updated.primaryContact.phone.telHref, "tel:+919810998877");
  assert.equal(updated.primaryContact.phone.whatsappUrl, "https://wa.me/919810998877");

  // Preview Mode blocks external contact actions
  await admin();
  await authService.openTeacher(teacher.profileId, "Preview");
  assert.equal(
    canInitiateExternalContact({
      contact: updated.primaryContact,
      session: authService.getSession(),
    }),
    false,
  );
  authService.exitContext();

  // Unassigned teacher cannot access unrelated class contacts
  await signIn(otherTeacher);
  assert.equal(getParentDirectory(readTeacherWorkspace()).entries.length, 0);

  // Transferring student to another class or removing class assignment removes access cleanly
  await admin();
  const otherCls = await saveRecord("classes", {
    name: "XI",
    sectionId: "section-B",
    capacity: 25,
  });
  await editPerson(
    "student",
    stuMissingPhone.profileId,
    { name: "Kavya Verma", classId: otherCls },
    "Section transfer",
  );
  await signIn(teacher);
  dir = getParentDirectory(readTeacherWorkspace());
  assert.equal(
    dir.entries.some((e) => e.student.id === stuMissingPhone.profileId),
    false,
  );

  // Removing teacher assignment removes remaining contacts
  await admin();
  await archiveRecord("teacherAssignments", assignment, "Allocation ended");
  await signIn(teacher);
  assert.equal(getParentDirectory(readTeacherWorkspace()).entries.length, 0);
  // Prevent unused import lint on subject
  assert.ok(subject);
});
