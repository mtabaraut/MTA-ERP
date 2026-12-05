import { roster, classInfo } from "../utils/records.js";
import { computeExamSummary, resolveGradingScheme } from "../utils/gradingUtils.js";

export const examinationService = {
  listAssigned(db) {
    const assignedClassIds = new Set(db.classes.map((c) => c.id));
    return (db.examinations || [])
      .filter((exam) => assignedClassIds.has(exam.classId))
      .map((exam) => {
        const cls = classInfo(db, exam.classId, exam.subjectId);
        const components = (db.assessmentComponents || [])
          .filter((c) => c.examId === exam.id)
          .sort((a, b) => a.order - b.order);
        const submission = (db.marksSubmissions || []).find(
          (s) => s.examId === exam.id,
        );
        const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
        const students = roster(db, exam.classId);
        const summary = computeExamSummary({
          exam,
          components,
          roster: students,
          studentMarks: db.studentMarks || [],
          scheme,
        });
        return {
          exam,
          classInfo: cls,
          components,
          submission,
          scheme,
          roster: students,
          summary,
        };
      });
  },

  getById(db, examId) {
    return this.listAssigned(db).find((item) => item.exam.id === examId) || null;
  },
};
