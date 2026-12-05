import { classInfo } from "../utils/records.js";
import {
  computeResponsibilitySummary,
  effectiveComponentsForSubject,
  getResponsibilityRoster,
  isResponsibilityEditableByTeacher,
  resolveGradingScheme,
} from "../../shared/utils/examinationUtils.js";
import { today } from "../../shared/utils/dates.js";

function mapResponsibilityBundle(db, resp) {
  const exam = (db.examinations || []).find(
    (e) => e.id === resp.examId && e.status !== "Draft" && e.status !== "Archived",
  );
  if (!exam) return null;

  const examSubject = (db.examinationSubjects || []).find(
    (es) =>
      es.id === resp.examSubjectId ||
      (es.examId === resp.examId &&
        es.classId === resp.classId &&
        es.subjectId === resp.subjectId),
  );
  const cls = classInfo(db, resp.classId, resp.subjectId);
  const subject = (db.subjects || []).find((s) => s.id === resp.subjectId);
  const components = effectiveComponentsForSubject(db, exam, examSubject);
  const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
  const students = getResponsibilityRoster(db, exam, resp);
  const submission = (db.marksSubmissions || []).find(
    (s) =>
      s.responsibilityId === resp.id ||
      (s.examId === resp.examId &&
        s.classId === resp.classId &&
        s.subjectId === resp.subjectId),
  );
  const marks = (db.studentMarks || []).filter(
    (m) =>
      m.responsibilityId === resp.id ||
      (m.examId === resp.examId &&
        m.classId === resp.classId &&
        m.subjectId === resp.subjectId),
  );
  const summary = computeResponsibilitySummary({
    exam,
    examSubject,
    responsibility: resp,
    components,
    roster: students,
    studentMarks: marks,
    scheme,
    referenceDate: today(),
  });

  const maxMarks = examSubject?.maxMarks ?? exam.maxMarks ?? 100;
  const passingMarks =
    examSubject?.passingMarks ??
    Math.round(maxMarks * ((scheme?.passPercentage ?? 33) / 100));

  return {
    id: resp.id,
    responsibility: resp,
    exam: {
      ...exam,
      maxMarks,
      passingMarks,
      marksEntryDeadline: resp.deadline || exam.marksEntryDeadline,
    },
    examSubject,
    classInfo: cls,
    subject,
    components,
    submission: submission || {
      id: `sub-${resp.id}`,
      responsibilityId: resp.id,
      examId: exam.id,
      status: resp.status,
      submittedAt: resp.submittedAt,
      feedback: resp.reviewRemarks,
    },
    scheme,
    roster: students,
    marks,
    summary,
    editable:
      !["Draft", "Locked", "Archived"].includes(exam.status) &&
      isResponsibilityEditableByTeacher(resp.status),
  };
}

export const examinationService = {
  listAssigned(db) {
    const teacherId = db.teacherId || db.teachers?.[0]?.id;
    const resps = (db.examinationResponsibilities || []).filter(
      (r) => !teacherId || r.responsibleTeacherId === teacherId,
    );
    return resps
      .map((r) => mapResponsibilityBundle(db, r))
      .filter(Boolean)
      .sort((a, b) =>
        (a.responsibility.deadline || a.exam.marksEntryDeadline || "").localeCompare(
          b.responsibility.deadline || b.exam.marksEntryDeadline || "",
        ),
      );
  },

  listGroupedByExam(db) {
    const flat = this.listAssigned(db);
    const groups = new Map();
    for (const item of flat) {
      const existing = groups.get(item.exam.id);
      if (existing) {
        existing.responsibilities.push(item);
      } else {
        groups.set(item.exam.id, {
          exam: item.exam,
          responsibilities: [item],
        });
      }
    }
    return [...groups.values()];
  },

  getById(db, idOrExamId) {
    const all = this.listAssigned(db);
    return (
      all.find((item) => item.id === idOrExamId) ||
      all.find((item) => item.exam.id === idOrExamId) ||
      null
    );
  },
};
