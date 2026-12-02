export function resolveGradingScheme(db, schemeId) {
  return (
    (db.gradingSchemes || []).find((g) => g.id === schemeId) ||
    (db.gradingSchemes || [])[0] || {
      id: "default",
      name: "Standard Scale",
      passPercentage: 33,
      bands: [
        { grade: "A", min: 80, max: 100, label: "Excellent" },
        { grade: "B", min: 60, max: 79, label: "Good" },
        { grade: "C", min: 33, max: 59, label: "Pass" },
        { grade: "D", min: 0, max: 32, label: "May benefit from additional support" },
      ],
    }
  );
}

export function calculateGrade(percentage, scheme) {
  if (percentage == null || !Number.isFinite(percentage)) {
    return { grade: "—", label: "" };
  }
  const rounded = Math.round(percentage);
  const band = (scheme?.bands || []).find(
    (b) => rounded >= b.min && rounded <= b.max,
  );
  if (band) return { grade: band.grade, label: band.label };
  const sorted = [...(scheme?.bands || [])].sort((a, b) => b.min - a.min);
  const fallback = sorted.find((b) => rounded >= b.min) || sorted.at(-1);
  return fallback
    ? { grade: fallback.grade, label: fallback.label }
    : { grade: "—", label: "" };
}

export function isScorePresent(raw) {
  return raw !== "" && raw !== null && raw !== undefined;
}

export function validateComponentScore(raw, maxMarks) {
  if (!isScorePresent(raw)) return { valid: true, missing: true, value: null };
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > maxMarks) {
    return { valid: false, missing: false, value: raw };
  }
  return { valid: true, missing: false, value: num };
}

export function evaluateStudentExamMark({
  exam,
  components,
  markRecord,
  scheme,
}) {
  const examStatus = markRecord?.examStatus || "Present";
  const scores = markRecord?.scores || {};
  const maxMarks = components.reduce((sum, c) => sum + c.maxMarks, 0);

  if (examStatus === "Absent") {
    return {
      examStatus,
      enteredCount: components.length,
      requiredCount: components.filter((c) => c.required !== false).length,
      complete: true,
      hasInvalid: false,
      total: null,
      maxMarks,
      percentage: null,
      grade: "AB",
      gradeLabel: "Absent",
    };
  }

  if (examStatus === "Exempt" && exam?.allowExempt) {
    return {
      examStatus,
      enteredCount: components.length,
      requiredCount: components.filter((c) => c.required !== false).length,
      complete: true,
      hasInvalid: false,
      total: null,
      maxMarks,
      percentage: null,
      grade: "EX",
      gradeLabel: "Exempt",
    };
  }

  let total = 0;
  let enteredCount = 0;
  let requiredMissing = 0;
  let hasInvalid = false;

  components.forEach((comp) => {
    const check = validateComponentScore(scores[comp.id], comp.maxMarks);
    if (!check.valid) hasInvalid = true;
    else if (!check.missing) {
      enteredCount += 1;
      total += check.value;
    } else if (comp.required !== false) {
      requiredMissing += 1;
    }
  });

  const complete = !hasInvalid && requiredMissing === 0 && enteredCount > 0;
  const percentage =
    complete && maxMarks > 0
      ? Math.round((total * 1000) / maxMarks) / 10
      : null;
  const { grade, label: gradeLabel } = calculateGrade(percentage, scheme);

  return {
    examStatus: "Present",
    enteredCount,
    requiredCount: components.filter((c) => c.required !== false).length,
    complete,
    hasInvalid,
    total: complete ? Math.round(total * 100) / 100 : null,
    maxMarks,
    percentage,
    grade,
    gradeLabel,
  };
}

export function computeExamSummary({
  exam,
  components,
  roster,
  studentMarks,
  scheme,
}) {
  const byStudent = new Map(
    studentMarks
      .filter((m) => m.examId === exam.id)
      .map((m) => [m.studentId, m]),
  );

  let enteredCount = 0;
  let absentCount = 0;
  let exemptCount = 0;
  const presentTotals = [];
  const presentPercentages = [];

  roster.forEach((student) => {
    const evalRes = evaluateStudentExamMark({
      exam,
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
    }
  });

  const totalStudents = roster.length;
  const pendingCount = totalStudents - enteredCount;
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
  const lowestMarks = presentTotals.length
    ? Math.min(...presentTotals)
    : null;
  const completionPercentage = totalStudents
    ? Math.round((enteredCount * 100) / totalStudents)
    : 0;

  return {
    totalStudents,
    enteredCount,
    pendingCount,
    absentCount,
    exemptCount,
    averageMarks,
    averagePercentage,
    highestMarks,
    lowestMarks,
    completionPercentage,
  };
}
