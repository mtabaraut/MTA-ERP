import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { authService, homeFor } from "../src/shared/services/authService.js";
import {
  approvals,
  manageAccount,
  readAdminWorkspace,
  registerPerson,
  review,
} from "../src/shared/services/adminService.js";
import { readDatabase } from "../src/shared/database/database.js";
import { readTeacherWorkspace } from "../src/shared/database/teacherWorkspace.js";
import { attendanceService } from "../src/teacher-portal/services/attendanceService.js";
import { homeworkService } from "../src/teacher-portal/services/homeworkService.js";
import { marksService } from "../src/teacher-portal/services/marksService.js";
import { uploadFiles } from "../src/shared/services/fileService.js";
import { updateOfficialStudentPhoto } from "../src/shared/services/studentPhotoService.js";
import {
  readStudentWorkspace,
  saveStudentAssignmentSubmission,
  submitProfileCorrectionRequest,
  submitStudentDocumentRequest,
} from "../src/shared/services/studentPortalService.js";
import { collectStudentFee } from "../src/shared/services/clerkFeeService.js";
import {
  createStudentViaClerk,
  promoteStudentsViaClerk,
} from "../src/shared/services/clerkAdmissionsService.js";
import {
  publishTimetableViaClerk,
  readClerkWorkspace,
  saveExamScheduleSlot,
  saveTimetableSlotViaClerk,
} from "../src/shared/services/clerkOperationsService.js";
import {
  finaliseExamination,
  publishExaminationResults,
  reviewResponsibility,
  saveExaminationWizard,
} from "../src/shared/services/examinationService.js";
import {
  generateCertificatePdf,
  generateExamDateSheetPdf,
  generateFeeReceiptPdf,
  generateIdCardsPdf,
} from "../src/shared/utils/clerkPdfExport.js";
import { installDemoWorkspace } from "./fixtures/seedDemoWorkspace.js";
import { dayOffset, today } from "../src/shared/utils/dates.js";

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
  globalThis.localStorage = new Storage();
  globalThis.sessionStorage = new Storage();
  globalThis.window = { dispatchEvent() {}, addEventListener() {} };
  installDemoWorkspace();
  readDatabase();
  await admin();
});

test("1–2. Student login by admission ID, deactivation block, and Admin/Clerk-only official photo upload & sync", async () => {
  const adminDb = readAdminWorkspace();
  const c0 = adminDb.classes[0].id;

  const stuCred = await registerPerson("student", {
    name: "Ananya Student",
    classId: c0,
    guardianName: "Vivek Student",
    phone: "9810998877",
    temporaryPassword: "StuPass123",
  });
  const stuRow = readAdminWorkspace().students.find(
    (s) => s.id === stuCred.profileId,
  );

  // Student signs in using Student ID or Admission Number; first login redirects to Google setup
  await authService.login(stuRow.studentId || stuRow.admission, "StuPass123", false);
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  await authService.linkGoogleAccount({ googleEmail: "ananya.parent@gmail.com" });
  assert.equal(homeFor(authService.getSession()), "/student");
  await authService.changePassword("StuPass123", "AnanyaStrong#2026");

  // Student CANNOT upload or edit official photograph
  const fakeBlob = new Blob(["img-bytes"], { type: "image/jpeg" });
  await assert.rejects(
    updateOfficialStudentPhoto(stuRow.id, { blob: fakeBlob }),
    /clerk|Admin|Super Admin/i,
  );

  // Admin uploads official photograph -> synced everywhere
  await admin();
  await updateOfficialStudentPhoto(stuRow.id, {
    blob: fakeBlob,
    reason: "Admission desk photo",
  });

  await authService.login(stuRow.studentId, "AnanyaStrong#2026", false);
  const sw = readStudentWorkspace();
  assert.ok(sw.student.photo.startsWith("idb://"));
  assert.ok(sw.student.photoId);

  // Clerk replaces official photo -> synced back to student & teacher
  await authService.login("clerk", "ClerkDemo1", false);
  const fakeBlob2 = new Blob(["new-img-bytes"], { type: "image/png" });
  await updateOfficialStudentPhoto(stuRow.id, {
    blob: fakeBlob2,
    reason: "Updated school ID photo",
  });
  const clerkStu = readClerkWorkspace().students.find((s) => s.id === stuRow.id);
  assert.notEqual(clerkStu.photoId, sw.student.photoId);

  await authService.login("MTA-014", "TeacherDemo1", false);
  const tStu = readTeacherWorkspace().students.find((s) => s.id === stuRow.id);
  assert.equal(tStu.photoId, clerkStu.photoId);

  // Deactivated student cannot sign in
  await admin();
  await manageAccount(stuCred.userId, "status", "Inactive", "Withdrawn");
  await assert.rejects(authService.login(stuRow.studentId, "AnanyaStrong#2026", false));
});

test("3–4. Attendance & Timetable cross-portal sync (Draft timetables stay hidden)", async () => {
  await authService.login("MTA-014", "TeacherDemo1", false);
  const tdb = readTeacherWorkspace();
  const c0 = tdb.classes[0].id;
  const targetStu = tdb.students.find((s) => s.classId === c0 && s.id === "s-0-0");
  const testDate = dayOffset(-36, today());

  const marksMap = Object.fromEntries(
    tdb.students
      .filter((s) => s.classId === c0)
      .map((s) => [s.id, s.id === targetStu.id ? "Absent" : "Present"]),
  );
  await attendanceService.save(c0, testDate, marksMap, true);

  // Clerk adds draft slot (hidden) and published slot (visible)
  await authService.login("clerk", "ClerkDemo1", false);
  const slot = await saveTimetableSlotViaClerk({
    classId: c0,
    teacherId: tdb.teachers[0].id,
    subjectId: tdb.subjects[0].id,
    day: 6,
    period: 7,
    start: "14:15",
    end: "14:55",
    room: "Room 301",
    status: "Draft",
  });

  await authService.login("student", "StudentDemo1", false);
  let sw = readStudentWorkspace();
  const attToday = sw.attendance.dailyRecords.find((r) => r.date === testDate);
  assert.equal(attToday?.status, "Absent");
  assert.ok(!sw.timetable.some((p) => p.id === slot.id));

  // Publish timetable -> visible immediately in Student Portal
  await authService.login("clerk", "ClerkDemo1", false);
  await publishTimetableViaClerk(c0, sw.activeSessionId);

  await authService.login("student", "StudentDemo1", false);
  sw = readStudentWorkspace();
  assert.ok(sw.timetable.some((p) => p.id === slot.id));
});

test("5–8. Assignment publication isolation, file validation, submission, evaluation & versioned resubmission", async () => {
  // Teacher publishes assignment ONLY for class-0
  await authService.login("MTA-014", "TeacherDemo1", false);
  const tdb = readTeacherWorkspace();
  const c0 = tdb.classes[0].id;
  const c1 = tdb.classes[1]?.id || c0;
  const subId =
    tdb.teacherAssignments.find((a) => a.classId === c0)?.subjectId ||
    tdb.subjects[0].id;

  const pdfAttach = await uploadFiles([
    new File(["assignment-prompt-pdf"], "prompt.pdf", {
      type: "application/pdf",
    }),
  ]);
  // Reject non-Google Drive URL cleanly
  await assert.rejects(
    homeworkService.save(
      {
        title: "Invalid Link HW",
        classId: c0,
        subjectId: subId,
        assigned: today(),
        due: dayOffset(3, today()),
        description: "Test.",
        instructions: "Test.",
        maxMarks: 10,
        driveLink: "https://example.com/malicious",
        attachments: [],
      },
      "Published",
    ),
    /drive\.google\.com|docs\.google\.com/,
  );

  await homeworkService.save(
    {
      title: "Student Portal Integration HW",
      classId: c0,
      subjectId: subId,
      assigned: today(),
      due: dayOffset(3, today()),
      description: "Solve exercises 1 to 5.",
      instructions: "Upload PDF or paste Google Drive link.",
      maxMarks: 25,
      driveLink: "https://drive.google.com/file/d/teacher123/view",
      attachments: pdfAttach,
    },
    "Published",
  );
  const hw = readTeacherWorkspace().homework.find(
    (h) => h.title === "Student Portal Integration HW",
  );
  assert.equal(hw.driveLink, "https://drive.google.com/file/d/teacher123/view");

  // Unrelated class student CANNOT view or submit
  await admin();
  const otherClassStu = await registerPerson("student", {
    name: "Other Class Student",
    classId: c1,
    temporaryPassword: "OtherStu1",
  });
  if (c1 !== c0) {
    await signIn(otherClassStu);
    await authService.changePassword("OtherStu1", "OtherStrong#2026");
    assert.ok(!readStudentWorkspace().assignments.some((a) => a.id === hw.id));
    await assert.rejects(
      saveStudentAssignmentSubmission(hw.id, {
        submissionText: "Unauthorized",
        submitFinal: true,
      }),
      /not enrolled/,
    );
  }

  // Executable attachment rejected cleanly
  await authService.login("student", "StudentDemo1", false);
  await assert.rejects(
    uploadFiles([
      new File(["bad"], "virus.exe", { type: "application/octet-stream" }),
    ]),
    /Executable|blocked/,
  );

  // Demo student (in class-0) saves draft, uploads file to IndexedDB adapter & submits
  const subFiles = await uploadFiles([
    new File(["my-solution-pdf"], "solution_v1.pdf", {
      type: "application/pdf",
    }),
  ]);
  await saveStudentAssignmentSubmission(hw.id, {
    submissionText: "Draft notes",
    attachments: subFiles,
    submitFinal: false,
  });
  let sw = readStudentWorkspace();
  assert.equal(
    sw.assignments.find((a) => a.id === hw.id).effectiveStatus,
    "Draft",
  );

  await saveStudentAssignmentSubmission(hw.id, {
    submissionText: "Final answers attached in PDF.",
    driveLink: "https://drive.google.com/file/d/student456/view",
    studentRemarks: "Completed all 5 questions.",
    attachments: subFiles,
    submitFinal: true,
  });
  sw = readStudentWorkspace();
  const submittedHw = sw.assignments.find((a) => a.id === hw.id);
  assert.equal(submittedHw.effectiveStatus, "Submitted");
  assert.equal(
    submittedHw.submission.driveLink,
    "https://drive.google.com/file/d/student456/view",
  );
  assert.equal(
    submittedHw.driveLink,
    "https://drive.google.com/file/d/teacher123/view",
  );

  // Teacher evaluates -> Student sees marks & feedback; returns for correction -> Resubmission preserves version 1!
  await authService.login("MTA-014", "TeacherDemo1", false);
  await homeworkService.evaluateSubmission(hw.id, "s-0-0", {
    status: "Returned for Correction",
    marksObtained: 18,
    feedback: "Please double-check question 4 calculation.",
    resubmissionAllowed: true,
  });

  await authService.login("student", "StudentDemo1", false);
  sw = readStudentWorkspace();
  const retItem = sw.assignments.find((a) => a.id === hw.id);
  assert.equal(retItem.effectiveStatus, "Returned for Correction");
  assert.equal(retItem.evaluation.marksObtained, 18);

  const subFilesV2 = await uploadFiles([
    new File(["corrected-solution"], "solution_v2.pdf", {
      type: "application/pdf",
    }),
  ]);
  await saveStudentAssignmentSubmission(hw.id, {
    submissionText: "Corrected Q4 and attached revised PDF.",
    attachments: subFilesV2,
    submitFinal: true,
  });
  sw = readStudentWorkspace();
  const resItem = sw.assignments.find((a) => a.id === hw.id);
  assert.equal(resItem.effectiveStatus, "Resubmitted");
  assert.equal(resItem.submission.version, 2);
  assert.equal(resItem.versions.length, 1);
  assert.equal(resItem.versions[0].attachments[0].name, "solution_v1.pdf");
});

test("9–11. Draft exam/unpublished marks hidden, published results & PDFs, and live fee ledger sync", async () => {
  await authService.login("clerk", "ClerkDemo1", false);
  const wsClerk = readClerkWorkspace();
  const c0 = wsClerk.classes[0].id;
  const subId = wsClerk.subjects[0].id;
  const teacherId = wsClerk.teachers[0].id;

  // Create draft exam first -> Student MUST NOT see it
  const examId = await saveExaminationWizard(
    {
      name: "Student Visibility Exam",
      sessionId: wsClerk.sessionId,
      examType: "Unit Test",
      startDate: today(),
      endDate: dayOffset(2, today()),
      marksEntryOpenDate: today(),
      marksEntryDeadline: dayOffset(4, today()),
      classIds: [c0],
      subjectConfigs: [
        {
          classId: c0,
          subjectId: subId,
          maxMarks: 100,
          passingMarks: 35,
          marksEntryDeadline: dayOffset(4, today()),
          responsibleTeacherId: teacherId,
        },
      ],
    },
    { publish: false },
  );

  await authService.login("student", "StudentDemo1", false);
  assert.ok(!readStudentWorkspace().examinations.some((e) => e.id === examId));

  // Publish exam + add date sheet -> Student sees schedule and exports Date Sheet PDF
  await admin();
  const res = await saveExaminationWizard(
    {
      name: "Student Visibility Exam",
      sessionId: wsClerk.sessionId,
      examType: "Unit Test",
      startDate: today(),
      endDate: dayOffset(2, today()),
      marksEntryOpenDate: today(),
      marksEntryDeadline: dayOffset(4, today()),
      classIds: [c0],
      subjectConfigs: [
        {
          classId: c0,
          subjectId: subId,
          maxMarks: 100,
          passingMarks: 35,
          marksEntryDeadline: dayOffset(4, today()),
          responsibleTeacherId: teacherId,
        },
      ],
    },
    { examId, publish: true },
  );
  assert.equal(res, examId);

  await authService.login("clerk", "ClerkDemo1", false);
  const sched = await saveExamScheduleSlot({
    examId,
    classId: c0,
    subjectId: subId,
    examDate: dayOffset(1, today()),
    startTime: "09:30",
    endTime: "12:00",
    room: "Main Hall",
  });

  // Teacher submits marks -> STILL hidden from student before publication!
  await authService.login("MTA-014", "TeacherDemo1", false);
  const tWork = readTeacherWorkspace();
  const resp = tWork.examinationResponsibilities.find((r) => r.examId === examId);
  const compId = tWork.assessmentComponents.find((c) => c.examId === examId).id;
  const entries = Object.fromEntries(
    tWork.students
      .filter((s) => s.classId === c0)
      .map((s) => [s.id, { absent: false, scores: { [compId]: 91 } }]),
  );
  await marksService.submit(resp.id, entries);

  await authService.login("student", "StudentDemo1", false);
  assert.ok(!readStudentWorkspace().results.some((r) => r.examId === examId));

  const dsPdf = await generateExamDateSheetPdf({
    db: readDatabase(),
    exam: readDatabase().examinations.find((e) => e.id === examId),
    scheduleRows: [sched],
    save: false,
  });
  assert.ok(dsPdf.blob.size > 1000);

  // Admin approves, finalises & publishes -> Student sees published score!
  await admin();
  await reviewResponsibility(resp.id, "Approve", "Checked");
  await finaliseExamination(examId, "Final");
  await publishExaminationResults(examId, "Published");

  await authService.login("student", "StudentDemo1", false);
  const publishedRes = readStudentWorkspace().results.find(
    (r) => r.examId === examId,
  );
  assert.ok(publishedRes);
  assert.equal(publishedRes.totalObtained, 91);

  // Clerk registers fee student & collects payment -> Student fee balance updates & receipt PDF builds cleanly
  await authService.login("clerk", "ClerkDemo1", false);
  const feeStu = await createStudentViaClerk({
    name: "Fee Sync Student",
    classId: c0,
    phone: "9810997766",
    temporaryPassword: "FeePass123",
  });
  await collectStudentFee(feeStu.id, {
    amountPaise: 300000,
    mode: "UPI",
    referenceNumber: "UPI-STU-001",
  });

  await authService.login(feeStu.studentId, "FeePass123", false);
  await authService.changePassword("FeePass123", "FeeStrongPass#2026");
  const swFee = readStudentWorkspace();
  assert.equal(swFee.feeAccount.netCollectedPaise, 300000);
  const receiptPdf = await generateFeeReceiptPdf({
    db: readDatabase(),
    receiptId: swFee.feeAccount.receipts[0].id,
    save: false,
  });
  assert.ok(receiptPdf.blob.size > 1000);
});

test("12–14. Privacy boundaries, Admin Preview read-only guard, Historical sessions, & Approval workflows", async () => {
  const db0 = readDatabase();
  const c0 = db0.classes[0].id;
  const c1 = db0.classes[1]?.id || c0;

  // Student security isolation checks
  await authService.login("student", "StudentDemo1", false);
  const sw = readStudentWorkspace();
  // Staff-only notices excluded
  assert.ok(!sw.notices.some((n) => n.category === "Staff notice"));
  // Private teacher phones/salaries excluded
  assert.ok(sw.teachers.every((t) => !t.phone && !t.email && !t.salary));
  // Cannot call Admin/Clerk/Teacher portals or mutation services
  assert.throws(readAdminWorkspace);
  assert.throws(readClerkWorkspace);
  assert.throws(readTeacherWorkspace);
  await assert.rejects(registerPerson("student", { name: "Bypass" }));
  await assert.rejects(collectStudentFee("s-0-0", { amountPaise: 100, mode: "Cash" }));

  // Student submits profile correction & certificate request -> Admin approves -> Cert issued!
  const corReq = await submitProfileCorrectionRequest({
    field: "address",
    requestedValue: "72 Station Road, Baraut",
    reason: "Family relocated",
  });
  const docReq = await submitStudentDocumentRequest({
    type: "Bonafide Certificate",
    purpose: "Library membership",
  });

  await admin();
  const queue = approvals(readAdminWorkspace());
  assert.ok(queue.some((q) => q.id === corReq.id));
  assert.ok(queue.some((q) => q.id === docReq.id));

  await review("studentProfileCorrectionRequests", corReq.id, "Approve", "Updated address");
  await review("studentDocumentRequests", docReq.id, "Approve", "Bonafide issued");

  // Preview Mode blocks student assignment submission
  await authService.openPlaceholder("student", "s-0-0");
  const hwPub = readStudentWorkspace().assignments[0];
  await assert.rejects(
    saveStudentAssignmentSubmission(hwPub.id, {
      submissionText: "Admin acting",
      submitFinal: true,
    }),
    /Preview Mode is read-only/,
  );
  authService.exitContext();

  // Promote student & verify historical enrolment + released certificate + ID card PDF
  if (c1 !== c0) {
    await authService.login("clerk", "ClerkDemo1", false);
    await promoteStudentsViaClerk(["s-0-0"], {
      targetClassId: c1,
      targetSessionId: db0.academicSessions[0].id,
      reason: "Session progression",
    });
  }

  await authService.login("student", "StudentDemo1", false);
  const finalSw = readStudentWorkspace();
  assert.equal(finalSw.student.address, "72 Station Road, Baraut");
  assert.ok(finalSw.certificates.length >= 1);
  assert.ok(finalSw.enrollments.length >= 1);

  const certPdf = await generateCertificatePdf({
    db: readDatabase(),
    certificate: finalSw.certificates[0],
    student: finalSw.student,
    classLabelText: "Class IX",
    sessionName: "2026-27",
    save: false,
  });
  assert.ok(certPdf.blob.size > 1000);

  const idPdf = await generateIdCardsPdf({
    db: readDatabase(),
    entities: [finalSw.student],
    kind: "Student",
    sessionName: "2026-27",
    save: false,
  });
  assert.ok(idPdf.blob.size > 1000);

  // Repeated reads stay idempotent
  const snap = readDatabase();
  assert.deepEqual(readDatabase(), snap);
});
