import { change, logActivity } from "./store.js";
import { roster } from "../utils/records.js";
import {
  evaluateStudentExamMark,
  isScorePresent,
  resolveGradingScheme,
  validateComponentScore,
} from "../utils/gradingUtils.js";

const WRITABLE_SUBMISSION_STATES = ["Draft", "Correction Requested"];

export const marksService = {
  saveDraft(examId, entriesByStudent) {
    return change((db) => {
      const exam = (db.examinations || []).find((e) => e.id === examId);
      if (!exam) throw Error("This examination is unavailable.");
      const submission = (db.marksSubmissions || []).find(
        (s) => s.examId === examId,
      );
      if (submission && !WRITABLE_SUBMISSION_STATES.includes(submission.status)) {
        throw Error(
          "Submitted or approved marks cannot be edited directly.",
        );
      }

      const components = (db.assessmentComponents || []).filter(
        (c) => c.examId === examId,
      );
      const students = roster(db, exam.classId);
      const allowedIds = new Set(students.map((s) => s.id));
      const now = new Date().toISOString();

      const updated = (db.studentMarks || []).filter(
        (m) => m.examId !== examId || !allowedIds.has(m.studentId),
      );

      for (const student of students) {
        const input = entriesByStudent[student.id];
        if (!input || !allowedIds.has(student.id)) continue;

        const examStatus =
          input.examStatus === "Absent"
            ? "Absent"
            : input.examStatus === "Exempt" && exam.allowExempt
              ? "Exempt"
              : "Present";

        const cleanScores = {};
        if (examStatus === "Present") {
          for (const comp of components) {
            const raw = input.scores?.[comp.id];
            const check = validateComponentScore(raw, comp.maxMarks);
            if (!check.valid) {
              throw Error(
                `${student.name}: ${comp.name} marks must be between 0 and ${comp.maxMarks}.`,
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
          updated.push({
            id: `${examId}_${student.id}`,
            examId,
            studentId: student.id,
            classId: exam.classId,
            subjectId: exam.subjectId,
            academicSessionId: exam.academicSessionId || db.sessionId,
            sessionId: exam.sessionId || db.sessionId,
            teacherId: db.teachers[0].id,
            examStatus,
            scores: cleanScores,
            remarks: (input.remarks || "").trim(),
            updatedAt: now,
          });
        }
      }

      db.studentMarks = updated;
      if (submission) {
        submission.updatedAt = now;
      } else {
        db.marksSubmissions = [
          ...(db.marksSubmissions || []),
          {
            id: "sub-" + examId,
            examId,
            academicSessionId: db.sessionId,
            sessionId: db.sessionId,
            classId: exam.classId,
            subjectId: exam.subjectId,
            teacherId: db.teachers[0].id,
            status: "Draft",
            submittedAt: null,
            reviewedBy: "",
            feedback: "",
            updatedAt: now,
          },
        ];
      }

      logActivity(db, `Marks draft saved for ${exam.name}`);
    });
  },

  submit(examId, entriesByStudent) {
    return change((db) => {
      const exam = (db.examinations || []).find((e) => e.id === examId);
      if (!exam) throw Error("This examination is unavailable.");
      const submission = (db.marksSubmissions || []).find(
        (s) => s.examId === examId,
      );
      if (submission && !WRITABLE_SUBMISSION_STATES.includes(submission.status)) {
        throw Error("Marks for this examination have already been submitted.");
      }

      const components = (db.assessmentComponents || []).filter(
        (c) => c.examId === examId,
      );
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      const students = roster(db, exam.classId);
      const now = new Date().toISOString();

      const newRecords = [];
      for (const student of students) {
        const input = entriesByStudent[student.id];
        if (!input) {
          throw Error(`Enter marks or attendance status for ${student.name}.`);
        }
        const examStatus =
          input.examStatus === "Absent"
            ? "Absent"
            : input.examStatus === "Exempt" && exam.allowExempt
              ? "Exempt"
              : "Present";

        const cleanScores = {};
        if (examStatus === "Present") {
          for (const comp of components) {
            const raw = input.scores?.[comp.id];
            const check = validateComponentScore(raw, comp.maxMarks);
            if (!check.valid) {
              throw Error(
                `${student.name}: ${comp.name} marks must be between 0 and ${comp.maxMarks}.`,
              );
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

        const record = {
          id: `${examId}_${student.id}`,
          examId,
          studentId: student.id,
          classId: exam.classId,
          subjectId: exam.subjectId,
          academicSessionId: exam.academicSessionId || db.sessionId,
          sessionId: exam.sessionId || db.sessionId,
          teacherId: db.teachers[0].id,
          examStatus,
          scores: cleanScores,
          remarks: (input.remarks || "").trim(),
          updatedAt: now,
        };

        const evalRes = evaluateStudentExamMark({
          exam,
          components,
          markRecord: record,
          scheme,
        });
        if (!evalRes.complete || evalRes.hasInvalid) {
          throw Error(`Complete valid marks for ${student.name} before submitting.`);
        }
        newRecords.push(record);
      }

      db.studentMarks = [
        ...(db.studentMarks || []).filter((m) => m.examId !== examId || !students.some(s=>s.id===m.studentId)),
        ...newRecords,
      ];

      if (submission) {
        submission.status = "Submitted";
        submission.submittedAt = now;
        submission.updatedAt = now;
      } else {
        db.marksSubmissions = [
          ...(db.marksSubmissions || []),
          {
            id: "sub-" + examId,
            examId,
            academicSessionId: db.sessionId,
            sessionId: db.sessionId,
            classId: exam.classId,
            subjectId: exam.subjectId,
            teacherId: db.teachers[0].id,
            status: "Submitted",
            submittedAt: now,
            reviewedBy: "",
            feedback: "",
            updatedAt: now,
          },
        ];
      }

      logActivity(db, `Marks submitted for verification (${exam.name})`);
    });
  },

  requestCorrection(examId, { studentId, proposedCorrection, reason }) {
    return change((db) => {
      const exam = (db.examinations || []).find((e) => e.id === examId);
      if (!exam) throw Error("This examination is unavailable.");
      const student = roster(db, exam.classId).find((s) => s.id === studentId);
      if (!student) throw Error("Choose a student from this class.");
      if (!proposedCorrection?.trim() || !reason?.trim()) {
        throw Error("Enter the proposed correction and reason.");
      }

      const existing = (db.studentMarks || []).find(
        (m) => m.examId === examId && m.studentId === studentId,
      );

      db.marksCorrectionRequests = db.marksCorrectionRequests || [];
      db.marksCorrectionRequests.unshift({
        id: crypto.randomUUID(),
        examId,
        studentId,
        classId: exam.classId,
        subjectId: exam.subjectId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        teacherId: db.teachers[0].id,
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
