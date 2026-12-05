import { today } from "./dates.js";

export const DEFAULT_EXAM_TYPES = Object.freeze([
  "Unit Test",
  "Periodic Test",
  "Quarterly Examination",
  "Half Yearly Examination",
  "Pre-Board Examination",
  "Annual Examination",
  "Practical Examination",
  "Internal Assessment",
  "Custom Examination",
]);

export const RESPONSIBILITY_STATUSES = Object.freeze([
  "Not Started",
  "In Progress",
  "Submitted",
  "Returned for Correction",
  "Approved",
  "Locked",
]);

export const EDITABLE_RESPONSIBILITY_STATUSES = Object.freeze([
  "Not Started",
  "In Progress",
  "Returned for Correction",
]);

export const DEFAULT_EXAMINATION_SETTINGS = Object.freeze({
  examTypes: [...DEFAULT_EXAM_TYPES],
  defaultGradingSchemeId: "scheme-cbse-8",
  defaultMaxMarks: 100,
  defaultPassingPercentage: 33,
  allowDecimalsByDefault: false,
  defaultPassingCriteria: "subject-and-overall",
  rankingEnabledByDefault: false,
  defaultTieHandling: "competition",
  reportCardFooterNote: "",
  showClassTeacherSignature: true,
  showPrincipalSignature: true,
});

export function isResponsibilityEditableByTeacher(status) {
  return EDITABLE_RESPONSIBILITY_STATUSES.includes(status || "Not Started");
}

export function isResponsibilityOverdue(
  responsibility,
  exam,
  referenceDate = today(),
) {
  if (!responsibility || !exam) return false;
  if (["Draft", "Archived", "Locked"].includes(exam.status)) return false;
  if (["Submitted", "Approved", "Locked"].includes(responsibility.status)) {
    return false;
  }
  const deadline = responsibility.deadline || exam.marksEntryDeadline;
  return Boolean(deadline && deadline < referenceDate);
}

export function resolveExaminationSettings(db) {
  const saved = db?.examinationSettings || {};
  return {
    ...DEFAULT_EXAMINATION_SETTINGS,
    ...saved,
    examTypes:
      Array.isArray(saved.examTypes) && saved.examTypes.length
        ? saved.examTypes
        : [...DEFAULT_EXAM_TYPES],
  };
}

export function resolveGradingScheme(db, schemeId) {
  return (
    (db?.gradingSchemes || []).find(
      (g) => g.id === schemeId && g.status !== "Archived",
    ) ||
    (db?.gradingSchemes || []).find((g) => g.id === schemeId) ||
    (db?.gradingSchemes || []).find((g) => g.status !== "Archived") ||
    (db?.gradingSchemes || [])[0] || {
      id: "default",
      name: "Standard Scale",
      passPercentage: 33,
      bands: [
        { grade: "A", min: 80, max: 100, label: "Excellent" },
        { grade: "B", min: 60, max: 79, label: "Good" },
        { grade: "C", min: 33, max: 59, label: "Pass" },
        {
          grade: "D",
          min: 0,
          max: 32,
          label: "May benefit from additional support",
        },
      ],
    }
  );
}

export function calculateGrade(percentage, scheme) {
  if (percentage == null || !Number.isFinite(percentage)) {
    return { grade: "—", label: "" };
  }
  const rounded = Math.round(percentage);
  const bands = scheme?.bands || [];
  const band = bands.find((b) => rounded >= b.min && rounded <= b.max);
  if (band) return { grade: band.grade, label: band.label || "" };
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  const fallback = sorted.find((b) => rounded >= b.min) || sorted.at(-1);
  return fallback
    ? { grade: fallback.grade, label: fallback.label || "" }
    : { grade: "—", label: "" };
}

export function isScorePresent(raw) {
  return raw !== "" && raw !== null && raw !== undefined;
}

export function validateComponentScore(
  raw,
  maxMarks,
  { allowDecimals = false } = {},
) {
  if (!isScorePresent(raw)) {
    return { valid: true, missing: true, value: null, error: "" };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > maxMarks) {
    return {
      valid: false,
      missing: false,
      value: raw,
      error: `Enter marks between 0 and ${maxMarks}.`,
    };
  }
  if (!allowDecimals && !Number.isInteger(num)) {
    return {
      valid: false,
      missing: false,
      value: raw,
      error: "Whole numbers only (decimal marks disabled).",
    };
  }
  return {
    valid: true,
    missing: false,
    value: Math.round(num * 100) / 100,
    error: "",
  };
}

export function effectiveComponentsForSubject(db, exam, examSubject) {
  const all = db?.assessmentComponents || [];
  const matched = examSubject
    ? all.filter((c) => c.examSubjectId === examSubject.id)
    : [];
  const byClassSubject =
    matched.length || !examSubject
      ? matched
      : all.filter(
          (c) =>
            c.examId === exam?.id &&
            c.classId === examSubject.classId &&
            c.subjectId === examSubject.subjectId,
        );
  const fallback =
    byClassSubject.length || !exam
      ? byClassSubject
      : all.filter((c) => c.examId === exam.id && !c.examSubjectId);

  const sorted = [...fallback].sort((a, b) => (a.order || 0) - (b.order || 0));
  if (sorted.length) return sorted;

  const maxMarks = Number(examSubject?.maxMarks ?? exam?.maxMarks ?? 100);
  return [
    {
      id: `${examSubject?.id || exam?.id || "comp"}__total`,
      examId: exam?.id,
      examSubjectId: examSubject?.id || null,
      classId: examSubject?.classId || exam?.classId,
      subjectId: examSubject?.subjectId || exam?.subjectId,
      name: "Marks",
      maxMarks,
      required: true,
      isDefaultTotal: true,
      order: 1,
    },
  ];
}

export function evaluateStudentMark({
  exam,
  examSubject,
  components,
  markRecord,
  scheme,
}) {
  const activeComponents =
    components && components.length
      ? components
      : effectiveComponentsForSubject(null, exam, examSubject);
  const examStatus = markRecord?.absent
    ? "Absent"
    : markRecord?.examStatus || "Present";
  const scores = markRecord?.scores || {};
  const maxMarks = activeComponents.reduce(
    (sum, c) => sum + Number(c.maxMarks || 0),
    0,
  );
  const passingMarks =
    examSubject?.passingMarks != null
      ? Number(examSubject.passingMarks)
      : Math.round(maxMarks * ((scheme?.passPercentage ?? 33) / 100) * 100) /
        100;

  if (examStatus === "Absent") {
    return {
      examStatus: "Absent",
      absent: true,
      enteredCount: activeComponents.length,
      requiredCount: activeComponents.filter((c) => c.required !== false).length,
      complete: true,
      hasInvalid: false,
      total: null,
      maxMarks,
      passingMarks,
      percentage: null,
      grade: "AB",
      gradeLabel: "Absent",
      passed: false,
    };
  }

  if (examStatus === "Exempt" && exam?.allowExempt) {
    return {
      examStatus: "Exempt",
      absent: false,
      enteredCount: activeComponents.length,
      requiredCount: activeComponents.filter((c) => c.required !== false).length,
      complete: true,
      hasInvalid: false,
      total: null,
      maxMarks,
      passingMarks,
      percentage: null,
      grade: "EX",
      gradeLabel: "Exempt",
      passed: true,
    };
  }

  let total = 0;
  let enteredCount = 0;
  let requiredMissing = 0;
  let hasInvalid = false;
  let allCompPassed = true;

  activeComponents.forEach((comp) => {
    const check = validateComponentScore(scores[comp.id], comp.maxMarks, {
      allowDecimals: Boolean(exam?.allowDecimals),
    });
    if (!check.valid) {
      hasInvalid = true;
    } else if (!check.missing) {
      enteredCount += 1;
      total += check.value;
      if (comp.passingMarks != null && check.value < Number(comp.passingMarks)) {
        allCompPassed = false;
      }
    } else if (comp.required !== false) {
      requiredMissing += 1;
    }
  });

  const complete = !hasInvalid && requiredMissing === 0 && enteredCount > 0;
  const roundedTotal = complete ? Math.round(total * 100) / 100 : null;
  const percentage =
    complete && maxMarks > 0
      ? Math.round((roundedTotal * 1000) / maxMarks) / 10
      : null;
  const { grade, label: gradeLabel } = calculateGrade(percentage, scheme);
  const passed = complete
    ? roundedTotal >= passingMarks && allCompPassed
    : null;

  return {
    examStatus: "Present",
    absent: false,
    enteredCount,
    requiredCount: activeComponents.filter((c) => c.required !== false).length,
    complete,
    hasInvalid,
    total: roundedTotal,
    maxMarks,
    passingMarks,
    percentage,
    grade,
    gradeLabel,
    passed,
  };
}

export function getResponsibilityRoster(db, exam, responsibility) {
  if (!db || !responsibility) return [];
  const subject = (db.subjects || []).find(
    (s) => s.id === responsibility.subjectId,
  );
  const savedRoster = (db.examinationStudentRoster || []).filter(
    (r) =>
      r.examId === responsibility.examId &&
      r.classId === responsibility.classId &&
      r.status !== "Withdrawn",
  );

  let students;
  if (savedRoster.length > 0) {
    students = savedRoster.map((r) => {
      const live = (db.students || []).find((s) => s.id === r.studentId);
      return {
        id: r.studentId,
        name: live?.name || r.studentName || "Student",
        roll: live?.classId === r.classId ? live.roll : r.roll,
        admission: live?.admission || r.admission || "",
        classId: r.classId,
        electiveIds: live?.electiveIds || r.electiveIds || [],
        status: live?.status || "Active",
      };
    });
  } else {
    students = (db.students || [])
      .filter(
        (s) =>
          s.classId === responsibility.classId &&
          s.status !== "Archived" &&
          s.status !== "Withdrawn",
      )
      .map((s) => ({ ...s }));
  }

  if (subject?.optional) {
    students = students.filter(
      (s) =>
        Array.isArray(s.electiveIds) && s.electiveIds.includes(subject.id),
    );
  }

  return students.sort((a, b) => (Number(a.roll) || 0) - (Number(b.roll) || 0));
}

export function computeResponsibilitySummary({
  exam,
  examSubject,
  responsibility,
  components,
  roster,
  studentMarks,
  scheme,
  referenceDate = today(),
}) {
  const respId = responsibility?.id;
  const byStudent = new Map(
    (studentMarks || [])
      .filter((m) =>
        respId
          ? m.responsibilityId === respId ||
            (m.examId === exam?.id &&
              m.classId === responsibility.classId &&
              m.subjectId === responsibility.subjectId)
          : m.examId === exam?.id,
      )
      .map((m) => [m.studentId, m]),
  );

  let enteredCount = 0;
  let absentCount = 0;
  let exemptCount = 0;
  let passCount = 0;
  let failCount = 0;
  const presentTotals = [];
  const presentPercentages = [];

  (roster || []).forEach((student) => {
    const evalRes = evaluateStudentMark({
      exam,
      examSubject,
      components,
      markRecord: byStudent.get(student.id),
      scheme,
    });
    if (evalRes.examStatus === "Absent") {
      absentCount += 1;
      enteredCount += 1;
    } else if (evalRes.examStatus === "Exempt") {
      exemptCount += 1;
      enteredCount += 1;
    } else if (evalRes.complete) {
      enteredCount += 1;
      presentTotals.push(evalRes.total);
      presentPercentages.push(evalRes.percentage);
      if (evalRes.passed) passCount += 1;
      else failCount += 1;
    }
  });

  const totalStudents = (roster || []).length;
  const pendingCount = Math.max(0, totalStudents - enteredCount);
  const averageMarks = presentTotals.length
    ? Math.round(
        (presentTotals.reduce((a, b) => a + b, 0) * 10) / presentTotals.length,
      ) / 10
    : null;
  const averagePercentage = presentPercentages.length
    ? Math.round(
        (presentPercentages.reduce((a, b) => a + b, 0) * 10) /
          presentPercentages.length,
      ) / 10
    : null;
  const highestMarks = presentTotals.length
    ? Math.max(...presentTotals)
    : null;
  const lowestMarks = presentTotals.length ? Math.min(...presentTotals) : null;
  const completionPercentage = totalStudents
    ? Math.round((enteredCount * 100) / totalStudents)
    : 0;

  let derivedStatus = responsibility?.status || "Not Started";
  if (derivedStatus === "Draft") {
    derivedStatus = enteredCount > 0 ? "In Progress" : "Not Started";
  }
  if (derivedStatus === "Correction Requested") {
    derivedStatus = "Returned for Correction";
  }

  return {
    totalStudents,
    enteredCount,
    pendingCount,
    absentCount,
    exemptCount,
    passCount,
    failCount,
    averageMarks,
    averagePercentage,
    highestMarks,
    lowestMarks,
    completionPercentage,
    derivedStatus,
    isOverdue: isResponsibilityOverdue(responsibility, exam, referenceDate),
  };
}

export function computeClassResults({ db, examId, classId }) {
  const exam = (db.examinations || []).find((e) => e.id === examId);
  if (!exam) return null;

  const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
  const examSubjects = (db.examinationSubjects || [])
    .filter((es) => es.examId === examId && es.classId === classId)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const responsibilities = (db.examinationResponsibilities || []).filter(
    (r) => r.examId === examId && r.classId === classId,
  );
  const respBySub = new Map(responsibilities.map((r) => [r.subjectId, r]));

  const savedRoster = (db.examinationStudentRoster || []).filter(
    (r) =>
      r.examId === examId &&
      r.classId === classId &&
      r.status !== "Withdrawn",
  );
  const baseStudents = savedRoster.length
    ? savedRoster.map((r) => {
        const live = (db.students || []).find((s) => s.id === r.studentId);
        return {
          id: r.studentId,
          name: live?.name || r.studentName || "Student",
          roll: live?.classId === classId ? live.roll : r.roll,
          admission: live?.admission || r.admission || "",
          classId,
          electiveIds: live?.electiveIds || r.electiveIds || [],
        };
      })
    : (db.students || [])
        .filter((s) => s.classId === classId && s.status !== "Archived")
        .map((s) => ({ ...s }));

  baseStudents.sort((a, b) => (Number(a.roll) || 0) - (Number(b.roll) || 0));

  const rows = baseStudents.map((student) => {
    let totalObtained = 0;
    let totalMaxMarks = 0;
    let hasIncomplete = false;
    let allSubjectsPassed = true;
    let presentSubjectCount = 0;
    let absentSubjectCount = 0;
    let applicableCount = 0;

    const subjectEntries = examSubjects.map((es) => {
      const subject = (db.subjects || []).find((s) => s.id === es.subjectId);
      const isOptionalSkipped =
        subject?.optional &&
        (!Array.isArray(student.electiveIds) ||
          !student.electiveIds.includes(subject.id));

      if (isOptionalSkipped) {
        return {
          examSubject: es,
          subject,
          applicable: false,
          evalRes: null,
          markRecord: null,
          components: [],
          responsibility: respBySub.get(es.subjectId) || null,
        };
      }

      applicableCount += 1;
      const resp = respBySub.get(es.subjectId) || null;
      const components = effectiveComponentsForSubject(db, exam, es);
      const markRecord = (db.studentMarks || []).find(
        (m) =>
          m.studentId === student.id &&
          ((resp && m.responsibilityId === resp.id) ||
            (m.examId === examId &&
              m.classId === classId &&
              m.subjectId === es.subjectId)),
      );
      const evalRes = evaluateStudentMark({
        exam,
        examSubject: es,
        components,
        markRecord,
        scheme,
      });

      if (evalRes.examStatus === "Exempt") {
        // Exempt does not count toward maxMarks or obtained
      } else if (evalRes.examStatus === "Absent") {
        absentSubjectCount += 1;
        totalMaxMarks += evalRes.maxMarks;
        allSubjectsPassed = false;
      } else if (!evalRes.complete) {
        hasIncomplete = true;
        totalMaxMarks += evalRes.maxMarks;
      } else {
        presentSubjectCount += 1;
        totalObtained += evalRes.total;
        totalMaxMarks += evalRes.maxMarks;
        if (!evalRes.passed) allSubjectsPassed = false;
      }

      return {
        examSubject: es,
        subject,
        applicable: true,
        evalRes,
        markRecord,
        components,
        responsibility: resp,
      };
    });

    const roundedObtained = Math.round(totalObtained * 100) / 100;
    const percentage =
      !hasIncomplete && totalMaxMarks > 0 && presentSubjectCount > 0
        ? Math.round((roundedObtained * 1000) / totalMaxMarks) / 10
        : !hasIncomplete && absentSubjectCount > 0 && presentSubjectCount === 0
          ? 0
          : null;

    const { grade, label: gradeLabel } =
      hasIncomplete || percentage == null
        ? { grade: "—", label: "Incomplete" }
        : absentSubjectCount === applicableCount && applicableCount > 0
          ? { grade: "AB", label: "Absent" }
          : calculateGrade(percentage, scheme);

    let resultStatus = "Incomplete";
    if (!applicableCount || hasIncomplete) {
      resultStatus = "Incomplete";
    } else if (absentSubjectCount === applicableCount) {
      resultStatus = "Absent";
    } else {
      const overallPass =
        percentage != null && percentage >= (scheme?.passPercentage ?? 33);
      const passCriteria = exam.passingCriteria || "subject-and-overall";
      const passed =
        passCriteria === "overall"
          ? overallPass
          : overallPass && allSubjectsPassed;
      resultStatus = passed ? "Pass" : "Fail";
    }

    return {
      student,
      roll: student.roll,
      studentName: student.name,
      admission: student.admission,
      subjectEntries,
      totalObtained: hasIncomplete ? null : roundedObtained,
      totalMaxMarks,
      percentage: hasIncomplete ? null : percentage,
      grade,
      gradeLabel,
      resultStatus,
      rank: null,
    };
  });

  // Ranking only when explicitly enabled by Admin and tie-handling configured
  if (exam.rankingEnabled && exam.tieHandling !== "none") {
    const rankable = rows
      .filter((r) => r.resultStatus === "Pass" && r.totalObtained != null)
      .sort((a, b) => b.totalObtained - a.totalObtained);

    let prevScore = null;
    let currentRank = 0;
    rankable.forEach((row, idx) => {
      if (prevScore === null || row.totalObtained < prevScore) {
        currentRank =
          exam.tieHandling === "dense" ? currentRank + 1 : idx + 1;
        prevScore = row.totalObtained;
      }
      row.rank = currentRank;
    });
  }

  const completeRows = rows.filter((r) => r.resultStatus !== "Incomplete");
  const passedCount = rows.filter((r) => r.resultStatus === "Pass").length;
  const failedCount = rows.filter((r) => r.resultStatus === "Fail").length;
  const absentCount = rows.filter((r) => r.resultStatus === "Absent").length;
  const incompleteCount = rows.filter(
    (r) => r.resultStatus === "Incomplete",
  ).length;
  const pctValues = completeRows
    .map((r) => r.percentage)
    .filter((v) => v != null);

  return {
    exam,
    scheme,
    examSubjects,
    rows,
    summary: {
      totalStudents: rows.length,
      completeCount: completeRows.length,
      incompleteCount,
      passedCount,
      failedCount,
      absentCount,
      highestPercentage: pctValues.length ? Math.max(...pctValues) : null,
      averagePercentage: pctValues.length
        ? Math.round(
            (pctValues.reduce((a, b) => a + b, 0) * 10) / pctValues.length,
          ) / 10
        : null,
      passPercentage: completeRows.length
        ? Math.round((passedCount * 1000) / completeRows.length) / 10
        : null,
    },
  };
}

export function validateExamFinalisation(db, examId) {
  const issues = [];
  const exam = (db.examinations || []).find((e) => e.id === examId);
  if (!exam) {
    return {
      ready: false,
      issues: [{ type: "missing_exam", message: "Examination not found." }],
    };
  }
  if (exam.status === "Draft") {
    issues.push({
      type: "draft_exam",
      message: "Publish the examination before finalising results.",
    });
  }

  const classes = (db.examinationClasses || []).filter(
    (ec) => ec.examId === examId,
  );
  const subjects = (db.examinationSubjects || []).filter(
    (es) => es.examId === examId,
  );
  const resps = (db.examinationResponsibilities || []).filter(
    (r) => r.examId === examId,
  );

  if (!classes.length) {
    issues.push({
      type: "no_classes",
      message: "No classes or sections are configured for this examination.",
    });
  }
  if (!subjects.length) {
    issues.push({
      type: "no_subjects",
      message: "No subjects are configured for this examination.",
    });
  }

  const scheme = resolveGradingScheme(db, exam.gradingSchemeId);

  for (const es of subjects) {
    const cls = (db.classes || []).find((c) => c.id === es.classId);
    const sec = (db.sections || []).find((s) => s.id === cls?.sectionId);
    const subj = (db.subjects || []).find((s) => s.id === es.subjectId);
    const label = `${cls?.name || es.classId}${sec ? " · " + sec.name : ""} — ${subj?.name || es.subjectId}`;

    const resp = resps.find(
      (r) => r.classId === es.classId && r.subjectId === es.subjectId,
    );
    if (!resp) {
      issues.push({
        type: "missing_responsibility",
        classId: es.classId,
        subjectId: es.subjectId,
        message: `${label}: Missing marks-entry responsibility record.`,
      });
      continue;
    }

    if (!resp.responsibleTeacherId) {
      issues.push({
        type: "unassigned_teacher",
        responsibilityId: resp.id,
        classId: es.classId,
        subjectId: es.subjectId,
        message: `${label}: No responsible teacher or administrator assigned.`,
      });
    }

    if (!["Approved", "Locked"].includes(resp.status)) {
      issues.push({
        type: "unapproved_marks",
        responsibilityId: resp.id,
        classId: es.classId,
        subjectId: es.subjectId,
        message: `${label}: Responsibility status is "${resp.status}" (must be Approved before finalisation).`,
      });
    }

    const roster = getResponsibilityRoster(db, exam, resp);
    const components = effectiveComponentsForSubject(db, exam, es);
    const marks = (db.studentMarks || []).filter(
      (m) =>
        m.responsibilityId === resp.id ||
        (m.examId === examId &&
          m.classId === es.classId &&
          m.subjectId === es.subjectId),
    );
    const byStu = new Map(marks.map((m) => [m.studentId, m]));

    let missingCount = 0;
    let invalidCount = 0;
    roster.forEach((stu) => {
      const ev = evaluateStudentMark({
        exam,
        examSubject: es,
        components,
        markRecord: byStu.get(stu.id),
        scheme,
      });
      if (ev.hasInvalid) invalidCount += 1;
      else if (!ev.complete) missingCount += 1;
    });

    if (invalidCount > 0) {
      issues.push({
        type: "invalid_marks",
        responsibilityId: resp.id,
        classId: es.classId,
        subjectId: es.subjectId,
        message: `${label}: ${invalidCount} student record(s) have marks outside allowed limits.`,
      });
    }
    if (missingCount > 0) {
      issues.push({
        type: "missing_marks",
        responsibilityId: resp.id,
        classId: es.classId,
        subjectId: es.subjectId,
        message: `${label}: ${missingCount} eligible student(s) are missing marks or absent status.`,
      });
    }
  }

  return {
    ready: issues.length === 0,
    issues,
  };
}
