export {
  DEFAULT_EXAM_TYPES,
  RESPONSIBILITY_STATUSES,
  EDITABLE_RESPONSIBILITY_STATUSES,
  DEFAULT_EXAMINATION_SETTINGS,
  isResponsibilityEditableByTeacher,
  isResponsibilityOverdue,
  resolveExaminationSettings,
  resolveGradingScheme,
  calculateGrade,
  isScorePresent,
  validateComponentScore,
  effectiveComponentsForSubject,
  evaluateStudentMark,
  getResponsibilityRoster,
  computeResponsibilitySummary,
  computeClassResults,
  validateExamFinalisation,
} from "../../shared/utils/examinationUtils.js";

import {
  computeResponsibilitySummary,
  evaluateStudentMark,
} from "../../shared/utils/examinationUtils.js";

export function evaluateStudentExamMark({
  exam,
  examSubject,
  components,
  markRecord,
  scheme,
}) {
  return evaluateStudentMark({
    exam,
    examSubject,
    components,
    markRecord,
    scheme,
  });
}

export function computeExamSummary({
  exam,
  examSubject,
  responsibility,
  components,
  roster,
  studentMarks,
  scheme,
}) {
  return computeResponsibilitySummary({
    exam,
    examSubject,
    responsibility,
    components,
    roster,
    studentMarks,
    scheme,
  });
}
