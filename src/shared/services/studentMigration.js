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

  for (const s of db.students) {
    s.photo ??= "";
    s.photoId ??= "";
  }

  for (const hw of db.homework || []) {
    hw.submissionRequired ??= true;
    hw.allowLateSubmission ??= true;
    hw.allowResubmission ??= true;
    hw.allowedFormats ??= "PDF, Image, Word";
  }

  // Migrate legacy boolean homeworkSubmissions into rich assignmentSubmissions once
  if (!db.assignmentSubmissions.length && (db.homeworkSubmissions || []).length) {
    const fallbackTimestamp = new Date().toISOString();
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
        submittedAt: hs.submittedAt || hw?.due || fallbackTimestamp,
        updatedAt: fallbackTimestamp,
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
          marksObtained: hw?.maxMarks
            ? Math.max(0, Math.round(hw.maxMarks * 0.85))
            : null,
          maxMarks: hw?.maxMarks || null,
          feedback: hs.remarks,
          status: "Evaluated",
          evaluatedAt: fallbackTimestamp,
          resubmissionAllowed: Boolean(hw?.allowResubmission),
        });
      }
    }
  }

  db.studentSchema = 1;
  return db;
}
