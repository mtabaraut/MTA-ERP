import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { authService, homeFor } from "../src/shared/services/authService.js";
import {
  approvals,
  createClassOrSectionViaClerk,
  manageAccount,
  readAdminWorkspace,
  registerPerson,
  review,
  updateAccount,
} from "../src/shared/services/adminService.js";
import { readDatabase } from "../src/shared/database/database.js";
import { readTeacherWorkspace } from "../src/shared/database/teacherWorkspace.js";
import {
  collectStudentFee,
  computeStudentFeeAccount,
  logReceiptReprint,
  requestConcession,
  requestReceiptCancellation,
  saveFeeStructure,
} from "../src/shared/services/clerkFeeService.js";
import {
  convertApplicationToStudent,
  createStudentViaClerk,
  saveAdmissionApplication,
  transferStudentViaClerk,
  updateGuardianViaClerk,
} from "../src/shared/services/clerkAdmissionsService.js";
import {
  generateCertificateViaClerk,
  publishNoticeViaClerk,
  publishTimetableViaClerk,
  readClerkWorkspace,
  saveExamScheduleSlot,
  saveTimetableSlotViaClerk,
} from "../src/shared/services/clerkOperationsService.js";
import {
  finaliseExamination,
  listMonitoringResponsibilities,
  publishExaminationResults,
  reviewResponsibility,
  saveExaminationWizard,
  saveMarksAsAdmin,
  sendMarksReminder,
} from "../src/shared/services/examinationService.js";
import {
  generateCertificatePdf,
  generateExamDateSheetPdf,
  generateFeeReceiptPdf,
  generateIdCardsPdf,
} from "../src/shared/utils/clerkPdfExport.js";
import { getParentDirectory } from "../src/teacher-portal/services/communicationService.js";
import { marksService } from "../src/teacher-portal/services/marksService.js";
import { DEFAULT_CLERK_PERMISSIONS } from "../src/shared/constants/permissions.js";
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

test("1–2. Clerk login, Admin permission grant/revocation, and inactive status block", async () => {
  const clerk = await registerPerson("clerk", {
    name: "Neha Clerk",
    permissions: ["students.view", "students.create", "fees.view"],
  });
  await signIn(clerk);
  assert.equal(homeFor(authService.getSession()), "/google-setup");
  const ws = readClerkWorkspace();
  assert.equal(ws.clerkProfile.id, clerk.profileId);
  assert.ok(ws.clerkPermissions.includes("students.create"));
  // Revoke fees.collect (not granted) -> rejected cleanly
  await assert.rejects(
    collectStudentFee(ws.students[0].id, { amountPaise: 50000, mode: "Cash" }),
    /permission/,
  );

  // Admin updates permissions -> takes effect immediately
  await admin();
  await updateAccount(
    clerk.userId,
    { permissions: ["students.view", "fees.view"], status: "Active", role: "clerk" },
    "Revoked student registration",
  );
  await signIn(clerk);
  await assert.rejects(
    createStudentViaClerk({ name: "Blocked Student", classId: ws.classes[0].id }),
    /permission/,
  );

  // Deactivate clerk -> session & login blocked
  await admin();
  await manageAccount(clerk.userId, "status", "Inactive", "On sabbatical");
  await assert.rejects(signIn(clerk));
});

test("class and section creation require separate admin grants at save time", async () => {
  const clerk = await registerPerson("clerk", { name: "Academic Office Clerk" });
  const { sessionId, sections } = readAdminWorkspace();
  const section = { name: " Cedar ", sessionId };
  const cls = { name: "Class 12", sectionId: sections[0].id, sessionId };
  async function grant(permissions) {
    await admin();
    await manageAccount(clerk.userId, "permissions", permissions, "Academic office duties");
    await signIn(clerk);
  }
  await signIn(clerk);
  await assert.rejects(createClassOrSectionViaClerk("classes", cls), /permission/);
  await assert.rejects(createClassOrSectionViaClerk("sections", section), /permission/);

  await grant(["sections.create"]);
  cls.sectionId = await createClassOrSectionViaClerk("sections", section);
  await assert.rejects(createClassOrSectionViaClerk("sections", { name: "cedar" }), /already in use/);
  await assert.rejects(createClassOrSectionViaClerk("classes", cls), /permission/);

  await grant(["classes.create"]);
  await assert.rejects(createClassOrSectionViaClerk("sections", { name: "Maple" }), /permission/);
  await assert.rejects(createClassOrSectionViaClerk("classes", { ...cls, sectionId: "missing" }), /existing/);
  const classId = await createClassOrSectionViaClerk("classes", cls);
  await assert.rejects(createClassOrSectionViaClerk("classes", cls), /already exist/);
  await assert.rejects(createClassOrSectionViaClerk("users", {}), /class or section/);

  await admin();
  const db = readAdminWorkspace();
  assert.equal(db.sections.find((s) => s.id === cls.sectionId).name, "Cedar");
  assert.equal(db.classes.find((c) => c.id === classId).sectionId, cls.sectionId);
  assert.equal(db.auditLogs.find((a) => a.entityId === classId).actorId, clerk.userId);
  await authService.openClerk(clerk.profileId, "Preview");
  await assert.rejects(createClassOrSectionViaClerk("classes", cls), /read-only/);
  await grant([]);
  await assert.rejects(createClassOrSectionViaClerk("classes", cls), /permission/);
});

test("3–4. Student registration, transfer, admission conversion and guardian sync across portals", async () => {
  await authService.login("clerk", "ClerkDemo1", false);
  const ws = readClerkWorkspace();
  const c0 = ws.classes[0].id;
  const c1 = ws.classes[1]?.id || c0;

  // Assign an active teacher to class c1 so Teacher Parent Directory inspects it
  await admin();
  const teacher = await registerPerson("teacher", {
    name: "Clerk Sync Teacher",
    classId: c1,
    subjectId: ws.subjects[0].id,
    classTeacher: true,
  });

  await authService.login("clerk", "ClerkDemo1", false);
  const app = await saveAdmissionApplication({
    applicantName: "Aarohi Tiwari",
    guardianName: "Manoj Tiwari",
    phone: "9810223344",
    targetClassId: c1,
    submitForReview: true,
  });
  await assert.rejects(convertApplicationToStudent(app.id), /Approved/);

  // Admin approves admission application -> Clerk converts without duplication
  await admin();
  await review("admissionApplications", app.id, "Approve", "Documents verified");
  await authService.login("clerk", "ClerkDemo1", false);
  const student = await convertApplicationToStudent(app.id);
  assert.equal(student.name, "Aarohi Tiwari");
  await assert.rejects(convertApplicationToStudent(app.id), /already been converted/);

  // Update guardian mobile via Clerk -> synced to Teacher Parent Directory
  await updateGuardianViaClerk(student.id, {
    guardianName: "Manoj Tiwari",
    relationship: "Father",
    phone: "9876501234",
  });

  await signIn(teacher);
  const tdb = readTeacherWorkspace();
  const dir = getParentDirectory(tdb, { classId: c1 });
  const entry = dir.entries.find((r) => r.student.id === student.id);
  assert.ok(entry);
  assert.equal(entry.primaryContact.phone.telHref, "tel:+919876501234");
  assert.equal(
    entry.primaryContact.phone.whatsappUrl,
    "https://wa.me/919876501234",
  );

  if (c1 !== c0) {
    await authService.login("clerk", "ClerkDemo1", false);
    await transferStudentViaClerk(student.id, {
      toClassId: c0,
      reason: "Section balance adjustment",
    });
    assert.ok(
      readClerkWorkspace().studentEnrollments.some(
        (e) => e.studentId === student.id && e.classId === c0,
      ),
    );
  }
});

test("5–8. Integer paise fees ledger, partial collection, PDF receipt, cancellation & concession approvals", async () => {
  await authService.login("clerk", "ClerkDemo1", false);
  const ws = readClerkWorkspace();
  const stu = await createStudentViaClerk({
    name: "Fee Ledger Student",
    classId: ws.classes[0].id,
    guardianName: "Kavita Sharma",
    phone: "9811223344",
  });

  const beforeAcc = computeStudentFeeAccount(readClerkWorkspace(), stu.id);
  assert.ok(beforeAcc.balancePaise > 0);
  const partialPaise = 250000; // INR 2,500.00 exact

  const { payment, receipt } = await collectStudentFee(stu.id, {
    amountPaise: partialPaise,
    mode: "UPI",
    referenceNumber: "UPI-8899001",
    remarks: "Partial Q1 fee",
  });
  assert.equal(payment.amountPaise, 250000);
  assert.ok(receipt.receiptNumber.startsWith("MTA/REC/"));

  // Duplicate transaction reference blocked
  await assert.rejects(
    collectStudentFee(stu.id, {
      amountPaise: partialPaise,
      mode: "UPI",
      referenceNumber: "UPI-8899001",
    }),
    /matching payment/,
  );

  // Exact ledger subtraction (no floats)
  const midAcc = computeStudentFeeAccount(readClerkWorkspace(), stu.id);
  assert.equal(midAcc.balancePaise, beforeAcc.balancePaise - partialPaise);

  // Valid PDF receipt + reprint count increment
  await logReceiptReprint(receipt.id);
  const pdf = await generateFeeReceiptPdf({
    db: readClerkWorkspace(),
    receiptId: receipt.id,
    copyType: "Duplicate Copy",
    save: false,
  });
  assert.ok(pdf.blob.size > 1000);
  assert.equal(
    readClerkWorkspace().feeReceipts.find((r) => r.id === receipt.id).reprintCount,
    1,
  );

  // Fee concession request -> queued in Admin Approval Centre -> reduces net balance after approval
  const conReq = await requestConcession(stu.id, {
    category: "Sibling Discount",
    amountPaise: 150000,
    reason: "Sibling in senior wing",
  });
  // Receipt cancellation request -> queued -> reversed only after Admin approval
  const canReq = await requestReceiptCancellation(receipt.id, "Duplicate UPI debit");

  await admin();
  const pending = approvals(readAdminWorkspace());
  assert.ok(pending.some((p) => p.id === conReq.id && p.source === "feeConcessionRequests"));
  assert.ok(pending.some((p) => p.id === canReq.id && p.source === "feeReceiptCancellationRequests"));

  await review("feeConcessionRequests", conReq.id, "Approve", "Approved 1500 concession");
  await review("feeReceiptCancellationRequests", canReq.id, "Approve", "Receipt cancelled");

  const finalAcc = computeStudentFeeAccount(readDatabase(), stu.id);
  assert.equal(finalAcc.netCollectedPaise, 0);
  assert.equal(finalAcc.approvedConcessionPaise, 150000);
  assert.equal(finalAcc.balancePaise, beforeAcc.balancePaise - 150000);

  // Versioned fee structure does not break past assessments
  await authService.login("clerk", "ClerkDemo1", false);
  const str = await saveFeeStructure({
    name: "Updated Fee Structure",
    classId: ws.classes[0].id,
    items: [{ categoryId: "fcat-tuition", name: "Tuition", amountPaise: 2000000 }],
  });
  assert.equal(str.version, 1);
});

test("9–11. Timetable clash detection + publish, multi-class Exam creation, date sheet & locked marks guard", async () => {
  await authService.login("clerk", "ClerkDemo1", false);
  const ws = readClerkWorkspace();
  const cls = ws.classes[0].id;
  const teacherId = ws.teachers[0].id;
  const subjectId = ws.subjects[0].id;

  // Clear time slot conflict check
  const slot = await saveTimetableSlotViaClerk({
    classId: cls,
    teacherId,
    subjectId,
    day: 6,
    period: 8,
    start: "15:10",
    end: "15:50",
    room: "Hall-Z",
  });
  await assert.rejects(
    saveTimetableSlotViaClerk({
      classId: cls,
      teacherId,
      subjectId,
      day: 6,
      period: 9,
      start: "15:20",
      end: "16:00",
      room: "Hall-Z",
    }),
    /conflict/,
  );
  await publishTimetableViaClerk(cls, ws.sessionId);
  const tdbAfter = readDatabase();
  assert.equal(tdbAfter.timetables.find((p) => p.id === slot.id).status, "Published");
  assert.ok(tdbAfter.notifications.some((n) => n.teacherId === teacherId && n.type === "Timetable"));

  // Clerk creates examination + date sheet slot
  const examId = await saveExaminationWizard(
    {
      name: "Clerk Coordinated Term Exam",
      sessionId: ws.sessionId,
      examType: "Unit Test",
      startDate: today(),
      endDate: dayOffset(3, today()),
      marksEntryOpenDate: today(),
      marksEntryDeadline: dayOffset(5, today()),
      classIds: [cls],
      subjectConfigs: [
        {
          classId: cls,
          subjectId,
          maxMarks: 100,
          passingMarks: 35,
          marksEntryDeadline: dayOffset(5, today()),
          responsibleTeacherId: teacherId,
        },
      ],
    },
    { publish: true },
  );

  const sched = await saveExamScheduleSlot({
    examId,
    classId: cls,
    subjectId,
    examDate: dayOffset(1, today()),
    startTime: "09:30",
    endTime: "12:00",
    room: "Exam Hall 1",
    invigilatorId: teacherId,
  });
  const dsPdf = await generateExamDateSheetPdf({
    db: readClerkWorkspace(),
    exam: readClerkWorkspace().examinations.find((e) => e.id === examId),
    scheduleRows: [sched],
    save: false,
  });
  assert.ok(dsPdf.blob.size > 1000);

  // Monitor + send reminder
  const resps = listMonitoringResponsibilities(readClerkWorkspace(), { examId });
  assert.equal(resps.length, 1);
  await sendMarksReminder(resps[0].responsibility.id, "Submit promptly");

  // Teacher submits marks, Admin locks, Clerk cannot alter locked marks even with marks.edit
  await admin();
  await authService.openTeacher(teacherId, "Administrative");
  const tWork = readTeacherWorkspace();
  const rosterIds = tWork.students.filter((s) => s.classId === cls).map((s) => s.id);
  const entries = Object.fromEntries(
    rosterIds.map((sid) => [
      sid,
      { absent: false, scores: { [tWork.assessmentComponents.find((c) => c.examId === examId).id]: 82 } },
    ]),
  );
  await marksService.submit(resps[0].responsibility.id, entries);
  authService.exitContext();

  await admin();
  await reviewResponsibility(resps[0].responsibility.id, "Approve", "Verified");
  await finaliseExamination(examId, "Finalised results");
  await publishExaminationResults(examId, "Published for portal");

  // Grant marks.edit to clerk and verify locked protection still rejects!
  const clerkUser = readDatabase().users.find((u) => u.loginId === "clerk");
  await updateAccount(
    clerkUser.id,
    { permissions: [...DEFAULT_CLERK_PERMISSIONS, "marks.edit"], status: "Active", role: "clerk" },
    "Temporary marks verification",
  );
  await authService.login("clerk", "ClerkDemo1", false);
  await assert.rejects(
    saveMarksAsAdmin(resps[0].responsibility.id, entries, { reason: "Tamper" }),
    /Locked or published/,
  );
});

test("12–15. Certificates approval flow, ID cards PDF, security isolation, and persistence", async () => {
  await authService.login("clerk", "ClerkDemo1", false);
  const ws = readClerkWorkspace();
  const stu = ws.students[0];

  // Bonafide issues immediately with unique number & valid PDF
  const bon = await generateCertificateViaClerk(stu.id, {
    templateId: "cert-tpl-bonafide",
    purpose: "Passport office verification",
  });
  assert.equal(bon.status, "Issued");
  assert.ok(bon.certificateNumber.startsWith("MTA/CERT/"));
  const certPdf = await generateCertificatePdf({
    db: readClerkWorkspace(),
    certificate: bon,
    student: stu,
    template: ws.certificateTemplates.find((t) => t.id === "cert-tpl-bonafide"),
    classLabelText: "Class X",
    sessionName: "2026-27",
    save: false,
  });
  assert.ok(certPdf.blob.size > 1000);

  // Transfer Certificate requires Admin approval -> Pending -> Admin approves -> Issued
  const tc = await generateCertificateViaClerk(stu.id, {
    templateId: "cert-tpl-tc",
    purpose: "Parent relocation",
  });
  assert.equal(tc.status, "Pending");
  await admin();
  await review("certificateRecords", tc.id, "Approve", "Dues verified clear");
  const updatedTc = readDatabase().certificateRecords.find((c) => c.id === tc.id);
  assert.equal(updatedTc.status, "Issued");
  assert.ok(updatedTc.certificateNumber.startsWith("MTA/CERT/"));

  // Bulk ID Card PDF
  const idPdf = await generateIdCardsPdf({
    db: readDatabase(),
    entities: ws.students.slice(0, 4),
    kind: "Student",
    sessionName: "2026-27",
    save: false,
  });
  assert.ok(idPdf.blob.size > 1000);

  // Security isolation & Preview Mode read-only guard
  await authService.login("clerk", "ClerkDemo1", false);
  const clerkDb = readClerkWorkspace();
  assert.equal(clerkDb.payrollRecords.length, 0);
  assert.ok(clerkDb.users.every((u) => !u.verifier && !u.salt));
  assert.throws(readAdminWorkspace);
  await assert.rejects(registerPerson("teacher", { name: "Bypass" }));

  // Publish notice & check persistence on re-read
  const ntc = await publishNoticeViaClerk({
    title: "Fee Counter Timings",
    body: "Morning 8:30 AM to 1:30 PM",
  });
  const snapshot = readDatabase();
  assert.ok(snapshot.notices.some((n) => n.id === ntc.id));
  assert.deepEqual(readDatabase(), snapshot);
  assert.ok(snapshot.auditLogs.length > 0);
});
