import { DEMO_STUDENT_ID, DEMO_STUDENT_IDENTITY } from "../constants/demoAuth.js";

const SEEDED_STUDENT_VERIFIER =
  "38a0036c9eb45fb06771e4bf83570d632b13b1b967cfda687b478cdbd4cf4546";
const SEEDED_TIMESTAMP = "2026-04-01T08:30:00.000Z";

export const STUDENT_COLLECTIONS = Object.freeze([
  "assignmentSubmissions",
  "assignmentSubmissionVersions",
  "submissionAttachments",
  "assignmentEvaluations",
  "learningResources",
  "resourceBookmarks",
  "studentProfileCorrectionRequests",
  "studentDocumentRequests",
  "studentPreferences",
]);

function buildDefaultLearningResources(db) {
  const sessionId = db.sessionId || db.academicSessions?.[0]?.id || "session-2026";
  const classes = db.classes || [];
  const subjects = db.subjects || [];
  const teacherId = db.teachers?.[0]?.id || "teacher-meera";
  if (!classes.length || !subjects.length) return [];

  const cls0 = classes[0]?.id;
  const cls1 = classes[1]?.id || cls0;
  const subMath = subjects.find((s) => s.id === "math")?.id || subjects[0]?.id;
  const subPhys = subjects.find((s) => s.id === "physics")?.id || subMath;
  const subSci = subjects.find((s) => s.id === "science")?.id || subMath;

  return [
    {
      id: "lres-seed-1",
      title: "Linear Equations Formula & Worked Examples",
      description: "Concise chapter revision notes with step-by-step practice equations.",
      classId: cls0,
      subjectId: subMath,
      teacherId,
      sessionId,
      chapterName: "Linear Equations",
      resourceType: "Revision Notes",
      fileName: "linear_equations_notes.pdf",
      fileSize: 245760,
      externalUrl: "",
      publishedDate: "2026-04-02",
      status: "Published",
    },
    {
      id: "lres-seed-2",
      title: "Quadratic Formula & Geometry Worksheet",
      description: "Extra numerical problems for classroom practice and board preparation.",
      classId: cls0,
      subjectId: subMath,
      teacherId,
      sessionId,
      chapterName: "Geometry & Algebra",
      resourceType: "Worksheet",
      fileName: "geometry_practice_sheet.pdf",
      fileSize: 184320,
      externalUrl: "",
      publishedDate: "2026-04-05",
      status: "Published",
    },
    {
      id: "lres-seed-3",
      title: "Motion, Velocity & Laws of Force Presentation",
      description: "Slide summary covering velocity-time graphs and Newton's three laws.",
      classId: cls1,
      subjectId: subPhys,
      teacherId,
      sessionId,
      chapterName: "Motion and Force",
      resourceType: "Presentation",
      fileName: "laws_of_motion_slides.pptx",
      fileSize: 512000,
      externalUrl: "",
      publishedDate: "2026-04-07",
      status: "Published",
    },
    {
      id: "lres-seed-4",
      title: "Science Practical Lab Safety & Observation Format",
      description: "Standard format for writing school laboratory records and observations.",
      classId: cls0,
      subjectId: subSci,
      teacherId,
      sessionId,
      chapterName: "Lab Guidelines",
      resourceType: "Reference Document",
      fileName: "lab_observation_format.docx",
      fileSize: 128000,
      externalUrl: "",
      publishedDate: "2026-04-08",
      status: "Published",
    },
  ];
}

export function ensureStudentSchema(db) {
  if (!db || typeof db !== "object") return db;

  for (const key of STUDENT_COLLECTIONS) {
    if (key === "studentPreferences") {
      db[key] ??= {};
    } else {
      db[key] ??= [];
    }
  }

  db.students ??= [];
  db.users ??= [];

  // Ensure every student record has consistent photo metadata fields without bloating storage
  for (const s of db.students) {
    s.photo ??= "";
    s.photoId ??= "";
  }

  // Provision active prototype demo user for seeded first student (`s-0-0`) if not yet provisioned
  const demoStudent =
    db.students.find((s) => s.id === DEMO_STUDENT_ID) || db.students[0];
  if (
    demoStudent &&
    !db.users.some(
      (u) =>
        u.profileId === demoStudent.id ||
        u.loginId?.toLowerCase() === DEMO_STUDENT_IDENTITY.loginId,
    )
  ) {
    db.users.push({
      id: "student-user-demo",
      profileId: demoStudent.id,
      role: "student",
      name: demoStudent.name,
      loginId: DEMO_STUDENT_IDENTITY.loginId,
      status: "Active",
      permissions: [],
      createdAt: SEEDED_TIMESTAMP,
      revision: 1,
      passwordChangeRequired: false,
      salt: "student-local-seed",
      verifier: SEEDED_STUDENT_VERIFIER,
    });
  }

  // Enrich homework defaults cleanly without altering existing teacher submissions
  for (const hw of db.homework || []) {
    hw.submissionRequired ??= true;
    hw.allowLateSubmission ??= true;
    hw.allowResubmission ??= true;
    hw.allowedFormats ??= "PDF, Image, Word";
  }

  // Migrate legacy boolean homeworkSubmissions into rich assignmentSubmissions once
  if (!db.assignmentSubmissions.length && (db.homeworkSubmissions || []).length) {
    for (const hs of db.homeworkSubmissions) {
      if (!hs.submitted) continue;
      const hw = (db.homework || []).find((h) => h.id === hs.homeworkId);
      const stu = db.students.find((s) => s.id === hs.studentId);
      const subId = `asub-${hs.homeworkId}__${hs.studentId}`;
      const status = hs.remarks ? "Evaluated" : "Submitted";
      db.assignmentSubmissions.push({
        id: subId,
        assignmentId: hs.homeworkId,
        studentId: hs.studentId,
        sessionId: hs.sessionId || hw?.sessionId || db.sessionId,
        enrollmentId: `enrol-${hs.studentId}`,
        classId: hw?.classId || stu?.classId || "",
        submissionText: hs.submissionText || "Submitted in class notebook.",
        attachments: hs.attachments || [],
        studentRemarks: hs.studentRemarks || "",
        status,
        submittedAt: hs.submittedAt || hw?.due || SEEDED_TIMESTAMP,
        updatedAt: SEEDED_TIMESTAMP,
        version: 1,
        isLate: false,
        evaluationId: hs.remarks ? `aeval-${subId}` : "",
      });
      if (hs.remarks) {
        db.assignmentEvaluations.push({
          id: `aeval-${subId}`,
          submissionId: subId,
          assignmentId: hs.homeworkId,
          studentId: hs.studentId,
          teacherId: hw?.teacherId || db.teachers?.[0]?.id || "",
          marksObtained: hw?.maxMarks ? Math.max(0, Math.round(hw.maxMarks * 0.85)) : null,
          maxMarks: hw?.maxMarks || null,
          feedback: hs.remarks,
          status: "Evaluated",
          evaluatedAt: SEEDED_TIMESTAMP,
          resubmissionAllowed: Boolean(hw?.allowResubmission),
        });
      }
    }
  }

  if (!db.learningResources.length) {
    db.learningResources = buildDefaultLearningResources(db);
  }

  db.studentSchema = 1;
  return db;
}
