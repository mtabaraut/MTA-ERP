import { audit, readDatabase, transaction, uid } from "../database/database.js";
import { requireStudent } from "./authService.js";
import { computeStudentFeeAccount } from "./clerkFeeService.js";
import { dayOffset, schoolWorkingDay, today } from "../utils/dates.js";
import { normalizeGoogleDriveLink } from "../utils/validation.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

const DEFAULT_STUDENT_PREFS = Object.freeze({
  assignmentReminders: true,
  examNotifications: true,
  feeDueReminders: true,
  noticeAlerts: true,
});

function isNoticeVisibleToStudent(notice, refDate, studentClassId) {
  if (!notice || notice.status === "Archived" || notice.status === "Draft") {
    return false;
  }
  if (notice.expiryDate && notice.expiryDate < refDate) return false;

  const aud = String(notice.audience || "").toLowerCase();
  if (
    aud.includes("teacher") &&
    !aud.includes("student") &&
    !aud.includes("all")
  ) {
    return false;
  }
  if (aud.includes("staff only")) return false;
  const cat = String(notice.category || "").toLowerCase();
  if (cat === "staff notice" || cat === "attendance") return false;
  if (
    notice.targetClassId &&
    studentClassId &&
    notice.targetClassId !== studentClassId
  ) {
    return false;
  }
  return true;
}

function buildStudentAttendanceSummary(db, studentId, classIds, sessionId, refDate) {
  const classSet = new Set(classIds);
  const holidays = new Set(
    (db.academicEvents || [])
      .filter((e) => e.category === "Holidays" && e.status !== "Archived")
      .map((e) => e.date),
  );

  const registersByDate = new Map();
  for (const reg of db.attendance || []) {
    if (sessionId && reg.sessionId && reg.sessionId !== sessionId) continue;
    if (!classSet.has(reg.classId) && !Object.hasOwn(reg.marks || {}, studentId)) {
      continue;
    }
    if (Object.hasOwn(reg.marks || {}, studentId)) {
      registersByDate.set(reg.date, reg.marks[studentId]);
    }
  }

  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let leaveDays = 0;
  const dailyRecords = [];

  for (const [date, status] of [...registersByDate.entries()].sort((a, b) =>
    String(b[0]).localeCompare(String(a[0])),
  )) {
    if (date > refDate) continue;
    if (status === "Present") presentDays += 1;
    else if (status === "Absent") absentDays += 1;
    else if (status === "Late") lateDays += 1;
    else if (status === "Leave" || status === "Approved Leave") leaveDays += 1;
    dailyRecords.push({
      date,
      status,
      isHoliday: holidays.has(date),
      isWorkingDay: schoolWorkingDay(db, date, sessionId),
    });
  }

  const workingDays = presentDays + absentDays + lateDays + leaveDays;
  const attended = presentDays + lateDays;
  const overallPct = workingDays > 0 ? Math.round((attended * 100) / workingDays) : 100;

  const currentMonth = refDate.slice(0, 7);
  const monthRecords = dailyRecords.filter((r) => r.date.startsWith(currentMonth));
  const monthAttended = monthRecords.filter((r) =>
    ["Present", "Late"].includes(r.status),
  ).length;
  const monthPct =
    monthRecords.length > 0
      ? Math.round((monthAttended * 100) / monthRecords.length)
      : 100;

  // Monthly breakdown sorted chronologically
  const monthMap = new Map();
  for (const rec of dailyRecords) {
    const ym = rec.date.slice(0, 7);
    const entry = monthMap.get(ym) || { month: ym, present: 0, absent: 0, late: 0, total: 0 };
    entry.total += 1;
    if (rec.status === "Present") entry.present += 1;
    else if (rec.status === "Absent") entry.absent += 1;
    else if (rec.status === "Late") entry.late += 1;
    monthMap.set(ym, entry);
  }
  const monthlyTrends = [...monthMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      percentage: m.total ? Math.round(((m.present + m.late) * 100) / m.total) : 100,
    }));

  return {
    workingDays,
    presentDays,
    absentDays,
    lateDays,
    leaveDays,
    overallPct,
    monthPct,
    dailyRecords,
    monthlyTrends,
    holidays: [...holidays],
  };
}

function deriveEffectiveAssignmentStatus(hw, sub, ev, refDate) {
  if (ev?.status === "Evaluated") return "Evaluated";
  if (sub) {
    if (sub.status === "Returned for Correction") return "Returned for Correction";
    if (sub.status === "Evaluated") return "Evaluated";
    if (sub.status === "Resubmitted") return "Resubmitted";
    if (sub.status === "Submitted Late") return "Submitted Late";
    if (sub.status === "Submitted" || sub.status === "Under Review") return sub.status;
    if (sub.status === "Draft") {
      return hw.due && hw.due < refDate ? "Overdue" : "Draft";
    }
  }
  if (hw.due && hw.due < refDate) return "Overdue";
  return "Not Started";
}

function buildStudentNotifications(db, ctx) {
  const { studentId, assignments, exams, results, feeAccount, certificates, notices } =
    ctx;
  const stored = (db.notifications || []).filter(
    (n) => !n.archived && n.studentId === studentId,
  );
  const readSet = new Set(
    (db.notifications || [])
      .filter((n) => n.studentId === studentId && n.read)
      .map((n) => n.id),
  );
  const items = new Map();

  for (const n of stored) {
    items.set(n.id, n);
  }

  const refDate = today();
  const soonDate = dayOffset(3, refDate);

  for (const a of assignments) {
    if (["Not Started", "Draft"].includes(a.effectiveStatus) && a.due <= soonDate && a.due >= refDate) {
      const id = `sn-due-${a.id}-${studentId}`;
      if (!items.has(id)) {
        items.set(id, {
          id,
          studentId,
          category: "Assignments",
          title: `Assignment due soon: ${a.title}`,
          body: `Due on ${a.due}`,
          link: `/student/assignments/${a.id}`,
          date: refDate,
          read: readSet.has(id),
        });
      }
    }
    if (a.evaluation?.status === "Evaluated") {
      const id = `sn-eval-${a.id}-${studentId}`;
      if (!items.has(id)) {
        items.set(id, {
          id,
          studentId,
          category: "Assignments",
          title: `Assignment evaluated: ${a.title}`,
          body: a.evaluation.feedback || "Marks & feedback released",
          link: `/student/assignments/${a.id}`,
          date: String(a.evaluation.evaluatedAt || refDate).slice(0, 10),
          read: readSet.has(id),
        });
      }
    }
    if (a.effectiveStatus === "Returned for Correction") {
      const id = `sn-ret-${a.id}-${studentId}`;
      if (!items.has(id)) {
        items.set(id, {
          id,
          studentId,
          category: "Assignments",
          title: `Returned for correction: ${a.title}`,
          body: a.evaluation?.feedback || "Please revise and resubmit.",
          link: `/student/assignments/${a.id}`,
          date: refDate,
          read: readSet.has(id),
        });
      }
    }
  }

  for (const r of results) {
    const id = `sn-res-${r.examId}-${studentId}`;
    if (!items.has(id)) {
      items.set(id, {
        id,
        studentId,
        category: "Results",
        title: `Result published: ${r.examName}`,
        body: `${r.percentage ?? "—"}% · ${r.resultStatus}`,
        link: `/student/results`,
        date: String(r.publishedAt || refDate).slice(0, 10),
        read: readSet.has(id),
      });
    }
  }

  for (const ex of exams.slice(0, 3)) {
    const id = `sn-ex-${ex.id}-${studentId}`;
    if (!items.has(id)) {
      items.set(id, {
        id,
        studentId,
        category: "Examinations",
        title: `Examination scheduled: ${ex.name}`,
        body: `Starts ${ex.startDate}`,
        link: `/student/examinations`,
        date: String(ex.examPublishedAt || ex.startDate || refDate).slice(0, 10),
        read: readSet.has(id),
      });
    }
  }

  if (feeAccount && feeAccount.overduePaise > 0) {
    const id = `sn-fee-due-${studentId}`;
    if (!items.has(id)) {
      items.set(id, {
        id,
        studentId,
        category: "Fees",
        title: "Fee instalment overdue",
        body: `Outstanding balance needs attention.`,
        link: `/student/fees`,
        date: refDate,
        read: readSet.has(id),
      });
    }
  }

  for (const cert of certificates.slice(0, 2)) {
    const id = `sn-cert-${cert.id}`;
    if (!items.has(id)) {
      items.set(id, {
        id,
        studentId,
        category: "Documents",
        title: `Document released: ${cert.type}`,
        body: cert.certificateNumber || "Ready for download",
        link: `/student/documents`,
        date: cert.issuedDate || refDate,
        read: readSet.has(id),
      });
    }
  }

  for (const n of notices.slice(0, 3)) {
    const id = `sn-ntc-${n.id}-${studentId}`;
    if (!items.has(id)) {
      items.set(id, {
        id,
        studentId,
        category: "Notices",
        title: n.title,
        body: n.body || "",
        link: `/student/notices`,
        date: n.date || refDate,
        read: readSet.has(id),
      });
    }
  }

  return [...items.values()].sort((a, b) =>
    String(b.date || "").localeCompare(String(a.date || "")),
  );
}

/**
 * Returns the strictly scoped workspace projection for the signed-in student
 * (or Admin in Student Preview Mode). Never leaks other students, draft marks,
 * staff payroll, staff-only notices, or admin remarks.
 */
export function readStudentWorkspace(selectedSessionId = "") {
  const db = readDatabase();
  const actor = requireStudent(db, { allowPreview: true });
  const studentId = actor.studentId;
  const rawStudent = (db.students || []).find((s) => s.id === studentId);
  check(rawStudent, "Student profile not found.");

  // Strip internal administrative notes before returning to Student Portal
  const student = {
    id: rawStudent.id,
    studentId: rawStudent.studentId || "",
    accountStatus: rawStudent.accountStatus || "Active",
    recoveryEmail: rawStudent.recoveryEmail || "",
    recoveryEmailVerified: Boolean(rawStudent.recoveryEmailVerified),
    name: rawStudent.name,
    admission: rawStudent.admission,
    admissionDate: rawStudent.admissionDate || "",
    roll: rawStudent.roll,
    classId: rawStudent.classId,
    sessionId: rawStudent.sessionId || db.sessionId,
    dob: rawStudent.dob || "",
    gender: rawStudent.gender || "",
    bloodGroup: rawStudent.bloodGroup || "",
    fatherName: rawStudent.fatherName || "",
    motherName: rawStudent.motherName || "",
    guardianName: rawStudent.guardianName || "",
    relationship: rawStudent.relationship || "",
    phone: rawStudent.phone || "",
    email: rawStudent.email || "",
    address: rawStudent.address || "",
    transport: rawStudent.transport || "",
    house: rawStudent.house || "",
    photo: rawStudent.photo || "",
    photoId: rawStudent.photoId || "",
    photoUpdatedAt: rawStudent.photoUpdatedAt || "",
    status: rawStudent.status,
    electiveIds: Array.isArray(rawStudent.electiveIds) ? rawStudent.electiveIds : [],
  };

  const enrollments = (db.studentEnrollments || []).filter(
    (e) => e.studentId === studentId,
  );
  const sessionIds = [
    ...new Set([
      student.sessionId,
      ...enrollments.map((e) => e.sessionId),
      db.sessionId,
    ].filter(Boolean)),
  ];
  const academicSessions = (db.academicSessions || []).filter((s) =>
    sessionIds.includes(s.id),
  );
  const activeSessionId =
    selectedSessionId && sessionIds.includes(selectedSessionId)
      ? selectedSessionId
      : student.sessionId || db.sessionId;

  const activeEnrollment =
    enrollments.find((e) => e.sessionId === activeSessionId && e.status === "Active") ||
    enrollments.find((e) => e.sessionId === activeSessionId) || {
      id: `enrol-${studentId}`,
      studentId,
      classId: student.classId,
      sessionId: activeSessionId,
      roll: student.roll,
      status: student.status,
    };

  const activeClassId = activeEnrollment.classId || student.classId;
  const studentClass = (db.classes || []).find((c) => c.id === activeClassId) || null;
  const studentSection = studentClass
    ? (db.sections || []).find((s) => s.id === studentClass.sectionId) || null
    : null;
  const activeSession =
    academicSessions.find((s) => s.id === activeSessionId) || null;

  const classIdsInSession = enrollments
    .filter((e) => e.sessionId === activeSessionId)
    .map((e) => e.classId);
  if (activeClassId && !classIdsInSession.includes(activeClassId)) {
    classIdsInSession.push(activeClassId);
  }

  const refDate = today();

  // Guardians strictly for this student
  const guardians = (db.guardianRelationships || [])
    .filter((g) => g.studentId === studentId)
    .map((g) => ({
      id: g.id,
      guardianName: g.guardianName,
      relationship: g.relationship,
      phone: g.phone || "",
      email: g.email || "",
      isPrimary: Boolean(g.isPrimary),
    }));

  // Assigned teachers ONLY for student's class & session — sanitize private fields!
  const teacherAssignments = (db.teacherAssignments || []).filter(
    (ta) =>
      ta.classId === activeClassId &&
      ta.status !== "Archived" &&
      (!ta.sessionId || ta.sessionId === activeSessionId),
  );
  const teacherIds = new Set(teacherAssignments.map((ta) => ta.teacherId));
  const teachers = (db.teachers || [])
    .filter((t) => teacherIds.has(t.id) && t.status !== "Archived")
    .map((t) => ({
      id: t.id,
      name: t.name,
      designation: t.designation || "Subject Teacher",
      department: t.department || "Academics",
      photo: t.photo || "",
      channelLabel: "School Office / Parent Desk",
    }));

  // Published timetable for student's class & session
  const timetable = (db.timetables || [])
    .filter(
      (p) =>
        p.status !== "Archived" &&
        p.status !== "Draft" &&
        (!p.sessionId || p.sessionId === activeSessionId) &&
        (p.classId === activeClassId || (!p.classId && ["Break", "Holiday"].includes(p.kind))),
    )
    .map((p) => {
      const subj = (db.subjects || []).find((s) => s.id === p.subjectId);
      const t = teachers.find((x) => x.id === p.teacherId) ||
        (db.teachers || []).find((x) => x.id === p.teacherId);
      const subT = p.substituteTeacherId
        ? (db.teachers || []).find((x) => x.id === p.substituteTeacherId)
        : null;
      return {
        ...p,
        subjectName: subj?.name || p.label || p.kind || "Period",
        teacherName: t?.name || "—",
        substituteName: subT?.name || "",
      };
    })
    .sort((a, b) => Number(a.day) - Number(b.day) || String(a.start).localeCompare(String(b.start)));

  // Attendance summary strictly from student's own dates
  const attendance = buildStudentAttendanceSummary(
    db,
    studentId,
    classIdsInSession,
    activeSessionId,
    refDate,
  );

  // Published homework / assignments for student's class & session
  const bookmarkIds = new Set(
    (db.resourceBookmarks || [])
      .filter((b) => b.studentId === studentId)
      .map((b) => b.resourceId),
  );

  const assignments = (db.homework || [])
    .filter(
      (h) =>
        h.state === "Published" &&
        classIdsInSession.includes(h.classId) &&
        (!h.sessionId || h.sessionId === activeSessionId),
    )
    .map((hw) => {
      const sub = (db.assignmentSubmissions || []).find(
        (s) => s.assignmentId === hw.id && s.studentId === studentId,
      );
      const ev = (db.assignmentEvaluations || []).find(
        (e) =>
          (sub && e.submissionId === sub.id) ||
          (e.assignmentId === hw.id && e.studentId === studentId),
      );
      const versions = (db.assignmentSubmissionVersions || []).filter(
        (v) => v.assignmentId === hw.id && v.studentId === studentId,
      );
      const subj = (db.subjects || []).find((s) => s.id === hw.subjectId);
      const teacher = (db.teachers || []).find((t) => t.id === hw.teacherId);
      const effectiveStatus = deriveEffectiveAssignmentStatus(hw, sub, ev, refDate);
      return {
        ...hw,
        subjectName: subj?.name || "Subject",
        subjectTone: subj?.tone || "blue",
        teacherName: teacher?.name || "Subject Teacher",
        submission: sub || null,
        evaluation: ev || null,
        versions,
        effectiveStatus,
      };
    })
    .sort((a, b) => String(b.assigned || "").localeCompare(String(a.assigned || "")));

  // Learning resources for student's class & session
  const learningResources = (db.learningResources || [])
    .filter(
      (r) =>
        r.status === "Published" &&
        classIdsInSession.includes(r.classId) &&
        (!r.sessionId || r.sessionId === activeSessionId),
    )
    .map((r) => ({
      ...r,
      subjectName: (db.subjects || []).find((s) => s.id === r.subjectId)?.name || "Subject",
      teacherName: (db.teachers || []).find((t) => t.id === r.teacherId)?.name || "Teacher",
      bookmarked: bookmarkIds.has(r.id),
    }));

  // Subject-wise Syllabus (only published student-safe fields, NO confidential teacher remarks)
  const syllabi = (db.syllabi || [])
    .filter(
      (s) =>
        s.classId === activeClassId &&
        s.status !== "Archived" &&
        (!s.sessionId || s.sessionId === activeSessionId),
    )
    .map((syl) => {
      const chapters = (db.syllabusChapters || [])
        .filter((c) => c.syllabusId === syl.id)
        .sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0))
        .map((ch) => {
          const topics = (db.syllabusTopics || [])
            .filter((t) => t.chapterId === ch.id)
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map((t) => ({
              id: t.id,
              title: t.title,
              status: t.status || "Not Started",
              order: t.order || 0,
            }));
          const completedTopics = topics.filter((t) => t.status === "Completed").length;
          return {
            id: ch.id,
            title: ch.title,
            chapterNumber: ch.chapterNumber,
            topics,
            completedTopics,
            totalTopics: topics.length,
          };
        });
      const totalTopics = chapters.reduce((acc, c) => acc + c.totalTopics, 0);
      const completedTopics = chapters.reduce((acc, c) => acc + c.completedTopics, 0);
      const pct = totalTopics ? Math.round((completedTopics * 100) / totalTopics) : 0;
      return {
        id: syl.id,
        title: syl.title,
        subjectId: syl.subjectId,
        subjectName: (db.subjects || []).find((s) => s.id === syl.subjectId)?.name || "Subject",
        teacherName: (db.teachers || []).find((t) => t.id === syl.teacherId)?.name || "Teacher",
        chapters,
        totalChapters: chapters.length,
        completedChapters: chapters.filter(
          (c) => c.totalTopics > 0 && c.completedTopics === c.totalTopics,
        ).length,
        totalTopics,
        completedTopics,
        completionPct: pct,
      };
    });

  // Published Examinations & Schedules ONLY (exclude Draft!)
  const classExamIds = new Set(
    (db.examinationClasses || [])
      .filter((ec) => classIdsInSession.includes(ec.classId))
      .map((ec) => ec.examId),
  );
  const examinations = (db.examinations || [])
    .filter(
      (ex) =>
        classExamIds.has(ex.id) &&
        !["Draft", "Archived"].includes(ex.status) &&
        (!ex.academicSessionId && !ex.sessionId
          ? true
          : (ex.academicSessionId || ex.sessionId) === activeSessionId),
    )
    .map((ex) => {
      const papers = (db.examinationSubjects || [])
        .filter((es) => es.examId === ex.id && classIdsInSession.includes(es.classId))
        .map((es) => {
          const sched = (db.examSchedules || []).find(
            (sc) =>
              sc.status !== "Archived" &&
              sc.examId === ex.id &&
              sc.classId === es.classId &&
              sc.subjectId === es.subjectId,
          );
          const subj = (db.subjects || []).find((s) => s.id === es.subjectId);
          return {
            id: es.id,
            subjectId: es.subjectId,
            subjectName: subj?.name || es.subjectId,
            examDate: sched?.examDate || es.examDate || ex.startDate,
            startTime: sched?.startTime || "09:30",
            endTime: sched?.endTime || "12:00",
            room: sched?.room || studentClass?.room || "Exam Hall",
            instructions: sched?.instructions || "Carry your School ID Card.",
            maxMarks: es.maxMarks,
            passingMarks: es.passingMarks,
          };
        })
        .sort((a, b) => String(a.examDate).localeCompare(String(b.examDate)));
      return {
        ...ex,
        papers,
      };
    });

  // Published Examination Results strictly for THIS student ONLY (no draft/unapproved marks, no classmate comparison!)
  const publishedExamIds = new Set(
    (db.examinations || [])
      .filter((ex) => ex.resultStatus === "Published" && ex.status !== "Archived")
      .map((ex) => ex.id),
  );
  const results = (db.examinationResults || [])
    .filter(
      (res) =>
        res.studentId === studentId &&
        res.published &&
        publishedExamIds.has(res.examId) &&
        (!res.academicSessionId && !res.sessionId
          ? true
          : (res.academicSessionId || res.sessionId) === activeSessionId),
    )
    .map((res) => {
      const ex = (db.examinations || []).find((e) => e.id === res.examId);
      const showRank = Boolean(ex?.rankingEnabled);
      return {
        id: res.id,
        examId: res.examId,
        examName: ex?.name || "Examination",
        examType: ex?.examType || "",
        versionId: res.versionId,
        sessionId: res.academicSessionId || res.sessionId,
        classId: res.classId,
        subjects: res.subjects || [],
        totalObtained: res.totalObtained,
        totalMaxMarks: res.totalMaxMarks,
        percentage: res.percentage,
        grade: res.grade,
        gradeLabel: res.gradeLabel,
        resultStatus: res.resultStatus,
        rank: showRank ? res.rank : null,
        publishedAt: res.publishedAt,
      };
    });

  // Own fee ledger strictly via shared computeStudentFeeAccount
  const feeAccount = computeStudentFeeAccount(db, studentId, {
    sessionId: activeSessionId,
    refDate,
  });

  // Released official certificates ONLY (Issued status) + student's own document requests
  const certificates = (db.certificateRecords || []).filter(
    (c) => c.studentId === studentId && c.status === "Issued",
  );
  const documentRequests = (db.studentDocumentRequests || []).filter(
    (r) => r.studentId === studentId,
  );
  const profileCorrectionRequests = (
    db.studentProfileCorrectionRequests || []
  ).filter((r) => r.studentId === studentId);

  // Student-visible notices only
  const notices = (db.notices || []).filter((n) =>
    isNoticeVisibleToStudent(n, refDate, activeClassId),
  );

  // Derived + official calendar events (holidays, exams, assignments, fee due dates)
  const calendarEvents = [
    ...(db.academicEvents || [])
      .filter((e) => e.status !== "Archived" && e.status !== "Draft")
      .map((e) => ({
        id: `ev-${e.id}`,
        title: e.title,
        category: e.category || "School events",
        date: e.date,
        startTime: e.startTime || "",
        endTime: e.endTime || "",
        location: e.location || "",
      })),
    ...examinations.flatMap((ex) =>
      ex.papers.map((p) => ({
        id: `ex-ev-${ex.id}-${p.id}`,
        title: `${ex.name}: ${p.subjectName}`,
        category: "Examinations",
        date: p.examDate,
        startTime: p.startTime,
        endTime: p.endTime,
        location: p.room,
      })),
    ),
    ...assignments.map((a) => ({
      id: `hw-ev-${a.id}`,
      title: `Assignment due: ${a.title}`,
      category: "Assignment deadlines",
      date: a.due,
      startTime: "",
      endTime: "",
      location: a.subjectName,
    })),
    ...(feeAccount?.instalments || [])
      .filter((i) => i.remainingPaise > 0)
      .map((i) => ({
        id: `fee-ev-${i.id}`,
        title: `Fee due: ${i.label}`,
        category: "Fee due dates",
        date: i.dueDate,
        startTime: "",
        endTime: "",
        location: "Accounts Office",
      })),
  ].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  const notifications = buildStudentNotifications(db, {
    studentId,
    assignments,
    exams: examinations,
    results,
    feeAccount,
    certificates,
    notices,
  });

  const preferences = {
    ...DEFAULT_STUDENT_PREFS,
    ...(db.studentPreferences?.[studentId] || {}),
  };

  return {
    actor,
    isPreview: actor.mode === "Preview",
    student,
    studentClass,
    studentSection,
    activeSession,
    activeSessionId,
    academicSessions,
    enrollments,
    guardians,
    teachers,
    teacherAssignments,
    subjects: db.subjects || [],
    classes: db.classes || [],
    sections: db.sections || [],
    settings: db.settings || { schoolName: "Mother Teresa Academy", timeZone: "Asia/Kolkata" },
    timetable,
    attendance,
    assignments,
    learningResources,
    syllabi,
    examinations,
    results,
    feeAccount,
    certificates,
    documentRequests,
    profileCorrectionRequests,
    notices,
    calendarEvents,
    notifications,
    preferences,
  };
}

export async function saveStudentAssignmentSubmission(
  homeworkId,
  {
    submissionText = "",
    studentRemarks = "",
    driveLink = "",
    attachments = [],
    submitFinal = false,
  } = {},
) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    const stu = db.students.find((s) => s.id === studentId);
    check(stu, "Student profile not found.");

    const hw = (db.homework || []).find((h) => h.id === homeworkId);
    check(hw && hw.state === "Published", "This assignment is not published.");

    const enrolled = (db.studentEnrollments || []).some(
      (e) => e.studentId === studentId && e.classId === hw.classId,
    );
    check(
      enrolled || stu.classId === hw.classId,
      "You are not enrolled in this assignment's class.",
    );

    const existing = (db.assignmentSubmissions || []).find(
      (s) => s.assignmentId === homeworkId && s.studentId === studentId,
    );
    const evaluation = (db.assignmentEvaluations || []).find(
      (e) =>
        (existing && e.submissionId === existing.id) ||
        (e.assignmentId === homeworkId && e.studentId === studentId),
    );

    if (
      existing &&
      ["Submitted", "Submitted Late", "Under Review", "Resubmitted"].includes(
        existing.status,
      ) &&
      !hw.allowResubmission &&
      submitFinal
    ) {
      throw Error("Resubmission is not enabled for this assignment.");
    }
    if (
      evaluation?.status === "Evaluated" &&
      !evaluation.resubmissionAllowed &&
      !hw.allowResubmission
    ) {
      throw Error("Evaluated work is locked against resubmission.");
    }

    const currentDate = today();
    const isLate = Boolean(hw.due && currentDate > hw.due);
    if (submitFinal && isLate && hw.allowLateSubmission === false) {
      throw Error(
        "The submission deadline has passed and late submissions are not accepted.",
      );
    }

    const cleanText = String(submissionText || "").trim();
    const cleanRemarks = String(studentRemarks || "").trim();
    const cleanDriveLink = normalizeGoogleDriveLink(driveLink);
    const cleanAttachments = Array.isArray(attachments) ? attachments : [];
    if (submitFinal) {
      check(
        cleanText.length > 0 ||
          cleanAttachments.length > 0 ||
          cleanDriveLink.length > 0,
        "Add a written response, Google Drive link, or upload at least one file.",
      );
    }
    check(cleanAttachments.length <= 5, "Attach up to 5 files per submission.");

    const now = stamp();
    const wasSubmittedPreviously =
      existing &&
      [
        "Submitted",
        "Submitted Late",
        "Under Review",
        "Returned for Correction",
        "Evaluated",
        "Resubmitted",
      ].includes(existing.status);

    let nextStatus = "Draft";
    if (submitFinal) {
      if (wasSubmittedPreviously) nextStatus = "Resubmitted";
      else nextStatus = isLate ? "Submitted Late" : "Submitted";
    }

    // Preserve previous submitted snapshot cleanly in assignmentSubmissionVersions
    if (existing && wasSubmittedPreviously && submitFinal) {
      db.assignmentSubmissionVersions ??= [];
      db.assignmentSubmissionVersions.unshift({
        id: `asubv-${uid().slice(0, 8)}`,
        submissionId: existing.id,
        assignmentId: homeworkId,
        studentId,
        version: existing.version || 1,
        status: existing.status,
        submissionText: existing.submissionText || "",
        studentRemarks: existing.studentRemarks || "",
        driveLink: existing.driveLink || "",
        attachments: structuredClone(existing.attachments || []),
        submittedAt: existing.submittedAt || existing.updatedAt,
        archivedAt: now,
      });
    }

    const subId = existing?.id || `asub-${homeworkId}__${studentId}`;
    const version = existing
      ? wasSubmittedPreviously && submitFinal
        ? (existing.version || 1) + 1
        : existing.version || 1
      : 1;

    const record = {
      id: subId,
      assignmentId: homeworkId,
      studentId,
      sessionId: hw.sessionId || stu.sessionId || db.sessionId,
      enrollmentId: `enrol-${studentId}`,
      classId: hw.classId,
      submissionText: cleanText,
      studentRemarks: cleanRemarks,
      driveLink: cleanDriveLink,
      attachments: cleanAttachments.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.type,
        size: f.size,
        url: f.url?.startsWith("asset://") ? f.url : "",
        storageKey: f.storageKey || "",
        provider: f.provider || "indexeddb",
        secureUrl: f.secureUrl || "",
      })),
      status: nextStatus,
      submittedAt: submitFinal ? now : existing?.submittedAt || "",
      updatedAt: now,
      version,
      isLate: submitFinal ? isLate : Boolean(existing?.isLate),
      evaluationId: existing?.evaluationId || "",
    };

    db.assignmentSubmissions ??= [];
    db.assignmentSubmissions = [
      record,
      ...db.assignmentSubmissions.filter((s) => s.id !== subId),
    ];

    // Sync attachment metadata ledger
    db.submissionAttachments ??= [];
    db.submissionAttachments = db.submissionAttachments.filter(
      (a) => a.submissionId !== subId,
    );
    for (const f of record.attachments) {
      db.submissionAttachments.push({
        id: `satt-${uid().slice(0, 8)}`,
        submissionId: subId,
        assignmentId: homeworkId,
        studentId,
        fileName: f.name,
        fileType: f.type,
        fileSize: f.size,
        storageKey: f.storageKey,
        provider: f.provider,
      });
    }

    // Keep legacy homeworkSubmissions synchronized for Teacher portal counts
    db.homeworkSubmissions ??= [];
    const legacyKey = `${homeworkId}_${studentId}`;
    const legacyExisting = db.homeworkSubmissions.find((s) => s.id === legacyKey);
    db.homeworkSubmissions = [
      {
        id: legacyKey,
        homeworkId,
        studentId,
        sessionId: record.sessionId,
        submitted: submitFinal || Boolean(wasSubmittedPreviously),
        remarks: legacyExisting?.remarks || "",
        submittedAt: record.submittedAt,
      },
      ...db.homeworkSubmissions.filter((s) => s.id !== legacyKey),
    ];

    if (submitFinal && hw.teacherId) {
      db.notifications ??= [];
      db.notifications.unshift({
        id: `notif-sub-${subId}-v${version}`,
        teacherId: hw.teacherId,
        sessionId: record.sessionId,
        type: "Assignment Submission",
        title: `${stu.name} submitted ${hw.title}`,
        body: `${nextStatus}${cleanRemarks ? " · " + cleanRemarks : ""}`,
        link: `/teacher/homework/${hw.id}`,
        date: currentDate,
        read: false,
        archived: false,
      });
    }

    audit(
      db,
      actor,
      submitFinal ? `Assignment ${nextStatus}` : "Saved assignment draft",
      "assignmentSubmissions",
      subId,
      existing || null,
      record,
      hw.title,
    );

    return record;
  });
}

export async function toggleLearningResourceBookmark(resourceId) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    db.resourceBookmarks ??= [];
    const idx = db.resourceBookmarks.findIndex(
      (b) => b.studentId === studentId && b.resourceId === resourceId,
    );
    if (idx >= 0) {
      db.resourceBookmarks.splice(idx, 1);
      return false;
    }
    db.resourceBookmarks.push({
      id: `rbm-${uid().slice(0, 8)}`,
      studentId,
      resourceId,
      createdAt: stamp(),
    });
    return true;
  });
}

export async function submitProfileCorrectionRequest({
  field,
  requestedValue,
  reason,
}) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    const stu = db.students.find((s) => s.id === studentId);
    check(field?.trim(), "Select the field needing correction.");
    check(requestedValue?.trim(), "Enter the corrected information.");
    check(reason?.trim(), "Enter a reason for this correction request.");

    const req = {
      id: `spcr-${uid().slice(0, 8)}`,
      studentId,
      classId: stu?.classId || "",
      name: `Profile correction (${field.trim()}) · ${stu?.name || "Student"}`,
      field: field.trim(),
      requestedValue: requestedValue.trim(),
      reason: reason.trim(),
      submittedAt: today(),
      status: "Pending",
      reviewRemarks: "",
    };
    db.studentProfileCorrectionRequests ??= [];
    db.studentProfileCorrectionRequests.unshift(req);
    audit(
      db,
      actor,
      "Requested profile correction",
      "studentProfileCorrectionRequests",
      req.id,
      null,
      req,
      req.field,
    );
    return req;
  });
}

export async function submitStudentDocumentRequest({ type, purpose }) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    const stu = db.students.find((s) => s.id === studentId);
    check(type?.trim(), "Choose the certificate or document type.");
    check(purpose?.trim(), "Enter the purpose for this document request.");

    const req = {
      id: `sdr-${uid().slice(0, 8)}`,
      studentId,
      classId: stu?.classId || "",
      name: `${type.trim()} request · ${stu?.name || "Student"}`,
      type: type.trim(),
      purpose: purpose.trim(),
      submittedAt: today(),
      status: "Pending",
      reviewRemarks: "",
    };
    db.studentDocumentRequests ??= [];
    db.studentDocumentRequests.unshift(req);
    audit(
      db,
      actor,
      "Requested student certificate/document",
      "studentDocumentRequests",
      req.id,
      null,
      req,
      req.type,
    );
    return req;
  });
}

export async function markStudentNotificationRead(notificationId) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    db.notifications ??= [];
    const existing = db.notifications.find(
      (n) => n.id === notificationId && n.studentId === studentId,
    );
    if (existing) {
      existing.read = true;
    } else {
      db.notifications.push({
        id: notificationId,
        studentId,
        read: true,
        archived: false,
        date: today(),
      });
    }
  });
}

export async function markAllStudentNotificationsRead(notificationIds = []) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    db.notifications ??= [];
    for (const id of notificationIds) {
      const existing = db.notifications.find(
        (n) => n.id === id && n.studentId === studentId,
      );
      if (existing) existing.read = true;
      else
        db.notifications.push({
          id,
          studentId,
          read: true,
          archived: false,
          date: today(),
        });
    }
  });
}

export async function updateStudentPreferences(prefs) {
  return transaction((db) => {
    const actor = requireStudent(db);
    const studentId = actor.studentId;
    db.studentPreferences ??= {};
    db.studentPreferences[studentId] = {
      ...DEFAULT_STUDENT_PREFS,
      ...(db.studentPreferences[studentId] || {}),
      ...prefs,
    };
    return db.studentPreferences[studentId];
  });
}
