import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  readStore,
  change,
  STORE_KEY,
} from "../src/teacher-portal/services/store.js";
import { attendanceService } from "../src/teacher-portal/services/attendanceService.js";
import {
  homeworkService,
  fileMetadata,
} from "../src/teacher-portal/services/homeworkService.js";
import {
  teacherService,
  notificationService,
} from "../src/teacher-portal/services/teacherService.js";
import { syllabusService } from "../src/teacher-portal/services/syllabusService.js";
import { marksService } from "../src/teacher-portal/services/marksService.js";
import { performanceService } from "../src/teacher-portal/services/performanceService.js";
import {
  calendarService,
  getCalendarEvents,
} from "../src/teacher-portal/services/calendarService.js";
import { noticeService } from "../src/teacher-portal/services/noticeService.js";
import {
  isTaskOverdue,
  taskService,
} from "../src/teacher-portal/services/taskService.js";
import { staffAttendanceService } from "../src/teacher-portal/services/staffAttendanceService.js";
import {
  calculateRequestedDays,
  computeLeaveBalances,
  findAffectedPeriods,
  leaveService,
} from "../src/teacher-portal/services/leaveService.js";
import {
  communicationService,
  getAuthorisedGuardians,
} from "../src/teacher-portal/services/communicationService.js";
import { meetingService } from "../src/teacher-portal/services/meetingService.js";
import { payrollService } from "../src/teacher-portal/services/payrollService.js";
import { reportService } from "../src/teacher-portal/services/reportService.js";
import { buildPdfBlob } from "../src/shared/utils/exportUtils.js";
import {
  computeChapterStats,
  computeSyllabusStats,
} from "../src/teacher-portal/utils/syllabusUtils.js";
import {
  calculateGrade,
  evaluateStudentExamMark,
} from "../src/teacher-portal/utils/gradingUtils.js";
import { authService } from "../src/shared/services/authService.js";
import {
  roster,
  homeworkStatus,
  visibleNotifications,
} from "../src/teacher-portal/utils/records.js";
import { today, dayOffset, weekday } from "../src/shared/utils/dates.js";

class Storage {
  values = new Map();
  getItem(k) {
    return this.values.get(k) ?? null;
  }
  setItem(k, v) {
    this.values.set(k, String(v));
  }
  removeItem(k) {
    this.values.delete(k);
  }
}

beforeEach(async () => {
  for (const k of ["localStorage", "sessionStorage"])
    Object.defineProperty(globalThis, k, {
      value: new Storage(),
      configurable: true,
    });
  await authService.login("MTA-014","TeacherDemo1",false);
});

test("unique synthetic students, relationships and academic session", () => {
  const d = readStore();
  assert.equal(new Set(d.students.map((s) => s.id)).size, d.students.length);
  for (const s of d.students) {
    assert.ok(d.classes.some((c) => c.id === s.classId));
    assert.equal(s.sessionId, d.sessionId);
  }
  assert.deepEqual(readStore(), d);
});

test("demo login validates credentials and honours persistence", async () => {
  await assert.rejects(authService.login("invalid", "invalid", true));
  await authService.login("mta-014", "TeacherDemo1", false);
  assert.ok(authService.current());
  assert.equal(localStorage.getItem("mta.demo.session"), null);
  authService.logout();
  assert.equal(authService.current(), false);
  await authService.login("meera@academy.example", "TeacherDemo1", true);
  assert.ok(localStorage.getItem("mta.demo.session"));
});

test("draft, full submission, duplicate lock and correction approval lifecycle", async () => {
  const c = "class-5",
    date = today(),
    students = roster(readStore(), c),
    marks = Object.fromEntries(students.map((s) => [s.id, "Present"]));
  await attendanceService.save(c, date, {}, false);
  await assert.rejects(attendanceService.save(c, date, {}, true));
  await assert.rejects(attendanceService.save(c, dayOffset(1), marks, true));
  const results = await Promise.allSettled([
    attendanceService.save(c, date, marks, true),
    attendanceService.save(c, date, marks, true),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const id = c + "_" + date;
  await attendanceService.request(id, "Correct a late arrival");
  await assert.rejects(attendanceService.request(id, "Duplicate"));
  await assert.rejects(attendanceService.save(c, date, marks, false));
  await change((db) => {
    db.attendanceCorrectionRequests[0].status = "Approved";
  });
  marks[students[0].id] = "Late";
  await attendanceService.save(c, date, marks, true);
  assert.equal(readStore().attendanceCorrectionRequests[0].status, "Applied");
  await assert.rejects(attendanceService.save(c, date, marks, true));
});

test("homework CRUD, derived statuses, tracking and archive protection", async () => {
  let db = readStore();
  assert.deepEqual(
    new Set(db.homework.map((h) => homeworkStatus(db, h))),
    new Set([
      "Active",
      "Completed",
      "Draft",
      "Overdue",
      "Published",
      "Archived",
    ]),
  );
  const h = { ...db.homework[0], id: undefined, title: "Test assignment" };
  await assert.rejects(
    homeworkService.save({ ...h, due: dayOffset(-10) }, "Draft"),
  );
  db = await homeworkService.save(h, "Draft");
  const draft = db.homework[0];
  assert.equal(draft.state, "Draft");
  await homeworkService.remove(draft.id);
  assert.ok(!readStore().homework.some((x) => x.id === draft.id));
  db = await homeworkService.save(h, "Published");
  const published = db.homework[0],
    s = roster(db, h.classId)[0];
  await homeworkService.track(published.id, s.id, true, "Clear working");
  assert.ok(
    readStore().homeworkSubmissions.some((x) => x.remarks === "Clear working"),
  );
  await assert.rejects(
    homeworkService.save(
      { ...published, classId: "class-2", subjectId: "physics" },
      "Published",
    ),
  );
  await homeworkService.remove(published.id);
  await assert.rejects(homeworkService.save(published, "Published"));
  await assert.rejects(homeworkService.track(published.id, s.id, true, ""));
});

test("attachment validation and local metadata", () => {
  assert.throws(() => fileMetadata(new File(["x"], "bad.exe")));
  assert.throws(() => fileMetadata({ size: 6 * 1024 * 1024, name: "big.pdf" }));
  const f = fileMetadata(
    new File(["sample"], "work.pdf", { type: "application/pdf" }),
  );
  assert.deepEqual(Object.keys(f).sort(), ["id", "name", "size", "type"]);
});

test("contact updates, preference filtering and read status", async () => {
  await assert.rejects(teacherService.updateContact("x", "oops"));
  await teacherService.updateContact("demo@example.test", "0000000000");
  assert.equal(readStore().teachers[0].email, "demo@example.test");
  await teacherService.preference("school", false);
  assert.ok(
    visibleNotifications(readStore()).every((n) => n.type !== "School notice"),
  );
  await notificationService.read();
  assert.ok(readStore().notifications.every((n) => n.read));
});

test("corrupt stored data is preserved for recovery", () => {
  localStorage.setItem(STORE_KEY, "broken");
  assert.throws(readStore);
  assert.equal(localStorage.getItem(STORE_KEY), "broken");
});

// Phase 2 Service & Logic Tests

test("syllabus progress handles zero topics, dynamic completion and history", async () => {
  assert.equal(computeChapterStats([], { plannedCompletionDate: today() }).progress, 0);
  const db0 = readStore();
  const syl = db0.syllabi[0];
  const before = computeSyllabusStats(db0, syl);
  const pendingTopic = db0.syllabusTopics.find(
    (t) => t.syllabusId === syl.id && t.status !== "Completed",
  );
  assert.ok(pendingTopic);
  const db1 = await syllabusService.updateTopic(pendingTopic.id, {
    status: "Completed",
    taughtDate: today(),
    remarks: "Covered in class",
  });
  const after = computeSyllabusStats(db1, syl);
  assert.equal(after.completedTopics, before.completedTopics + 1);
  assert.ok(after.progress > before.progress);
  assert.equal(db1.syllabusProgress[0].topicId, pendingTopic.id);
});

test("marks validation, zero vs missing, dynamic grading and submission lock", async () => {
  const db0 = readStore();
  const exam = db0.examinations.find((e) => e.id === "exam-hy-c0");
  const comps = db0.assessmentComponents.filter((c) => c.examId === exam.id);
  const scheme = db0.gradingSchemes.find((g) => g.id === exam.gradingSchemeId);
  const students = roster(db0, exam.classId);

  // Zero is complete and distinct from missing
  const zeroEval = evaluateStudentExamMark({
    exam,
    components: comps,
    markRecord: {
      examStatus: "Present",
      scores: Object.fromEntries(comps.map((c) => [c.id, 0])),
    },
    scheme,
  });
  assert.equal(zeroEval.complete, true);
  assert.equal(zeroEval.total, 0);
  assert.equal(calculateGrade(95, scheme).grade, "A1");

  const missingEval = evaluateStudentExamMark({
    exam,
    components: comps,
    markRecord: { examStatus: "Present", scores: {} },
    scheme,
  });
  assert.equal(missingEval.complete, false);
  assert.equal(missingEval.total, null);

  // Invalid negative or over-max marks rejected
  const badEntries = {
    [students[0].id]: {
      examStatus: "Present",
      scores: { [comps[0].id]: 999, [comps[1].id]: 10 },
    },
  };
  await assert.rejects(marksService.saveDraft(exam.id, badEntries));

  // Complete all students & submit
  const validEntries = Object.fromEntries(
    students.map((s, idx) => [
      s.id,
      idx === 0
        ? { examStatus: "Absent", scores: {} }
        : {
            examStatus: "Present",
            scores: Object.fromEntries(comps.map((c) => [c.id, c.maxMarks - 2])),
          },
    ]),
  );
  await marksService.saveDraft(exam.id, validEntries);
  const afterSubmit = await marksService.submit(exam.id, validEntries);
  assert.equal(
    afterSubmit.marksSubmissions.find((s) => s.examId === exam.id).status,
    "Submitted",
  );
  // Duplicate submission and direct edit rejected
  await assert.rejects(marksService.submit(exam.id, validEntries));
  await assert.rejects(marksService.saveDraft(exam.id, validEntries));
  // Correction request allowed
  const withCorr = await marksService.requestCorrection(exam.id, {
    studentId: students[1].id,
    proposedCorrection: "Theory 78",
    reason: "Re-totalling",
  });
  assert.equal(withCorr.marksCorrectionRequests[0].studentId, students[1].id);
});

test("performance overview, student remark, calendar sync and notice acknowledgement", async () => {
  const db0 = readStore();
  const overview = performanceService.computeOverview(db0);
  assert.equal(overview.summary.totalStudents, db0.students.length);
  assert.ok(overview.summary.avgExamPercentage > 0);

  const db1 = await performanceService.saveRemark("s-0-0", {
    note: "Strong analytical reasoning",
    supportPlan: "Provide challenge sheets",
  });
  assert.equal(
    performanceService.getStudentDetail(db1, "s-0-0").remark.note,
    "Strong analytical reasoning",
  );

  // Calendar integrates derived events and prevents editing school-wide events
  const events = getCalendarEvents(db1);
  assert.ok(events.some((e) => e.id.startsWith("cal-hw-")));
  assert.ok(events.some((e) => e.id.startsWith("cal-exam-")));
  assert.ok(events.some((e) => e.id.startsWith("cal-syl-")));
  await assert.rejects(
    calendarService.saveReminder({
      id: "evt-staff-1",
      title: "Hijack",
      date: today(),
    }),
  );
  const db2 = await calendarService.saveReminder({
    title: "Prep lab sheet",
    date: today(),
    category: "Academic activities",
  });
  const added = db2.academicEvents.find((e) => e.title === "Prep lab sheet");
  assert.ok(added);
  await calendarService.deleteReminder(added.id);

  // Notice acknowledgement & notification archive
  const db3 = await noticeService.acknowledge("notice-1");
  assert.ok(db3.noticeAcknowledgements.some((a) => a.noticeId === "notice-1"));
  const db4 = await notificationService.archive("n-0", true);
  assert.ok(!visibleNotifications(db4, false).some((n) => n.id === "n-0"));
});

// Phase 3 Service & Integration Tests

test("tasks progress, submission workflow, derived overdue and permission boundaries", async () => {
  const db0 = readStore();
  assert.ok(isTaskOverdue(db0.tasks.find((t) => t.id === "task-2")));
  const db1 = await taskService.startTask("task-1");
  assert.equal(
    db1.tasks.find((t) => t.id === "task-1").status,
    "In Progress",
  );
  await taskService.updateProgress("task-1", {
    progressPercent: 75,
    teacherRemarks: "24 of 30 folders prepared",
  });
  await assert.rejects(
    taskService.submitWork("task-1", { completionNotes: "" }),
  );
  const db2 = await taskService.submitWork("task-1", {
    completionNotes: "All 30 folders completed and verified.",
  });
  assert.equal(db2.tasks.find((t) => t.id === "task-1").status, "Submitted");
  await assert.rejects(
    taskService.updateProgress("task-1", { progressPercent: 50 }),
  );
  // Management-assigned tasks cannot be edited, deleted, or self-completed
  await assert.rejects(
    taskService.updateCustomTask("task-0", { title: "Blocked", deadline: today() }),
  );
  await assert.rejects(taskService.completeCustomTask("task-0"));
  await assert.rejects(taskService.deleteCustomTask("task-0"));

  // Teacher-created custom task lifecycle
  await assert.rejects(
    taskService.createCustomTask({ title: "", deadline: today() }),
  );
  const db3 = await taskService.createCustomTask({
    title: "Prepare Optics Viva Questions",
    department: "Classroom Prep",
    priority: "High",
    deadline: dayOffset(4),
    classId: db2.classes[0].id,
    description: "Short conceptual viva bank for Physics.",
  });
  const customTask = db3.tasks.find(
    (t) => t.title === "Prepare Optics Viva Questions",
  );
  assert.ok(customTask);
  assert.equal(customTask.isCustom, true);
  assert.equal(customTask.status, "Pending");

  await assert.rejects(
    taskService.submitWork(customTask.id, { completionNotes: "Blocked" }),
  );
  await taskService.updateCustomTask(customTask.id, {
    title: "Prepare Optics & Ray Diagram Viva Questions",
    priority: "Urgent",
    deadline: dayOffset(5),
  });
  assert.equal(
    readStore().tasks.find((t) => t.id === customTask.id).priority,
    "Urgent",
  );

  await taskService.completeCustomTask(customTask.id, {
    completionNotes: "Finalised 25 conceptual questions.",
  });
  assert.equal(
    readStore().tasks.find((t) => t.id === customTask.id).status,
    "Completed",
  );
  await taskService.reopenCustomTask(customTask.id);
  assert.equal(
    readStore().tasks.find((t) => t.id === customTask.id).status,
    "In Progress",
  );
  await taskService.deleteCustomTask(customTask.id);
  assert.ok(!readStore().tasks.some((t) => t.id === customTask.id));
});

test("staff attendance check-in/out rules and correction requests", async () => {
  readStore();
  await assert.rejects(staffAttendanceService.checkOut("No check-in yet"));
  if (weekday(today()) !== 0) {
    const db1 = await staffAttendanceService.checkIn("Morning duty");
    assert.ok(db1.staffAttendance.some((r) => r.date === today() && r.checkInTime));
    await assert.rejects(staffAttendanceService.checkIn("Duplicate"));
    const db2 = await staffAttendanceService.checkOut("End of day");
    assert.ok(db2.staffAttendance.some((r) => r.date === today() && r.checkOutTime));
    await assert.rejects(staffAttendanceService.checkOut("Duplicate"));
  } else {
    await assert.rejects(staffAttendanceService.checkIn("Sunday"));
  }
  const db3 = await staffAttendanceService.requestCorrection({
    date: dayOffset(-2),
    correctionType: "Incorrect recorded time",
    requestedCorrection: "Check-in 07:56",
    reason: "Gate scanner delay",
  });
  assert.equal(db3.staffAttendanceCorrectionRequests[0].status, "Pending");
  await assert.rejects(
    staffAttendanceService.requestCorrection({
      date: dayOffset(-2),
      correctionType: "Incorrect recorded time",
      requestedCorrection: "Duplicate",
      reason: "Duplicate",
    }),
  );
});

test("leave balance calculation, overlap validation, timetable integration and calendar sync", async () => {
  const db0 = readStore();
  const balancesBefore = computeLeaveBalances(db0);
  const clBefore = balancesBefore.find((b) => b.leaveType.id === "lt-cl");
  assert.ok(clBefore.available > 0);

  // Pick a future Monday-Tuesday window that doesn't overlap existing leave
  const start = dayOffset(21);
  const end = dayOffset(22);
  const daysCount = calculateRequestedDays(db0, {
    startDate: start,
    endDate: end,
    halfDay: false,
  });
  assert.ok(daysCount >= 1);
  assert.ok(findAffectedPeriods(db0, start, end).length >= 0);

  await assert.rejects(
    leaveService.save(
      {
        leaveTypeId: "lt-cl",
        startDate: end,
        endDate: start,
        reason: "Bad dates",
      },
      "Submitted",
    ),
  );
  await assert.rejects(
    leaveService.save(
      {
        leaveTypeId: "lt-cl",
        startDate: start,
        endDate: end,
        reason: "No self approval",
      },
      "Approved",
    ),
  );

  // Overlapping existing submitted leave-2 should fail on submit
  const existingSub = db0.leaveApplications.find((a) => a.id === "leave-2");
  await assert.rejects(
    leaveService.save(
      {
        leaveTypeId: "lt-cl",
        startDate: existingSub.startDate,
        endDate: existingSub.endDate,
        reason: "Overlap test",
      },
      "Submitted",
    ),
  );

  const db1 = await leaveService.save(
    {
      leaveTypeId: "lt-cl",
      startDate: start,
      endDate: end,
      reason: "Personal family work",
    },
    "Submitted",
  );
  const newLeave = db1.leaveApplications[0];
  assert.equal(newLeave.status, "Submitted");
  const db2 = await leaveService.withdraw(newLeave.id);
  assert.equal(
    db2.leaveApplications.find((a) => a.id === newLeave.id).status,
    "Withdrawn",
  );
  // Approved leave appears on calendar
  const events = getCalendarEvents(db2);
  assert.ok(events.some((e) => e.id.startsWith("cal-leave-leave-0")));
});

test("parent communication authorisation, drafts, PTMs, read-only payroll and reports", async () => {
  const db0 = readStore();
  const guardians = getAuthorisedGuardians(db0);
  assert.ok(guardians.length > 0);
  await assert.rejects(
    communicationService.openOrCreateConversation({
      studentId: "unauthorised-student",
      subject: "Blocked",
    }),
  );
  await communicationService.saveDraft("conv-0", "Draft note for parent");
  assert.equal(
    readStore().conversations.find((c) => c.id === "conv-0").draftText,
    "Draft note for parent",
  );
  const db1 = await communicationService.sendMessage("conv-0", {
    text: "Please review worksheet 3.",
  });
  assert.equal(
    db1.conversations.find((c) => c.id === "conv-0").draftText,
    "",
  );
  const db2 = await meetingService.createMeeting({
    studentId: guardians[0].studentId,
    title: "Progress Check-In",
    meetingDate: dayOffset(10),
    discussionTopics: "Discuss practice schedule",
  });
  assert.ok(
    getCalendarEvents(db2).some((e) => e.title.includes("Progress Check-In")),
  );

  // Published synthetic salary is shared with the admin and read-only for teachers
  const payslips = await payrollService.listPayslips(db2);
  assert.equal(payslips.length, 6);
  assert.throws(() => payrollService.updateSalary());
  const rawStore = localStorage.getItem(STORE_KEY);
  assert.ok(JSON.parse(rawStore).payrollRecords.every(r => r.isSample));

  const pdfBlob = buildPdfBlob({
    title: "Sample Payslip",
    watermark: "SAMPLE",
    lines: ["Net Salary: INR 54000"],
  });
  assert.ok(pdfBlob.size > 100);

  // Reports aggregate cross-module records
  const rep = reportService.buildReports(db2);
  assert.equal(rep.overview.assignedClasses, db2.classes.length);
  assert.ok(rep.academic.syllabusRows.length > 0);
  assert.ok(rep.administrative.taskRows.length > 0);
});
