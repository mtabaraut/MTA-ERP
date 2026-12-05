import { change, logActivity } from "./store.js";
import {
  attendanceStats,
  classInfo,
  homeworkStatus,
} from "../utils/records.js";
import {
  effectiveComponentsForSubject,
  evaluateStudentExamMark,
  resolveGradingScheme,
} from "../utils/gradingUtils.js";

function studentHomeworkMetrics(db, student) {
  const published = db.homework.filter(
    (h) => h.classId === student.classId && h.state === "Published",
  );
  const completed = published.filter((h) =>
    db.homeworkSubmissions.some(
      (s) => s.homeworkId === h.id && s.studentId === student.id && s.submitted,
    ),
  );
  return {
    total: published.length,
    completed: completed.length,
    rate: published.length
      ? Math.round((completed.length * 100) / published.length)
      : null,
  };
}

function studentExamRecords(db, student, filters = {}) {
  const resps = (db.examinationResponsibilities || []).filter((r) => {
    const exam = (db.examinations || []).find((e) => e.id === r.examId);
    if (!exam || exam.status === "Draft" || exam.status === "Archived") return false;
    const examDate = exam.startDate || exam.examDate || "";
    return (
      r.classId === student.classId &&
      (!filters.sessionId || (r.sessionId || exam.sessionId) === filters.sessionId) &&
      (!filters.subjectId || r.subjectId === filters.subjectId) &&
      (!filters.examId || exam.id === filters.examId) &&
      (!filters.fromDate || examDate >= filters.fromDate) &&
      (!filters.toDate || examDate <= filters.toDate)
    );
  });

  if (resps.length > 0) {
    return resps
      .map((resp) => {
        const exam = (db.examinations || []).find((e) => e.id === resp.examId);
        const es = (db.examinationSubjects || []).find(
          (x) =>
            x.id === resp.examSubjectId ||
            (x.examId === resp.examId &&
              x.classId === resp.classId &&
              x.subjectId === resp.subjectId),
        );
        const components = effectiveComponentsForSubject(db, exam, es);
        const markRecord = (db.studentMarks || []).find(
          (m) =>
            m.studentId === student.id &&
            (m.responsibilityId === resp.id ||
              (m.examId === exam.id &&
                m.classId === resp.classId &&
                m.subjectId === resp.subjectId)),
        );
        const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
        const evalRes = evaluateStudentExamMark({
          exam,
          examSubject: es,
          components,
          markRecord,
          scheme,
        });
        return {
          exam,
          responsibility: resp,
          components,
          markRecord,
          scheme,
          evalRes,
        };
      })
      .sort((a, b) =>
        (a.exam.startDate || a.exam.examDate || "").localeCompare(
          b.exam.startDate || b.exam.examDate || "",
        ),
      );
  }

  const exams = (db.examinations || []).filter(
    (e) =>
      e.classId === student.classId &&
      (!filters.sessionId || e.sessionId === filters.sessionId) &&
      (!filters.subjectId || e.subjectId === filters.subjectId) &&
      (!filters.examId || e.id === filters.examId) &&
      (!filters.fromDate || e.examDate >= filters.fromDate) &&
      (!filters.toDate || e.examDate <= filters.toDate),
  );

  return exams
    .map((exam) => {
      const components = effectiveComponentsForSubject(db, exam, null);
      const markRecord = (db.studentMarks || []).find(
        (m) => m.examId === exam.id && m.studentId === student.id,
      );
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      const evalRes = evaluateStudentExamMark({
        exam,
        components,
        markRecord,
        scheme,
      });
      return {
        exam,
        components,
        markRecord,
        scheme,
        evalRes,
      };
    })
    .sort((a, b) => a.exam.examDate.localeCompare(b.exam.examDate));
}

export function supportiveStatusLabel(avgExamPct, attendancePct) {
  if (avgExamPct == null && attendancePct == null) return "Awaiting records";
  if (
    (avgExamPct != null && avgExamPct < 45) ||
    (attendancePct != null && attendancePct < 75)
  ) {
    return "May benefit from additional support";
  }
  if (avgExamPct != null && avgExamPct >= 75) return "Strong progress";
  return "Steady progress";
}

export const performanceService = {
  computeOverview(db, filters = {}) {
    const filteredClasses = db.classes.filter((c) => {
      const info = classInfo(db, c.id);
      return (
        (!filters.sessionId || c.sessionId === filters.sessionId) &&
        (!filters.classId || c.id === filters.classId) &&
        (!filters.section || info.section === filters.section) &&
        (!filters.subjectId || info.subject.id === filters.subjectId)
      );
    });
    const classIds = new Set(filteredClasses.map((c) => c.id));
    const students = db.students.filter((s) => classIds.has(s.classId));

    const directory = students.map((student) => {
      const cls = classInfo(db, student.classId);
      const attendancePct = attendanceStats(db, student.classId, student.id);
      const hw = studentHomeworkMetrics(db, student);
      const examList = studentExamRecords(db, student, filters);
      const scored = examList.filter(
        (r) => r.evalRes.examStatus === "Present" && r.evalRes.complete,
      );
      const avgExamPct = scored.length
        ? Math.round(
            (scored.reduce((n, r) => n + r.evalRes.percentage, 0) * 10) /
              scored.length,
          ) / 10
        : null;
      const supportFlag =
        (avgExamPct != null && avgExamPct < 45) ||
        (attendancePct != null && attendancePct < 75);

      return {
        student,
        classInfo: cls,
        attendancePct,
        homework: hw,
        exams: examList,
        avgExamPct,
        progressLabel: supportiveStatusLabel(avgExamPct, attendancePct),
        needsSupport: supportFlag,
      };
    });

    const examScores = directory
      .map((d) => d.avgExamPct)
      .filter((v) => v != null);
    const attScores = directory
      .map((d) => d.attendancePct)
      .filter((v) => v != null);
    const hwRates = directory
      .map((d) => d.homework.rate)
      .filter((v) => v != null);

    const avgExamPercentage = examScores.length
      ? Math.round(
          (examScores.reduce((a, b) => a + b, 0) * 10) / examScores.length,
        ) / 10
      : null;
    const avgAttendance = attScores.length
      ? Math.round(attScores.reduce((a, b) => a + b, 0) / attScores.length)
      : null;
    const homeworkCompletionRate = hwRates.length
      ? Math.round(hwRates.reduce((a, b) => a + b, 0) / hwRates.length)
      : null;
    const supportCount = directory.filter((d) => d.needsSupport).length;

    const relevantResps = (db.examinationResponsibilities || []).filter(
      (r) => {
        const exam = (db.examinations || []).find((e) => e.id === r.examId);
        return (
          exam &&
          exam.status !== "Draft" &&
          exam.status !== "Archived" &&
          classIds.has(r.classId) &&
          (!filters.subjectId || r.subjectId === filters.subjectId) &&
          (!filters.examId || r.examId === filters.examId)
        );
      },
    );
    const totalExpectedEntries = relevantResps.reduce(
      (n, r) => n + students.filter((s) => s.classId === r.classId).length,
      0,
    );
    const enteredEntries = relevantResps.reduce((n, r) => {
      const exam = (db.examinations || []).find((e) => e.id === r.examId);
      const es = (db.examinationSubjects || []).find(
        (x) => x.id === r.examSubjectId,
      );
      const comps = effectiveComponentsForSubject(db, exam, es);
      const scheme = resolveGradingScheme(db, exam?.gradingSchemeId);
      const marks = (db.studentMarks || []).filter(
        (m) =>
          m.responsibilityId === r.id ||
          (m.examId === r.examId &&
            m.classId === r.classId &&
            m.subjectId === r.subjectId),
      );
      return (
        n +
        marks.filter(
          (m) =>
            evaluateStudentExamMark({
              exam,
              examSubject: es,
              components: comps,
              markRecord: m,
              scheme,
            }).complete,
        ).length
      );
    }, 0);
    const assessmentCompletionRate = totalExpectedEntries
      ? Math.round((enteredEntries * 100) / totalExpectedEntries)
      : 0;

    // Chart datasets derived from real records
    const examTrend = [...relevantResps]
      .sort((a, b) => {
        const ea = (db.examinations || []).find((e) => e.id === a.examId);
        const eb = (db.examinations || []).find((e) => e.id === b.examId);
        return (ea?.startDate || ea?.examDate || "").localeCompare(
          eb?.startDate || eb?.examDate || "",
        );
      })
      .map((resp) => {
        const exam = (db.examinations || []).find((e) => e.id === resp.examId);
        const es = (db.examinationSubjects || []).find(
          (x) => x.id === resp.examSubjectId,
        );
        const comps = effectiveComponentsForSubject(db, exam, es);
        const scheme = resolveGradingScheme(db, exam?.gradingSchemeId);
        const evals = (db.studentMarks || [])
          .filter(
            (m) =>
              m.responsibilityId === resp.id ||
              (m.examId === resp.examId &&
                m.classId === resp.classId &&
                m.subjectId === resp.subjectId),
          )
          .map((m) =>
            evaluateStudentExamMark({
              exam,
              examSubject: es,
              components: comps,
              markRecord: m,
              scheme,
            }),
          )
          .filter((r) => r.examStatus === "Present" && r.complete);
        return {
          name: (exam?.name || "").split(" — ")[0],
          average: evals.length
            ? Math.round(
                (evals.reduce((a, r) => a + r.percentage, 0) * 10) /
                  evals.length,
              ) / 10
            : null,
        };
      })
      .filter((x) => x.average != null);

    const classAverages = filteredClasses.map((c) => {
      const info = classInfo(db, c.id);
      const items = directory
        .filter((d) => d.student.classId === c.id && d.avgExamPct != null)
        .map((d) => d.avgExamPct);
      return {
        name: info.label,
        average: items.length
          ? Math.round(
              (items.reduce((a, b) => a + b, 0) * 10) / items.length,
            ) / 10
          : 0,
        attendance: attendanceStats(db, c.id) ?? 0,
      };
    });

    const subjectPerformance = db.subjects
      .map((sub) => {
        const items = directory
          .filter((d) => d.classInfo.subject.id === sub.id && d.avgExamPct != null)
          .map((d) => d.avgExamPct);
        return {
          name: sub.name,
          average: items.length
            ? Math.round(
                (items.reduce((a, b) => a + b, 0) * 10) / items.length,
              ) / 10
            : 0,
        };
      })
      .filter((s) => s.average > 0);

    const distributionBuckets = [
      ["0–39%", 0, 39],
      ["40–59%", 40, 59],
      ["60–74%", 60, 74],
      ["75–89%", 75, 89],
      ["90–100%", 90, 100],
    ];
    const marksDistribution = distributionBuckets.map(([band, min, max]) => ({
      band,
      students: examScores.filter((p) => p >= min && p <= max).length,
    }));

    const componentMap = new Map();
    relevantResps.forEach((resp) => {
      const exam = (db.examinations || []).find((e) => e.id === resp.examId);
      const es = (db.examinationSubjects || []).find(
        (x) => x.id === resp.examSubjectId,
      );
      const comps = effectiveComponentsForSubject(db, exam, es);
      const marks = (db.studentMarks || []).filter(
        (m) =>
          (m.responsibilityId === resp.id ||
            (m.examId === resp.examId &&
              m.classId === resp.classId &&
              m.subjectId === resp.subjectId)) &&
          m.examStatus === "Present",
      );
      comps.forEach((comp) => {
        const vals = marks
          .map((m) => m.scores?.[comp.id])
          .filter((v) => v !== undefined && v !== null && v !== "");
        if (!vals.length) return;
        const avgPct =
          (vals.reduce((a, b) => a + Number(b), 0) / vals.length / comp.maxMarks) *
          100;
        const entry = componentMap.get(comp.name) || [];
        entry.push(avgPct);
        componentMap.set(comp.name, entry);
      });
    });
    const componentComparison = Array.from(componentMap.entries()).map(
      ([name, arr]) => ({
        name,
        average: Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10,
      }),
    );

    const homeworkTrend = db.homework
      .filter(
        (h) =>
          classIds.has(h.classId) &&
          h.state === "Published" &&
          homeworkStatus(db, h) !== "Published",
      )
      .sort((a, b) => a.assigned.localeCompare(b.assigned))
      .slice(-6)
      .map((h) => {
        const clsStudents = students.filter((s) => s.classId === h.classId);
        const done = db.homeworkSubmissions.filter(
          (s) => s.homeworkId === h.id && s.submitted,
        ).length;
        return {
          name: h.title.slice(0, 16) + (h.title.length > 16 ? "…" : ""),
          completion: clsStudents.length
            ? Math.round((done * 100) / clsStudents.length)
            : 0,
        };
      });

    return {
      summary: {
        totalStudents: students.length,
        avgExamPercentage,
        avgAttendance,
        homeworkCompletionRate,
        supportCount,
        assessmentCompletionRate,
      },
      charts: {
        examTrend,
        classAverages,
        subjectPerformance,
        marksDistribution,
        componentComparison,
        homeworkTrend,
      },
      directory,
    };
  },

  getStudentDetail(db, studentId) {
    const student = db.students.find((s) => s.id === studentId);
    if (!student) return null;
    const cls = classInfo(db, student.classId);
    const attendancePct = attendanceStats(db, student.classId, student.id);
    const attendanceHistory = db.attendance
      .filter((r) => r.classId === student.classId && r.status === "Submitted")
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 15)
      .map((r) => ({
        date: r.date,
        status: r.marks[student.id] || "Unmarked",
      }));

    const homeworkHistory = db.homework
      .filter((h) => h.classId === student.classId && h.state === "Published")
      .sort((a, b) => b.due.localeCompare(a.due))
      .map((h) => {
        const sub = db.homeworkSubmissions.find(
          (s) => s.homeworkId === h.id && s.studentId === student.id,
        );
        return {
          homework: h,
          submitted: Boolean(sub?.submitted),
          remarks: sub?.remarks || "",
        };
      });

    const examHistory = studentExamRecords(db, student);
    const completedExams = examHistory.filter(
      (r) => r.evalRes.examStatus === "Present" && r.evalRes.complete,
    );
    const latestExam = completedExams.at(-1) || null;
    const previousExam =
      completedExams.length >= 2 ? completedExams.at(-2) : null;
    const avgExamPct = completedExams.length
      ? Math.round(
          (completedExams.reduce((a, r) => a + r.evalRes.percentage, 0) * 10) /
            completedExams.length,
        ) / 10
      : null;

    const remark = (db.teacherRemarks || []).find(
      (r) => r.studentId === student.id,
    );

    return {
      student,
      classInfo: cls,
      attendancePct,
      attendanceHistory,
      homeworkHistory,
      homeworkSummary: studentHomeworkMetrics(db, student),
      examHistory,
      latestExam,
      previousExam,
      avgExamPct,
      progressLabel: supportiveStatusLabel(avgExamPct, attendancePct),
      remark,
    };
  },

  saveRemark(studentId, { note, supportPlan }) {
    return change((db) => {
      const student = db.students.find((s) => s.id === studentId);
      if (!student) throw Error("Student record not found.");
      if (!note?.trim() && !supportPlan?.trim()) {
        throw Error("Enter a remark or support note before saving.");
      }
      const now = new Date().toISOString();
      const record = {
        id: "tr-" + studentId,
        studentId,
        teacherId: db.teachers[0].id,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        note: (note || "").trim(),
        supportPlan: (supportPlan || "").trim(),
        updatedAt: now,
      };
      db.teacherRemarks = [
        record,
        ...(db.teacherRemarks || []).filter((r) => r.studentId !== studentId),
      ];
      logActivity(db, `Academic support note updated for ${student.name}`);
    });
  },
};
