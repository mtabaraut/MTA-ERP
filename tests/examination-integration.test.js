import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { authService } from "../src/shared/services/authService.js";
import { readDatabase } from "../src/shared/database/database.js";
import { readTeacherWorkspace } from "../src/shared/database/teacherWorkspace.js";
import {
  readAdminWorkspace,
  registerPerson,
  saveRecord,
} from "../src/shared/services/adminService.js";
import {
  buildExaminationStats,
  finaliseExamination,
  getAdminExaminationDetail,
  listMonitoringResponsibilities,
  publishExamination,
  publishExaminationResults,
  reassignResponsibilityTeacher,
  reviewResponsibility,
  saveExaminationWizard,
  saveMarksAsAdmin,
  syncExaminationRoster,
} from "../src/shared/services/examinationService.js";
import {
  computeClassResults,
  evaluateStudentMark,
  resolveGradingScheme,
  validateExamFinalisation,
} from "../src/shared/utils/examinationUtils.js";
import {
  buildBulkReportCardsPdf,
  buildClassResultSheetPdf,
  buildStudentReportCardPdf,
} from "../src/shared/utils/examPdfExport.js";
import { examinationService as teacherExamService } from "../src/teacher-portal/services/examinationService.js";
import { marksService } from "../src/teacher-portal/services/marksService.js";
import { dayOffset, today } from "../src/shared/utils/dates.js";

class MemoryStorage {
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

async function loginAdmin() {
  await authService.login("admin", "AdminDemo1", false);
}

async function loginTeacher(cred) {
  await authService.login(cred.loginId, cred.temporaryPassword, false);
}

beforeEach(async () => {
  for (const k of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(globalThis, k, {
      value: new MemoryStorage(),
      configurable: true,
    });
  }
  await loginAdmin();
});

async function setupMultiClassScenario() {
  const db0 = readAdminWorkspace();
  const sessionId = db0.sessionId;
  const secC = await saveRecord("sections", { name: "C" });

  const clsIX = await saveRecord("classes", {
    name: "Class IX",
    sectionId: secC,
    sessionId,
    room: "Room 301",
    capacity: 40,
  });
  const clsX = await saveRecord("classes", {
    name: "Class X",
    sectionId: secC,
    sessionId,
    room: "Room 302",
    capacity: 40,
  });

  const mathSub = await saveRecord("subjects", {
    name: "Mathematics",
    code: "MATH-101",
    classIds: [clsIX, clsX],
  });
  const englishSub = await saveRecord("subjects", {
    name: "English Core",
    code: "ENG-101",
    classIds: [clsIX, clsX],
  });
  const compSub = await saveRecord("subjects", {
    name: "Computer Science",
    code: "CS-101",
    classIds: [clsIX, clsX],
  });

  const teacherA = await registerPerson("teacher", {
    name: "Teacher Alpha",
    classId: clsIX,
    subjectId: mathSub,
  });
  // Assign Teacher Alpha to Class X Math as well
  await saveRecord("teacherAssignments", {
    teacherId: teacherA.profileId,
    classId: clsX,
    subjectId: mathSub,
    assignmentType: "Subject Teacher",
  });

  const teacherB = await registerPerson("teacher", {
    name: "Teacher Beta",
    classId: clsIX,
    subjectId: englishSub,
  });
  await saveRecord("teacherAssignments", {
    teacherId: teacherB.profileId,
    classId: clsX,
    subjectId: englishSub,
    assignmentType: "Subject Teacher",
  });

  const s1 = await registerPerson("student", {
    name: "Aarav Patel",
    classId: clsIX,
    roll: 1,
  });
  const s2 = await registerPerson("student", {
    name: "Diya Verma",
    classId: clsIX,
    roll: 2,
  });
  const s3 = await registerPerson("student", {
    name: "Kabir Roy",
    classId: clsIX,
    roll: 3,
  });
  const s4 = await registerPerson("student", {
    name: "Meera Nair",
    classId: clsX,
    roll: 1,
  });

  return {
    sessionId,
    clsIX,
    clsX,
    mathSub,
    englishSub,
    compSub,
    teacherA,
    teacherB,
    studentsIX: [s1.profileId, s2.profileId, s3.profileId],
    studentsX: [s4.profileId],
  };
}

test("Tests 1–5: Multi-class exam creation, Draft isolation, subject-wise allocation, partial draft, submit, and pending monitoring", async () => {
  const sc = await setupMultiClassScenario();

  // Test 1a: Create as Draft first -> Teacher Portal must NOT see it
  const examId = await saveExaminationWizard(
    {
      name: "Mid-Term Assessment 2026",
      sessionId: sc.sessionId,
      examType: "Half Yearly Examination",
      description: "Multi-class term examination",
      startDate: today(),
      endDate: dayOffset(5),
      marksEntryOpenDate: today(),
      marksEntryDeadline: dayOffset(7),
      gradingSchemeId: "scheme-cbse-8",
      allowDecimals: false,
      allowExempt: false,
      rankingEnabled: true,
      tieHandling: "competition",
      passingCriteria: "subject-and-overall",
      classIds: [sc.clsIX, sc.clsX],
      subjectConfigs: [
        {
          classId: sc.clsIX,
          subjectId: sc.mathSub,
          maxMarks: 100,
          passingMarks: 33,
        },
        {
          classId: sc.clsX,
          subjectId: sc.mathSub,
          maxMarks: 100,
          passingMarks: 33,
        },
        {
          classId: sc.clsIX,
          subjectId: sc.englishSub,
          maxMarks: 100,
          passingMarks: 33,
        },
        {
          classId: sc.clsIX,
          subjectId: sc.compSub,
          maxMarks: 50,
          passingMarks: 17,
          responsibleTeacherId: "admin-self",
        },
      ],
    },
    { publish: false },
  );

  await loginTeacher(sc.teacherA);
  assert.equal(
    teacherExamService.listAssigned(readTeacherWorkspace()).some(
      (i) => i.exam.id === examId,
    ),
    false,
  );

  // Test 1b & Test 2: Publish examination -> verify subject-wise & class-specific allocation
  await loginAdmin();
  await publishExamination(examId, "Publish Mid-Term Assessment");

  await loginTeacher(sc.teacherA);
  const teacherAItems = teacherExamService
    .listAssigned(readTeacherWorkspace())
    .filter((i) => i.exam.id === examId);
  // Teacher A teaches Math for both IX and X -> 2 separate responsibilities, NO English or CS
  assert.equal(teacherAItems.length, 2);
  assert.ok(teacherAItems.every((i) => i.subject.id === sc.mathSub));

  await loginTeacher(sc.teacherB);
  const teacherBItems = teacherExamService
    .listAssigned(readTeacherWorkspace())
    .filter((i) => i.exam.id === examId);
  // Teacher B teaches English for IX -> 1 responsibility, NO Math or CS
  assert.equal(teacherBItems.length, 1);
  assert.equal(teacherBItems[0].subject.id, sc.englishSub);

  // Test 3: Teacher A enters marks for 1 of 3 students in Class IX Math & saves draft
  await loginTeacher(sc.teacherA);
  const respIXMath = teacherAItems.find(
    (i) => i.responsibility.classId === sc.clsIX,
  );
  const compMathId = respIXMath.components[0].id;
  await marksService.saveDraft(respIXMath.id, {
    [sc.studentsIX[0]]: {
      examStatus: "Present",
      scores: { [compMathId]: 85 },
    },
  });

  // Test 5: Admin sees partial completion (33%) for Teacher A and "Not Started" for Teacher B
  await loginAdmin();
  const monitoring = listMonitoringResponsibilities(readAdminWorkspace(), {
    examId,
  });
  const monAMathIX = monitoring.find(
    (m) => m.responsibility.id === respIXMath.id,
  );
  const monBEngIX = monitoring.find(
    (m) => m.responsibility.id === teacherBItems[0].id,
  );
  assert.equal(monAMathIX.responsibility.status, "In Progress");
  assert.equal(monAMathIX.summary.enteredCount, 1);
  assert.equal(monAMathIX.summary.pendingCount, 2);
  assert.equal(monAMathIX.summary.completionPercentage, 33);
  assert.equal(monBEngIX.responsibility.status, "Not Started");
  assert.equal(monBEngIX.summary.enteredCount, 0);

  // Test 4: Teacher A completes all 3 students (including 0 mark & Absent) and submits
  await loginTeacher(sc.teacherA);
  await marksService.submit(respIXMath.id, {
    [sc.studentsIX[0]]: {
      examStatus: "Present",
      scores: { [compMathId]: 85 },
    },
    [sc.studentsIX[1]]: {
      examStatus: "Present",
      scores: { [compMathId]: 0 },
    },
    [sc.studentsIX[2]]: {
      examStatus: "Absent",
      scores: {},
    },
  });

  await loginAdmin();
  const monAfterSubmit = listMonitoringResponsibilities(readAdminWorkspace(), {
    examId,
  }).find((m) => m.responsibility.id === respIXMath.id);
  assert.equal(monAfterSubmit.responsibility.status, "Submitted");
  assert.ok(monAfterSubmit.responsibility.submittedAt);
  assert.equal(monAfterSubmit.summary.completionPercentage, 100);
});

test("Tests 6–11: Admin editing/entry, audit history, multi-max result calc, PDF generation, permissions, and persistence", async () => {
  const sc = await setupMultiClassScenario();
  const examId = await saveExaminationWizard(
    {
      name: "Annual Board Prep",
      sessionId: sc.sessionId,
      examType: "Pre-Board Examination",
      startDate: today(),
      endDate: dayOffset(3),
      marksEntryOpenDate: today(),
      marksEntryDeadline: dayOffset(5),
      gradingSchemeId: "scheme-cbse-8",
      rankingEnabled: true,
      tieHandling: "competition",
      passingCriteria: "subject-and-overall",
      classIds: [sc.clsIX],
      subjectConfigs: [
        {
          classId: sc.clsIX,
          subjectId: sc.mathSub,
          maxMarks: 100,
          passingMarks: 33,
          components: [
            { name: "Theory", maxMarks: 70 },
            { name: "Practical", maxMarks: 20 },
            { name: "Internal", maxMarks: 10 },
          ],
        },
        {
          classId: sc.clsIX,
          subjectId: sc.compSub,
          maxMarks: 50,
          passingMarks: 17,
          responsibleTeacherId: "admin-self",
        },
        {
          classId: sc.clsIX,
          subjectId: sc.englishSub,
          maxMarks: 100,
          passingMarks: 33,
        },
      ],
    },
    { publish: true },
  );

  let detail = getAdminExaminationDetail(readAdminWorkspace(), examId);
  const mathResp = detail.responsibilities.find(
    (r) => r.responsibility.subjectId === sc.mathSub,
  );
  const engResp = detail.responsibilities.find(
    (r) => r.responsibility.subjectId === sc.englishSub,
  );
  const compResp = detail.responsibilities.find(
    (r) => r.responsibility.subjectId === sc.compSub,
  );

  // Teacher A submits Math marks
  await loginTeacher(sc.teacherA);
  const [cTh, cPr, cIn] = mathResp.components;
  await marksService.submit(mathResp.responsibility.id, {
    [sc.studentsIX[0]]: {
      examStatus: "Present",
      scores: { [cTh.id]: 60, [cPr.id]: 18, [cIn.id]: 9 }, // 87/100
    },
    [sc.studentsIX[1]]: {
      examStatus: "Present",
      scores: { [cTh.id]: 0, [cPr.id]: 0, [cIn.id]: 0 }, // 0/100 (valid 0)
    },
    [sc.studentsIX[2]]: {
      examStatus: "Absent",
      scores: {},
    },
  });

  // Test 10: Teacher A cannot modify submitted marks or access Teacher B's English responsibility
  await assert.rejects(
    marksService.saveDraft(mathResp.responsibility.id, {}),
    /Submitted/i,
  );
  await assert.rejects(
    marksService.saveDraft(engResp.responsibility.id, {}),
    /unauthorized/i,
  );
  await assert.rejects(
    saveExaminationWizard(
      {
        name: "Unauthorized",
        sessionId: sc.sessionId,
        examType: "Unit Test",
        startDate: today(),
        endDate: today(),
        marksEntryOpenDate: today(),
        marksEntryDeadline: today(),
        classIds: [sc.clsIX],
        subjectConfigs: [],
      },
      { publish: true },
    ),
  );

  // Test 6: Admin modifies submitted mark WITH mandatory reason -> check Teacher Portal & revision history
  await loginAdmin();
  await assert.rejects(
    saveMarksAsAdmin(
      mathResp.responsibility.id,
      {
        [sc.studentsIX[0]]: {
          examStatus: "Present",
          scores: { [cTh.id]: 65, [cPr.id]: 18, [cIn.id]: 9 },
        },
      },
      { reason: "", action: "save" },
    ),
    /reason/i,
  );

  await saveMarksAsAdmin(
    mathResp.responsibility.id,
    {
      [sc.studentsIX[0]]: {
        examStatus: "Present",
        scores: { [cTh.id]: 65, [cPr.id]: 18, [cIn.id]: 9 }, // 92/100
      },
      [sc.studentsIX[1]]: {
        examStatus: "Present",
        scores: { [cTh.id]: 0, [cPr.id]: 0, [cIn.id]: 0 },
      },
      [sc.studentsIX[2]]: { examStatus: "Absent", scores: {} },
    },
    { reason: "Re-totalling correction on Question 4", action: "approve" },
  );

  await loginTeacher(sc.teacherA);
  const teacherView = readTeacherWorkspace();
  const updatedMarkS0 = teacherView.studentMarks.find(
    (m) =>
      m.responsibilityId === mathResp.responsibility.id &&
      m.studentId === sc.studentsIX[0],
  );
  assert.equal(updatedMarkS0.totalMarks, 92);
  assert.equal(updatedMarkS0.lastModifiedByRole, "admin");
  assert.ok(
    teacherView.marksRevisionHistory.some(
      (h) =>
        h.studentId === sc.studentsIX[0] &&
        h.originalTotal === 87 &&
        h.updatedTotal === 92 &&
        h.reason.includes("Re-totalling"),
    ),
  );

  // Test 7: Admin enters marks on behalf of Teacher B (English) and for Admin-owned CS (50 max)
  await loginAdmin();
  const engCompId = engResp.components[0].id;
  const compCompId = compResp.components[0].id;

  // Before English & CS marks are entered, results must be "Incomplete" and finalisation must report issues
  const preResults = computeClassResults({
    db: readAdminWorkspace(),
    examId,
    classId: sc.clsIX,
  });
  assert.equal(preResults.rows[0].resultStatus, "Incomplete");
  const preVal = validateExamFinalisation(readAdminWorkspace(), examId);
  assert.equal(preVal.ready, false);
  assert.ok(preVal.issues.length >= 2);

  await saveMarksAsAdmin(
    engResp.responsibility.id,
    {
      [sc.studentsIX[0]]: {
        examStatus: "Present",
        scores: { [engCompId]: 88 },
      },
      [sc.studentsIX[1]]: {
        examStatus: "Present",
        scores: { [engCompId]: 40 },
      },
      [sc.studentsIX[2]]: { examStatus: "Absent", scores: {} },
    },
    { reason: "Entered by Admin on behalf of teacher", action: "approve" },
  );

  await saveMarksAsAdmin(
    compResp.responsibility.id,
    {
      [sc.studentsIX[0]]: {
        examStatus: "Present",
        scores: { [compCompId]: 45 }, // 45/50
      },
      [sc.studentsIX[1]]: {
        examStatus: "Present",
        scores: { [compCompId]: 25 }, // 25/50
      },
      [sc.studentsIX[2]]: { examStatus: "Absent", scores: {} },
    },
    { reason: "Direct CS marks entry", action: "approve" },
  );

  const dbAfterEntry = readAdminWorkspace();
  const adminEnteredMark = dbAfterEntry.studentMarks.find(
    (m) =>
      m.responsibilityId === engResp.responsibility.id &&
      m.studentId === sc.studentsIX[0],
  );
  assert.equal(adminEnteredMark.enteredByUserId, "super-admin");
  assert.equal(adminEnteredMark.enteredByRole, "admin");

  // Test 8: Result calculation with mixed maxMarks (100 + 100 + 50 = 250)
  // Student 0: 92 + 88 + 45 = 225 / 250 = 90% -> Pass, Rank 1
  // Student 1: 0 (Math, Fail) + 40 + 25 = 65 / 250 = 26% -> Fail
  // Student 2: Absent in all 3 -> Absent
  const results = computeClassResults({
    db: dbAfterEntry,
    examId,
    classId: sc.clsIX,
  });
  const r0 = results.rows.find((r) => r.student.id === sc.studentsIX[0]);
  const r1 = results.rows.find((r) => r.student.id === sc.studentsIX[1]);
  const r2 = results.rows.find((r) => r.student.id === sc.studentsIX[2]);

  assert.equal(r0.totalObtained, 225);
  assert.equal(r0.totalMaxMarks, 250);
  assert.equal(r0.percentage, 90);
  assert.equal(r0.grade, "A2");
  assert.equal(r0.resultStatus, "Pass");
  assert.equal(r0.rank, 1);

  assert.equal(r1.totalObtained, 65);
  assert.equal(r1.totalMaxMarks, 250);
  assert.equal(r1.percentage, 26);
  assert.equal(r1.resultStatus, "Fail");
  assert.equal(r1.rank, null);

  assert.equal(r2.resultStatus, "Absent");
  assert.equal(r2.grade, "AB");

  // Finalisation & Publication
  const statsBefore = buildExaminationStats(dbAfterEntry, sc.sessionId);
  assert.ok(statsBefore.resultsReadyForPublication >= 1);

  const version1 = await finaliseExamination(
    examId,
    "Finalised by exam committee",
  );
  assert.equal(version1.versionNumber, 1);
  assert.equal(version1.status, "Finalised");

  await publishExaminationResults(examId, "Published for parents & students");
  const publishedDetail = getAdminExaminationDetail(readAdminWorkspace(), examId);
  assert.equal(publishedDetail.exam.status, "Locked");
  assert.equal(publishedDetail.exam.resultStatus, "Published");
  assert.ok(publishedDetail.exam.publishedAt);

  // Test 10b: Teacher cannot edit locked marks
  await loginTeacher(sc.teacherA);
  await assert.rejects(
    marksService.saveDraft(mathResp.responsibility.id, {}),
    /locked/i,
  );

  // Test 9: PDF generation (Individual, Class-wise consolidated, Bulk multi-page)
  await loginAdmin();
  const dbFinal = readAdminWorkspace();
  const singleDoc = await buildStudentReportCardPdf({
    db: dbFinal,
    exam: publishedDetail.exam,
    sessionName: publishedDetail.session.name,
    classLabel: "Class IX · A",
    studentRow: r0,
  });
  const singleBytes = singleDoc.output("arraybuffer");
  assert.ok(singleBytes.byteLength > 1000);
  assert.equal(
    new TextDecoder().decode(new Uint8Array(singleBytes.slice(0, 5))),
    "%PDF-",
  );

  const classDoc = await buildClassResultSheetPdf({
    db: dbFinal,
    exam: publishedDetail.exam,
    sessionName: publishedDetail.session.name,
    classLabel: "Class IX · A",
    classResults: results,
  });
  assert.ok(classDoc.output("arraybuffer").byteLength > 1000);

  const bulkDoc = await buildBulkReportCardsPdf({
    db: dbFinal,
    exam: publishedDetail.exam,
    sessionName: publishedDetail.session.name,
    items: results.rows.map((row) => ({
      classLabel: "Class IX · A",
      studentRow: row,
    })),
  });
  assert.equal(bulkDoc.internal.getNumberOfPages(), 3);

  // Test 11: Persistence & roster sync without deleting historical marks
  const newStu = await registerPerson("student", {
    name: "Late Admission Student",
    classId: sc.clsIX,
    roll: 4,
  });
  const addedCount = await syncExaminationRoster(examId, "Added late admission");
  assert.equal(addedCount, 1);
  const persistedDb = readDatabase();
  assert.equal(
    persistedDb.examinationStudentRoster.filter(
      (r) => r.examId === examId && r.classId === sc.clsIX,
    ).length,
    4,
  );
  assert.ok(
    persistedDb.studentMarks.some(
      (m) => m.examId === examId && m.studentId === newStu.profileId,
    ) === false,
  );

  // Reassigning teacher preserves marks & history
  await reassignResponsibilityTeacher(
    engResp.responsibility.id,
    sc.teacherA.profileId,
    "Transferring English evaluation",
  );
  const afterTransfer = readAdminWorkspace();
  assert.equal(
    afterTransfer.studentMarks.filter(
      (m) => m.responsibilityId === engResp.responsibility.id,
    ).length,
    3,
  );

  // Reopen & Return for correction workflow
  await reviewResponsibility(
    engResp.responsibility.id,
    "Return",
    "Verify student 2 essay question",
  );
  await loginTeacher(sc.teacherA);
  assert.equal(
    readTeacherWorkspace().examinationResponsibilities.find(
      (r) => r.id === engResp.responsibility.id,
    ).status,
    "Returned for Correction",
  );

  // Verify zero mark evaluation directly
  const zeroEval = evaluateStudentMark({
    exam: publishedDetail.exam,
    examSubject: compResp.examSubject,
    components: compResp.components,
    markRecord: {
      examStatus: "Present",
      scores: { [compCompId]: 0 },
    },
    scheme: resolveGradingScheme(dbFinal, publishedDetail.exam.gradingSchemeId),
  });
  assert.equal(zeroEval.complete, true);
  assert.equal(zeroEval.total, 0);
  assert.equal(zeroEval.passed, false);
});
