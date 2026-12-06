import { dayOffset } from "../../../src/shared/utils/dates.js";

function deterministicScore(seedNum, maxMarks, studentIdx) {
  // Create varied distribution including high achievers, middle band, and a couple low/support cases
  if (studentIdx === 4 && seedNum % 2 === 0) return Math.round(maxMarks * 0.28);
  if (studentIdx === 11) return Math.round(maxMarks * 0.34);
  if (studentIdx === 17 && seedNum % 3 === 0) return 0; // actual 0 distinct from missing!
  const ratio = 0.45 + ((seedNum * 13 + studentIdx * 7) % 52) / 100;
  return Math.min(maxMarks, Math.round(maxMarks * ratio));
}

export function createMockMarks({
  sessionId,
  teacherId,
  examinations,
  assessmentComponents,
  students,
  date,
}) {
  const studentMarks = [];
  const marksSubmissions = [];
  const marksCorrectionRequests = [];
  const teacherRemarks = [];

  const workflowByExam = {
    "exam-ut1-c0": {
      status: "Approved",
      submittedAt: dayOffset(-24, date) + "T14:20:00.000Z",
      reviewedBy: "Dr. Arvind Kulkarni (Academic Coordinator)",
      feedback: "Verified against answer scripts and approved.",
      fillAll: true,
    },
    "exam-pa1-c1": {
      status: "Under Review",
      submittedAt: dayOffset(-17, date) + "T16:10:00.000Z",
      reviewedBy: "Dr. Arvind Kulkarni (Academic Coordinator)",
      feedback: "Currently under coordinator review.",
      fillAll: true,
    },
    "exam-hy-c0": {
      status: "Draft",
      submittedAt: null,
      reviewedBy: "",
      feedback: "",
      fillAll: false, // Partial draft so teacher can complete & submit!
    },
    "exam-hy-c2": {
      status: "Correction Requested",
      submittedAt: dayOffset(-2, date) + "T15:00:00.000Z",
      reviewedBy: "Dr. Arvind Kulkarni (Academic Coordinator)",
      feedback:
        "Please verify practical marks for Roll 02 and Roll 05 against the lab register and resubmit.",
      fillAll: true,
    },
    "exam-prac-c4": {
      status: "Draft",
      submittedAt: null,
      reviewedBy: "",
      feedback: "",
      fillAll: false,
    },
    "exam-ia-c3": {
      status: "Submitted",
      submittedAt: dayOffset(-1, date) + "T11:45:00.000Z",
      reviewedBy: "",
      feedback: "",
      fillAll: true,
    },
    "exam-pb-c5": {
      status: "Draft",
      submittedAt: null,
      reviewedBy: "",
      feedback: "",
      fillAll: "empty",
    },
    "exam-ann-c1": {
      status: "Draft",
      submittedAt: null,
      reviewedBy: "",
      feedback: "",
      fillAll: "empty",
    },
  };

  examinations.forEach((exam, examIdx) => {
    const wf = workflowByExam[exam.id] || {
      status: "Draft",
      submittedAt: null,
      reviewedBy: "",
      feedback: "",
      fillAll: "empty",
    };
    const comps = assessmentComponents.filter((c) => c.examId === exam.id);
    const roster = students.filter((s) => s.classId === exam.classId);

    marksSubmissions.push({
      id: "sub-" + exam.id,
      examId: exam.id,
      academicSessionId: sessionId,
      sessionId,
      classId: exam.classId,
      subjectId: exam.subjectId,
      teacherId,
      status: wf.status,
      submittedAt: wf.submittedAt,
      reviewedBy: wf.reviewedBy,
      feedback: wf.feedback,
      updatedAt: wf.submittedAt || exam.updatedAt,
    });

    if (wf.fillAll === "empty") return;

    const countToFill =
      wf.fillAll === true ? roster.length : Math.max(8, roster.length - 6);

    roster.slice(0, countToFill).forEach((stu, stuIdx) => {
      const isAbsent =
        (examIdx === 0 && stuIdx === 6) ||
        (examIdx === 2 && stuIdx === 9);
      const isExempt = exam.allowExempt && examIdx === 2 && stuIdx === 14;
      const examStatus = isAbsent
        ? "Absent"
        : isExempt
          ? "Exempt"
          : "Present";

      const scores = {};
      if (examStatus === "Present") {
        comps.forEach((comp, cIdx) => {
          scores[comp.id] = deterministicScore(
            examIdx * 17 + cIdx * 5 + 3,
            comp.maxMarks,
            stuIdx,
          );
        });
      }

      studentMarks.push({
        id: `${exam.id}_${stu.id}`,
        examId: exam.id,
        studentId: stu.id,
        classId: exam.classId,
        subjectId: exam.subjectId,
        academicSessionId: sessionId,
        sessionId,
        teacherId,
        examStatus,
        scores,
        remarks:
          examStatus === "Absent"
            ? "Medical leave"
            : stuIdx === 4
              ? "Review solved examples before next unit"
              : "",
        updatedAt: wf.submittedAt || dayOffset(-1, date) + "T12:00:00.000Z",
      });
    });
  });

  marksCorrectionRequests.push({
    id: "mcr-1",
    examId: "exam-hy-c2",
    studentId: "s-2-1",
    classId: "class-2",
    subjectId: "physics",
    academicSessionId: sessionId,
    sessionId,
    teacherId,
    existingMarks: { "exam-hy-c2_c-theory": 54, "exam-hy-c2_c-practical": 21 },
    proposedCorrection: "Theory 54, Practical 25 (lab viva sheet tally).",
    reason: "Coordinator flagged practical score mismatch with lab register.",
    status: "Pending",
    createdAt: dayOffset(-1, date) + "T16:00:00.000Z",
  });

  teacherRemarks.push(
    {
      id: "tr-s-0-4",
      studentId: "s-0-4",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      note: "Benefits from step-by-step scaffolding on algebraic word problems.",
      supportPlan: "Pair with peer buddy during Wednesday practice period.",
      updatedAt: dayOffset(-3, date) + "T13:20:00.000Z",
    },
    {
      id: "tr-s-0-0",
      studentId: "s-0-0",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      note: "Consistent problem solver; ready for Olympiad enrichment sheets.",
      supportPlan: "Provide optional extension questions.",
      updatedAt: dayOffset(-4, date) + "T14:10:00.000Z",
    },
  );

  return {
    studentMarks,
    marksSubmissions,
    marksCorrectionRequests,
    teacherRemarks,
  };
}
