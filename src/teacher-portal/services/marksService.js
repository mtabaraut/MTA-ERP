import { change, logActivity } from "./store.js";
import {
  effectiveComponentsForSubject,
  evaluateStudentMark,
  getResponsibilityRoster,
  isResponsibilityEditableByTeacher,
  isScorePresent,
  resolveGradingScheme,
  validateComponentScore,
} from "../../shared/utils/examinationUtils.js";

function resolveTargetResponsibility(db, idOrExamId) {
  const teacherId = db.teacherId || db.teachers?.[0]?.id;
  const resp =
    (db.examinationResponsibilities || []).find(
      (r) => r.id === idOrExamId && r.responsibleTeacherId === teacherId,
    ) ||
    (db.examinationResponsibilities || []).find(
      (r) => r.examId === idOrExamId && r.responsibleTeacherId === teacherId,
    );
  if (!resp) {
    throw Error("This examination responsibility is unavailable or unauthorized.");
  }
  const exam = (db.examinations || []).find((e) => e.id === resp.examId);
  if (!exam || exam.status === "Draft" || exam.status === "Archived") {
    throw Error("This examination is not open for marks entry.");
  }
  const examSubject = (db.examinationSubjects || []).find(
    (es) =>
      es.id === resp.examSubjectId ||
      (es.examId === resp.examId &&
        es.classId === resp.classId &&
        es.subjectId === resp.subjectId),
  );
  return { resp, exam, examSubject, teacherId };
}

function syncSubmissionMirror(db, resp, exam, now) {
  db.marksSubmissions ??= [];
  const legacyStatus =
    resp.status === "Returned for Correction"
      ? "Correction Requested"
      : resp.status === "Not Started" || resp.status === "In Progress"
        ? "Draft"
        : resp.status;

  let submission =
    db.marksSubmissions.find((s) => s.responsibilityId === resp.id) ||
    db.marksSubmissions.find(
      (s) =>
        s.examId === resp.examId &&
        s.classId === resp.classId &&
        s.subjectId === resp.subjectId,
    );

  if (submission) {
    Object.assign(submission, {
      responsibilityId: resp.id,
      teacherId: resp.responsibleTeacherId,
      status: legacyStatus,
      submittedAt: resp.submittedAt,
      feedback: resp.reviewRemarks || submission.feedback || "",
      updatedAt: now,
    });
  } else {
    const single =
      (db.examinationSubjects || []).filter((es) => es.examId === resp.examId)
        .length <= 1;
    db.marksSubmissions.push({
      id: single ? `sub-${resp.examId}` : `sub-${resp.id}`,
      responsibilityId: resp.id,
      examId: resp.examId,
      academicSessionId: resp.academicSessionId,
      sessionId: resp.sessionId,
      classId: resp.classId,
      subjectId: resp.subjectId,
      teacherId: resp.responsibleTeacherId,
      status: legacyStatus,
      submittedAt: resp.submittedAt,
      reviewedBy: "",
      feedback: resp.reviewRemarks || "",
      updatedAt: now,
      examName: exam.name,
    });
  }
}

export const marksService = {
  saveDraft(idOrExamId, entriesByStudent) {
    return change((db, actor) => {
      const { resp, exam, examSubject, teacherId } = resolveTargetResponsibility(
        db,
        idOrExamId,
      );
      if (exam.status === "Locked") {
        throw Error("This examination is locked and cannot be edited.");
      }
      if (!isResponsibilityEditableByTeacher(resp.status)) {
        throw Error(
          `Marks are ${resp.status} and cannot be edited unless returned for correction.`,
        );
      }

      const components = effectiveComponentsForSubject(db, exam, examSubject);
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      const students = getResponsibilityRoster(db, exam, resp);
      const allowedIds = new Set(students.map((s) => s.id));
      const now = new Date().toISOString();
      const actorUserId = actor?.userId || teacherId;

      const prevByStu = new Map(
        (db.studentMarks || [])
          .filter(
            (m) =>
              (m.responsibilityId === resp.id ||
                (m.examId === exam.id &&
                  m.classId === resp.classId &&
                  m.subjectId === resp.subjectId)) &&
              allowedIds.has(m.studentId),
          )
          .map((m) => [m.studentId, m]),
      );

      const updated = (db.studentMarks || []).filter(
        (m) =>
          !(
            (m.responsibilityId === resp.id ||
              (m.examId === exam.id &&
                m.classId === resp.classId &&
                m.subjectId === resp.subjectId)) &&
            allowedIds.has(m.studentId)
          ),
      );

      let enteredCount = 0;

      for (const student of students) {
        const input = entriesByStudent[student.id];
        const existing = prevByStu.get(student.id);
        if (!input || !allowedIds.has(student.id)) {
          if (existing) {
            updated.push(existing);
            enteredCount += 1;
          }
          continue;
        }

        const examStatus =
          input.absent || input.examStatus === "Absent"
            ? "Absent"
            : input.examStatus === "Exempt" && exam.allowExempt
              ? "Exempt"
              : "Present";

        const cleanScores = {};
        if (examStatus === "Present") {
          for (const comp of components) {
            const raw = input.scores?.[comp.id];
            const check = validateComponentScore(raw, comp.maxMarks, {
              allowDecimals: Boolean(exam.allowDecimals),
            });
            if (!check.valid) {
              throw Error(
                `${student.name}: ${comp.name} — ${check.error}`,
              );
            }
            if (!check.missing) {
              cleanScores[comp.id] = check.value;
            }
          }
        }

        const hasAnyInput =
          examStatus !== "Present" ||
          Object.keys(cleanScores).length > 0 ||
          Boolean(input.remarks?.trim());

        if (hasAnyInput) {
          const rec = {
            id: existing?.id || `${resp.id}__${student.id}`,
            examId: exam.id,
            responsibilityId: resp.id,
            studentId: student.id,
            classId: resp.classId,
            sectionId: resp.sectionId,
            subjectId: resp.subjectId,
            academicSessionId: exam.academicSessionId || db.sessionId,
            sessionId: exam.sessionId || db.sessionId,
            teacherId,
            examStatus,
            absent: examStatus === "Absent",
            scores: cleanScores,
            maxMarks: examSubject?.maxMarks ?? exam.maxMarks,
            totalMarks: null,
            remarks: (input.remarks || "").trim(),
            enteredByUserId: existing?.enteredByUserId || actorUserId,
            enteredByRole: existing?.enteredByRole || "teacher",
            lastModifiedByUserId: actorUserId,
            lastModifiedByRole: actor?.actingTeacherId ? "admin" : "teacher",
            updatedAt: now,
          };
          const ev = evaluateStudentMark({
            exam,
            examSubject,
            components,
            markRecord: rec,
            scheme,
          });
          rec.totalMarks = ev.total;
          if (ev.complete || examStatus !== "Present" || Object.keys(cleanScores).length > 0) {
            enteredCount += 1;
          }
          updated.push(rec);
        }
      }

      db.studentMarks = updated;
      if (resp.status !== "Returned for Correction") {
        resp.status = enteredCount > 0 ? "In Progress" : "Not Started";
      }
      resp.lastUpdatedAt = now;
      syncSubmissionMirror(db, resp, exam, now);
      logActivity(db, `Marks draft saved for ${exam.name}`);
    });
  },

  submit(idOrExamId, entriesByStudent) {
    return change((db, actor) => {
      const { resp, exam, examSubject, teacherId } = resolveTargetResponsibility(
        db,
        idOrExamId,
      );
      if (exam.status === "Locked") {
        throw Error("This examination is locked.");
      }
      if (!isResponsibilityEditableByTeacher(resp.status)) {
        throw Error("Marks for this responsibility have already been submitted.");
      }

      const components = effectiveComponentsForSubject(db, exam, examSubject);
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      const students = getResponsibilityRoster(db, exam, resp);
      const now = new Date().toISOString();
      const actorUserId = actor?.userId || teacherId;

      const prevByStu = new Map(
        (db.studentMarks || [])
          .filter(
            (m) =>
              m.responsibilityId === resp.id ||
              (m.examId === exam.id &&
                m.classId === resp.classId &&
                m.subjectId === resp.subjectId),
          )
          .map((m) => [m.studentId, m]),
      );

      const newRecords = [];
      const revisions = [];
      const wasReturned = resp.status === "Returned for Correction";

      for (const student of students) {
        const input = entriesByStudent[student.id];
        if (!input) {
          throw Error(`Enter marks or attendance status for ${student.name}.`);
        }
        const examStatus =
          input.absent || input.examStatus === "Absent"
            ? "Absent"
            : input.examStatus === "Exempt" && exam.allowExempt
              ? "Exempt"
              : "Present";

        const cleanScores = {};
        if (examStatus === "Present") {
          for (const comp of components) {
            const raw = input.scores?.[comp.id];
            const check = validateComponentScore(raw, comp.maxMarks, {
              allowDecimals: Boolean(exam.allowDecimals),
            });
            if (!check.valid) {
              throw Error(`${student.name}: ${comp.name} — ${check.error}`);
            }
            if (check.missing && comp.required !== false) {
              throw Error(
                `${student.name}: ${comp.name} is required (enter 0 or mark Absent).`,
              );
            }
            if (!check.missing && isScorePresent(raw)) {
              cleanScores[comp.id] = check.value;
            }
          }
        }

        const existing = prevByStu.get(student.id);
        const record = {
          id: existing?.id || `${resp.id}__${student.id}`,
          examId: exam.id,
          responsibilityId: resp.id,
          studentId: student.id,
          classId: resp.classId,
          sectionId: resp.sectionId,
          subjectId: resp.subjectId,
          academicSessionId: exam.academicSessionId || db.sessionId,
          sessionId: exam.sessionId || db.sessionId,
          teacherId,
          examStatus,
          absent: examStatus === "Absent",
          scores: cleanScores,
          maxMarks: examSubject?.maxMarks ?? exam.maxMarks,
          totalMarks: null,
          remarks: (input.remarks || "").trim(),
          enteredByUserId: existing?.enteredByUserId || actorUserId,
          enteredByRole: existing?.enteredByRole || "teacher",
          lastModifiedByUserId: actorUserId,
          lastModifiedByRole: actor?.actingTeacherId ? "admin" : "teacher",
          updatedAt: now,
        };

        const evalRes = evaluateStudentMark({
          exam,
          examSubject,
          components,
          markRecord: record,
          scheme,
        });
        if (!evalRes.complete || evalRes.hasInvalid) {
          throw Error(
            `Complete valid marks for ${student.name} before submitting.`,
          );
        }
        record.totalMarks = evalRes.total;

        if (
          wasReturned &&
          existing &&
          (existing.examStatus !== record.examStatus ||
            JSON.stringify(existing.scores || {}) !==
              JSON.stringify(record.scores))
        ) {
          revisions.push({
            id: crypto.randomUUID(),
            examId: exam.id,
            responsibilityId: resp.id,
            studentId: student.id,
            classId: resp.classId,
            subjectId: resp.subjectId,
            responsibleTeacherId: teacherId,
            actorUserId,
            actorRole: actor?.actingTeacherId ? "admin" : "teacher",
            actorName: db.teachers?.[0]?.name || "Teacher",
            actingTeacherId: actor?.actingTeacherId || null,
            previousStatus: existing.examStatus,
            updatedStatus: record.examStatus,
            originalScores: existing.scores || {},
            updatedScores: record.scores,
            originalTotal: existing.totalMarks ?? null,
            updatedTotal: record.totalMarks,
            reason: "Resubmitted after correction request",
            timestamp: now,
          });
        }

        newRecords.push(record);
      }

      const allowedIds = new Set(students.map((s) => s.id));
      db.studentMarks = [
        ...(db.studentMarks || []).filter(
          (m) =>
            !(
              (m.responsibilityId === resp.id ||
                (m.examId === exam.id &&
                  m.classId === resp.classId &&
                  m.subjectId === resp.subjectId)) &&
              allowedIds.has(m.studentId)
            ),
        ),
        ...newRecords,
      ];

      if (revisions.length) {
        db.marksRevisionHistory = [
          ...revisions,
          ...(db.marksRevisionHistory || []),
        ];
      }

      resp.status = "Submitted";
      resp.submittedAt = now;
      resp.submittedByUserId = actorUserId;
      resp.submittedByRole = actor?.actingTeacherId ? "admin" : "teacher";
      resp.lastUpdatedAt = now;
      syncSubmissionMirror(db, resp, exam, now);

      logActivity(db, `Marks submitted for verification (${exam.name})`);
    });
  },

  requestCorrection(idOrExamId, { studentId, proposedCorrection, reason }) {
    return change((db) => {
      const { resp, exam, teacherId } = resolveTargetResponsibility(
        db,
        idOrExamId,
      );
      const student = getResponsibilityRoster(db, exam, resp).find(
        (s) => s.id === studentId,
      );
      if (!student) throw Error("Choose a student from this class.");
      if (!proposedCorrection?.trim() || !reason?.trim()) {
        throw Error("Enter the proposed correction and reason.");
      }

      const existing = (db.studentMarks || []).find(
        (m) =>
          (m.responsibilityId === resp.id || m.examId === exam.id) &&
          m.studentId === studentId,
      );

      db.marksCorrectionRequests = db.marksCorrectionRequests || [];
      db.marksCorrectionRequests.unshift({
        id: crypto.randomUUID(),
        responsibilityId: resp.id,
        examId: exam.id,
        studentId,
        classId: resp.classId,
        subjectId: resp.subjectId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        teacherId,
        existingMarks: existing?.scores || {},
        existingStatus: existing?.examStatus || "Not Entered",
        proposedCorrection: proposedCorrection.trim(),
        reason: reason.trim(),
        status: "Pending",
        createdAt: new Date().toISOString(),
      });

      logActivity(
        db,
        `Marks correction requested for ${student.name} (${exam.name})`,
      );
    });
  },
};
