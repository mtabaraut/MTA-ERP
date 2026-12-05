import { audit, readDatabase, transaction, uid } from "../database/database.js";
import { requireAdmin, requireClerk, sessionFor } from "./authService.js";

function requireExamAuthority(db, clerkPermission) {
  const actor = sessionFor(db);
  if (actor?.role === "admin" && !actor.actingTeacherId && !actor.actingProfileId) {
    return actor;
  }
  return requireClerk(db, clerkPermission);
}
import { isDate, today } from "../utils/dates.js";
import {
  computeClassResults,
  computeResponsibilitySummary,
  effectiveComponentsForSubject,
  evaluateStudentMark,
  getResponsibilityRoster,
  resolveExaminationSettings,
  resolveGradingScheme,
  validateComponentScore,
  validateExamFinalisation,
} from "../utils/examinationUtils.js";

const stamp = () => new Date().toISOString();

function check(ok, message) {
  if (!ok) throw Error(message);
}

function classNameLabel(db, classId) {
  const c = (db.classes || []).find((x) => x.id === classId);
  if (!c) return classId;
  const sec = (db.sections || []).find((s) => s.id === c.sectionId)?.name;
  return sec ? `${c.name} · ${sec}` : c.name;
}

function syncLegacySubmission(db, resp, exam) {
  db.marksSubmissions ??= [];
  const legacyStatus =
    resp.status === "Returned for Correction"
      ? "Correction Requested"
      : resp.status === "Not Started" || resp.status === "In Progress"
        ? "Draft"
        : resp.status;

  let sub =
    db.marksSubmissions.find((s) => s.responsibilityId === resp.id) ||
    db.marksSubmissions.find(
      (s) =>
        s.examId === resp.examId &&
        s.classId === resp.classId &&
        s.subjectId === resp.subjectId,
    );

  if (sub) {
    Object.assign(sub, {
      responsibilityId: resp.id,
      teacherId: resp.responsibleTeacherId,
      status: legacyStatus,
      submittedAt: resp.submittedAt,
      reviewedBy: resp.approvedByUserId || sub.reviewedBy || "",
      feedback: resp.reviewRemarks || "",
      updatedAt: resp.lastUpdatedAt || stamp(),
    });
  } else {
    const hasSingleSubject =
      (db.examinationSubjects || []).filter((es) => es.examId === resp.examId)
        .length <= 1;
    db.marksSubmissions.push({
      id: hasSingleSubject ? `sub-${resp.examId}` : `sub-${resp.id}`,
      responsibilityId: resp.id,
      examId: resp.examId,
      academicSessionId: resp.academicSessionId,
      sessionId: resp.sessionId,
      classId: resp.classId,
      subjectId: resp.subjectId,
      teacherId: resp.responsibleTeacherId,
      status: legacyStatus,
      submittedAt: resp.submittedAt,
      reviewedBy: resp.approvedByUserId || "",
      feedback: resp.reviewRemarks || "",
      updatedAt: resp.lastUpdatedAt || stamp(),
      examName: exam?.name || "",
    });
  }
}

export function resolveEligibleTeachersForSubject(db, classId, subjectId, refDate = today()) {
  const allocations = (db.teacherAssignments || []).filter(
    (a) =>
      a.classId === classId &&
      a.subjectId === subjectId &&
      a.status !== "Archived" &&
      (!a.startDate || a.startDate <= refDate) &&
      (!a.endDate || a.endDate >= refDate),
  );
  const teacherIds = [...new Set(allocations.map((a) => a.teacherId))];
  const matched = teacherIds
    .map((tid) => (db.teachers || []).find((t) => t.id === tid && t.status !== "Archived"))
    .filter(Boolean);
  return {
    matchedTeachers: matched,
    allocations,
    status:
      matched.length === 1
        ? "Matched"
        : matched.length > 1
          ? "Multiple Teachers"
          : "Unassigned",
  };
}

function populateExamRoster(db, examId, classIds) {
  const now = stamp();
  const exam = db.examinations.find((e) => e.id === examId);
  if (!exam) return 0;
  let added = 0;

  for (const classId of classIds) {
    const cls = (db.classes || []).find((c) => c.id === classId);
    const activeStudents = (db.students || []).filter(
      (s) => s.classId === classId && s.status !== "Archived" && s.status !== "Withdrawn",
    );
    const existingForClass = db.examinationStudentRoster.filter(
      (r) => r.examId === examId && r.classId === classId,
    );
    const byStudent = new Map(existingForClass.map((r) => [r.studentId, r]));

    for (const stu of activeStudents) {
      const existing = byStudent.get(stu.id);
      if (existing) {
        Object.assign(existing, {
          roll: stu.roll,
          studentName: stu.name,
          admission: stu.admission,
          electiveIds: stu.electiveIds || [],
          status: "Eligible",
          updatedAt: now,
        });
      } else {
        db.examinationStudentRoster.push({
          id: `roster-${examId}__${classId}__${stu.id}`,
          examId,
          academicSessionId: exam.academicSessionId,
          sessionId: exam.sessionId,
          classId,
          sectionId: cls?.sectionId || "",
          studentId: stu.id,
          roll: stu.roll,
          studentName: stu.name,
          admission: stu.admission,
          electiveIds: stu.electiveIds || [],
          status: "Eligible",
          addedAt: now,
          updatedAt: now,
        });
        added += 1;
      }
    }

    // Mark students no longer enrolled in this class as Withdrawn without deleting marks
    const activeSet = new Set(activeStudents.map((s) => s.id));
    for (const row of existingForClass) {
      if (!activeSet.has(row.studentId) && row.status !== "Withdrawn") {
        row.status = "Withdrawn";
        row.updatedAt = now;
      }
    }
  }
  return added;
}

export function buildExaminationStats(db, sessionId) {
  const exams = (db.examinations || []).filter(
    (e) =>
      e.status !== "Archived" &&
      (!sessionId || (e.academicSessionId || e.sessionId) === sessionId),
  );
  const examIds = new Set(exams.map((e) => e.id));
  const resps = (db.examinationResponsibilities || []).filter((r) =>
    examIds.has(r.examId),
  );
  const activeExams = exams.filter((e) =>
    ["Published", "Ongoing"].includes(e.status),
  );
  const completedExams = exams.filter((e) =>
    ["Completed", "Locked"].includes(e.status),
  );
  const pendingSubs = resps.filter((r) =>
    ["Not Started", "In Progress", "Returned for Correction"].includes(r.status),
  );
  const submittedSubs = resps.filter((r) =>
    ["Submitted", "Approved", "Locked"].includes(r.status),
  );
  const readyForPublication = exams.filter((e) => {
    if (e.status === "Draft" || e.resultStatus === "Published") return false;
    return validateExamFinalisation(db, e.id).ready;
  });

  return {
    totalExaminations: exams.length,
    activeExaminations: activeExams.length,
    completedExaminations: completedExams.length,
    pendingSubmissions: pendingSubs.length,
    submittedMarks: submittedSubs.length,
    resultsReadyForPublication: readyForPublication.length,
  };
}

export function listAdminExaminations(db, filters = {}) {
  const { sessionId, classId, examType, status, search = "" } = filters;
  const q = search.trim().toLowerCase();

  return (db.examinations || [])
    .filter((exam) => {
      if (exam.status === "Archived") return false;
      const esid = exam.academicSessionId || exam.sessionId;
      if (sessionId && esid !== sessionId) return false;
      if (examType && exam.examType !== examType) return false;
      if (status && exam.status !== status) return false;
      const examClasses = (db.examinationClasses || []).filter(
        (ec) => ec.examId === exam.id,
      );
      if (classId && !examClasses.some((ec) => ec.classId === classId)) {
        return false;
      }
      if (q) {
        const classNames = examClasses
          .map((ec) => classNameLabel(db, ec.classId))
          .join(" ");
        const hay = [exam.name, exam.examType, exam.description, classNames]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((exam) => {
      const session = (db.academicSessions || []).find(
        (s) => s.id === (exam.academicSessionId || exam.sessionId),
      );
      const examClasses = (db.examinationClasses || []).filter(
        (ec) => ec.examId === exam.id,
      );
      const examSubjects = (db.examinationSubjects || []).filter(
        (es) => es.examId === exam.id,
      );
      const responsibilities = (db.examinationResponsibilities || []).filter(
        (r) => r.examId === exam.id,
      );
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      let totalExpected = 0;
      let totalEntered = 0;
      responsibilities.forEach((resp) => {
        const es = examSubjects.find((s) => s.id === resp.examSubjectId);
        const roster = getResponsibilityRoster(db, exam, resp);
        const comps = effectiveComponentsForSubject(db, exam, es);
        const sum = computeResponsibilitySummary({
          exam,
          examSubject: es,
          responsibility: resp,
          components: comps,
          roster,
          studentMarks: db.studentMarks || [],
          scheme,
        });
        totalExpected += sum.totalStudents;
        totalEntered += sum.enteredCount;
      });
      const submittedCount = responsibilities.filter((r) =>
        ["Submitted", "Approved", "Locked"].includes(r.status),
      ).length;
      const approvedCount = responsibilities.filter((r) =>
        ["Approved", "Locked"].includes(r.status),
      ).length;

      return {
        exam,
        session,
        classes: examClasses.map((ec) => ({
          ...ec,
          label: classNameLabel(db, ec.classId),
        })),
        subjectsCount: examSubjects.length,
        responsibilitiesCount: responsibilities.length,
        submittedCount,
        approvedCount,
        totalStudentsExpected: totalExpected,
        totalStudentsEntered: totalEntered,
        progressPct: totalExpected
          ? Math.round((totalEntered * 100) / totalExpected)
          : 0,
      };
    })
    .sort((a, b) =>
      (b.exam.startDate || b.exam.examDate || "").localeCompare(
        a.exam.startDate || a.exam.examDate || "",
      ),
    );
}

export function listMonitoringResponsibilities(db, filters = {}) {
  const {
    sessionId,
    examId,
    classId,
    sectionId,
    subjectId,
    teacherId,
    status,
    overdueOnly = false,
  } = filters;
  const refDate = today();

  return (db.examinationResponsibilities || [])
    .filter((resp) => {
      const exam = (db.examinations || []).find((e) => e.id === resp.examId);
      if (!exam || exam.status === "Archived" || exam.status === "Draft") {
        return false;
      }
      const esid = resp.academicSessionId || resp.sessionId;
      if (sessionId && esid !== sessionId) return false;
      if (examId && resp.examId !== examId) return false;
      if (classId && resp.classId !== classId) return false;
      if (sectionId && resp.sectionId !== sectionId) return false;
      if (subjectId && resp.subjectId !== subjectId) return false;
      if (teacherId === "__unassigned__" && resp.responsibleTeacherId) {
        return false;
      }
      if (
        teacherId &&
        teacherId !== "__unassigned__" &&
        resp.responsibleTeacherId !== teacherId
      ) {
        return false;
      }
      return true;
    })
    .map((resp) => {
      const exam = (db.examinations || []).find((e) => e.id === resp.examId);
      const examSubject = (db.examinationSubjects || []).find(
        (es) =>
          es.id === resp.examSubjectId ||
          (es.examId === resp.examId &&
            es.classId === resp.classId &&
            es.subjectId === resp.subjectId),
      );
      const teacher =
        resp.responsibleTeacherId === "admin-self"
          ? { id: "admin-self", name: "Super Admin (Direct)", employeeId: "ADMIN" }
          : (db.teachers || []).find((t) => t.id === resp.responsibleTeacherId) ||
            null;
      const subject = (db.subjects || []).find((s) => s.id === resp.subjectId);
      const cls = (db.classes || []).find((c) => c.id === resp.classId);
      const sec = (db.sections || []).find((s) => s.id === cls?.sectionId);
      const scheme = resolveGradingScheme(db, exam?.gradingSchemeId);
      const components = effectiveComponentsForSubject(db, exam, examSubject);
      const roster = getResponsibilityRoster(db, exam, resp);
      const summary = computeResponsibilitySummary({
        exam,
        examSubject,
        responsibility: resp,
        components,
        roster,
        studentMarks: db.studentMarks || [],
        scheme,
        referenceDate: refDate,
      });

      return {
        responsibility: resp,
        exam,
        examSubject,
        teacher,
        subject,
        classObj: cls,
        section: sec,
        classLabel: classNameLabel(db, resp.classId),
        components,
        roster,
        scheme,
        summary,
      };
    })
    .filter((item) => {
      if (status && item.responsibility.status !== status) return false;
      if (overdueOnly && !item.summary.isOverdue) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.summary.isOverdue !== b.summary.isOverdue) {
        return a.summary.isOverdue ? -1 : 1;
      }
      return (a.responsibility.deadline || "").localeCompare(
        b.responsibility.deadline || "",
      );
    });
}

export function getAdminExaminationDetail(db, examId) {
  const exam = (db.examinations || []).find((e) => e.id === examId);
  if (!exam) return null;
  const session = (db.academicSessions || []).find(
    (s) => s.id === (exam.academicSessionId || exam.sessionId),
  );
  const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
  const examClasses = (db.examinationClasses || [])
    .filter((ec) => ec.examId === examId)
    .map((ec) => ({
      ...ec,
      classObj: (db.classes || []).find((c) => c.id === ec.classId),
      section: (db.sections || []).find((s) => s.id === ec.sectionId),
      label: classNameLabel(db, ec.classId),
    }));
  const examSubjects = (db.examinationSubjects || [])
    .filter((es) => es.examId === examId)
    .map((es) => ({
      ...es,
      subject: (db.subjects || []).find((s) => s.id === es.subjectId),
      classLabel: classNameLabel(db, es.classId),
      components: effectiveComponentsForSubject(db, exam, es),
    }));
  const responsibilities = (db.examinationResponsibilities || [])
    .filter((r) => r.examId === examId)
    .map((resp) => {
      const es = examSubjects.find((x) => x.id === resp.examSubjectId);
      const roster = getResponsibilityRoster(db, exam, resp);
      const summary = computeResponsibilitySummary({
        exam,
        examSubject: es,
        responsibility: resp,
        components: es?.components || [],
        roster,
        studentMarks: db.studentMarks || [],
        scheme,
      });
      const teacher =
        resp.responsibleTeacherId === "admin-self"
          ? { id: "admin-self", name: "Super Admin (Direct)", employeeId: "ADMIN" }
          : (db.teachers || []).find((t) => t.id === resp.responsibleTeacherId) ||
            null;
      return {
        responsibility: resp,
        examSubject: es,
        teacher,
        subject: es?.subject,
        classLabel: classNameLabel(db, resp.classId),
        components: es?.components || [],
        roster,
        summary,
      };
    });

  const validation = validateExamFinalisation(db, examId);
  const revisionHistory = (db.marksRevisionHistory || []).filter(
    (h) => h.examId === examId,
  );
  const resultVersions = (db.resultVersions || [])
    .filter((v) => v.examId === examId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  const auditLogs = (db.auditLogs || []).filter(
    (a) => a.entityId === examId || a.updated?.examId === examId,
  );

  return {
    exam,
    session,
    scheme,
    examClasses,
    examSubjects,
    responsibilities,
    validation,
    revisionHistory,
    resultVersions,
    auditLogs,
  };
}

export async function saveExaminationWizard(
  payload,
  { examId = null, publish = false, confirmStructuralChange = false, reason = "" } = {},
) {
  return transaction((db) => {
    const actor = requireExamAuthority(
      db,
      examId ? "examinations.edit" : "examinations.create",
    );
    const now = stamp();

    const name = payload.name?.trim();
    check(name, "Enter the examination name.");
    const sessionId = payload.sessionId || db.sessionId;
    check(
      db.academicSessions.some((s) => s.id === sessionId),
      "Choose a valid academic session.",
    );
    const examType = payload.examType?.trim();
    check(examType, "Choose an examination type.");
    check(
      isDate(payload.startDate) &&
        isDate(payload.endDate) &&
        payload.endDate >= payload.startDate,
      "Choose valid examination start and end dates.",
    );
    const openDate = payload.marksEntryOpenDate || payload.startDate;
    check(isDate(openDate), "Choose a valid marks entry opening date.");
    check(
      isDate(payload.marksEntryDeadline) &&
        payload.marksEntryDeadline >= openDate,
      "Marks entry deadline must be on or after the opening date.",
    );

    const classIds = [...new Set(payload.classIds || [])];
    check(classIds.length > 0, "Select at least one class and section.");
    for (const cid of classIds) {
      const c = db.classes.find((x) => x.id === cid && x.status !== "Archived");
      check(c, "One or more selected classes are invalid or archived.");
    }

    const subjectConfigs = payload.subjectConfigs || [];
    check(subjectConfigs.length > 0, "Add at least one subject to the examination.");

    const scheme = resolveGradingScheme(db, payload.gradingSchemeId);
    check(scheme, "Select a valid grading scheme.");

    const existingExam = examId
      ? db.examinations.find((e) => e.id === examId)
      : null;
    if (examId) check(existingExam, "Examination not found.");

    const existingMarks = examId
      ? db.studentMarks.filter((m) => m.examId === examId)
      : [];

    if (existingExam && existingMarks.length > 0) {
      check(
        reason?.trim(),
        "Enter a reason before modifying an examination with recorded marks.",
      );
      const oldSubjects = db.examinationSubjects.filter(
        (es) => es.examId === examId,
      );
      const structuralDiff =
        oldSubjects.some((oldEs) => {
          const next = subjectConfigs.find(
            (sc) =>
              sc.classId === oldEs.classId && sc.subjectId === oldEs.subjectId,
          );
          if (!next) return true; // subject removed
          return Number(next.maxMarks) !== Number(oldEs.maxMarks);
        }) ||
        subjectConfigs.some((sc) => {
          const oldEs = oldSubjects.find(
            (x) => x.classId === sc.classId && x.subjectId === sc.subjectId,
          );
          if (!oldEs) return false;
          const oldComps = effectiveComponentsForSubject(db, existingExam, oldEs);
          const nextComps = (sc.components || []).filter(
            (c) => c.name?.trim() && Number(c.maxMarks) > 0,
          );
          if (nextComps.length && nextComps.length !== oldComps.length) return true;
          return nextComps.some(
            (c, idx) => Number(c.maxMarks) !== Number(oldComps[idx]?.maxMarks),
          );
        });

      if (structuralDiff && !confirmStructuralChange) {
        throw Error(
          "CONFIRM_STRUCTURAL_CHANGE: Changing maximum marks, removing subjects, or modifying components after marks entry requires explicit confirmation.",
        );
      }
    }

    const id = existingExam?.id || `exam-${uid().slice(0, 8)}`;
    const beforeSnapshot = existingExam ? structuredClone(existingExam) : null;
    const nextStatus = publish
      ? existingExam?.status === "Locked"
        ? "Locked"
        : "Published"
      : existingExam?.status || "Draft";

    // Validate subject configs & teacher assignments
    const teacherMap = new Map(
      (payload.allocations || []).map((a) => [
        `${a.classId}__${a.subjectId}`,
        a.responsibleTeacherId,
      ]),
    );

    const validatedConfigs = subjectConfigs.map((sc, idx) => {
      check(
        classIds.includes(sc.classId),
        "Subject configuration references an unselected class.",
      );
      const subj = db.subjects.find(
        (s) => s.id === sc.subjectId && s.status !== "Archived",
      );
      check(subj, "Invalid subject selected.");
      const comps = (sc.components || []).filter(
        (c) => c.name?.trim() && Number(c.maxMarks) > 0,
      );
      const maxMarks = comps.length
        ? comps.reduce((n, c) => n + Number(c.maxMarks), 0)
        : Number(sc.maxMarks);
      check(
        Number.isFinite(maxMarks) && maxMarks > 0,
        `Configure positive maximum marks for ${subj.name}.`,
      );
      const passingMarks = Number(sc.passingMarks ?? 0);
      check(
        Number.isFinite(passingMarks) &&
          passingMarks >= 0 &&
          passingMarks <= maxMarks,
        `Passing marks for ${subj.name} must be between 0 and ${maxMarks}.`,
      );
      const subjDate = sc.examDate || payload.startDate;
      const subjDeadline = sc.marksEntryDeadline || payload.marksEntryDeadline;
      check(
        isDate(subjDate) && isDate(subjDeadline),
        `Choose valid dates for ${subj.name}.`,
      );

      let responsibleTeacherId =
        teacherMap.get(`${sc.classId}__${sc.subjectId}`) ??
        sc.responsibleTeacherId ??
        "";

      if (!responsibleTeacherId) {
        const auto = resolveEligibleTeachersForSubject(
          db,
          sc.classId,
          sc.subjectId,
          subjDate,
        );
        if (auto.matchedTeachers.length === 1) {
          responsibleTeacherId = auto.matchedTeachers[0].id;
        } else if (publish && auto.matchedTeachers.length > 1) {
          throw Error(
            `Multiple teachers are assigned to ${classNameLabel(db, sc.classId)} · ${subj.name}. Choose one responsible marks-entry teacher.`,
          );
        } else if (publish && auto.matchedTeachers.length === 0) {
          throw Error(
            `Assign a teacher or choose "Super Admin enters marks" for ${classNameLabel(db, sc.classId)} · ${subj.name} before publishing.`,
          );
        }
      }

      if (responsibleTeacherId && responsibleTeacherId !== "admin-self") {
        check(
          db.teachers.some(
            (t) => t.id === responsibleTeacherId && t.status !== "Archived",
          ),
          "Selected responsible teacher is unavailable.",
        );
      }

      return {
        ...sc,
        subject: subj,
        comps,
        maxMarks,
        passingMarks,
        examDate: subjDate,
        marksEntryDeadline: subjDeadline,
        responsibleTeacherId,
        order: sc.order || idx + 1,
      };
    });

    // Deduplicate (classId, subjectId) pairs
    const seenPairs = new Set();
    for (const sc of validatedConfigs) {
      const pairKey = `${sc.classId}__${sc.subjectId}`;
      check(
        !seenPairs.has(pairKey),
        `Duplicate subject ${sc.subject.name} for ${classNameLabel(db, sc.classId)}.`,
      );
      seenPairs.add(pairKey);
    }

    const examRecord = {
      ...(existingExam || {}),
      id,
      academicSessionId: sessionId,
      sessionId,
      name,
      examType,
      description: (payload.description || "").trim(),
      startDate: payload.startDate,
      endDate: payload.endDate,
      examDate: payload.startDate,
      marksEntryOpenDate: openDate,
      marksEntryDeadline: payload.marksEntryDeadline,
      gradingSchemeId: scheme.id,
      allowDecimals: Boolean(payload.allowDecimals),
      allowExempt: Boolean(payload.allowExempt),
      rankingEnabled: Boolean(payload.rankingEnabled),
      tieHandling: payload.tieHandling || "competition",
      passingCriteria: payload.passingCriteria || "subject-and-overall",
      maxMarks: Math.max(...validatedConfigs.map((c) => c.maxMarks)),
      status: nextStatus,
      resultStatus: existingExam?.resultStatus || "Not Generated",
      examPublishedAt:
        publish && !existingExam?.examPublishedAt
          ? now
          : existingExam?.examPublishedAt || null,
      createdBy: existingExam?.createdBy || actor.userId,
      createdAt: existingExam?.createdAt || now,
      updatedAt: now,
    };

    if (existingExam) {
      Object.assign(existingExam, examRecord);
    } else {
      db.examinations.unshift(examRecord);
    }

    // Replace examinationClasses for this exam
    db.examinationClasses = [
      ...db.examinationClasses.filter((ec) => ec.examId !== id),
      ...classIds.map((cid) => {
        const cls = db.classes.find((c) => c.id === cid);
        return {
          id: `${id}__${cid}`,
          examId: id,
          academicSessionId: sessionId,
          sessionId,
          classId: cid,
          sectionId: cls?.sectionId || "",
        };
      }),
    ];

    // Preserve existing subject/component/responsibility IDs when updating so marks remain linked
    const prevSubjects = db.examinationSubjects.filter((es) => es.examId === id);
    const prevResps = db.examinationResponsibilities.filter(
      (r) => r.examId === id,
    );
    const prevComps = db.assessmentComponents.filter((c) => c.examId === id);

    const nextSubjects = [];
    const nextComps = [];
    const nextResps = [];

    for (const sc of validatedConfigs) {
      const oldEs = prevSubjects.find(
        (x) => x.classId === sc.classId && x.subjectId === sc.subjectId,
      );
      const cls = db.classes.find((c) => c.id === sc.classId);
      const esId = oldEs?.id || `${id}__${sc.classId}__${sc.subjectId}`;

      nextSubjects.push({
        id: esId,
        examId: id,
        academicSessionId: sessionId,
        sessionId,
        classId: sc.classId,
        sectionId: cls?.sectionId || "",
        subjectId: sc.subjectId,
        maxMarks: sc.maxMarks,
        passingMarks: sc.passingMarks,
        examDate: sc.examDate,
        marksEntryDeadline: sc.marksEntryDeadline,
        optional: Boolean(sc.subject.optional),
        hasComponents: sc.comps.length > 0,
        order: sc.order,
      });

      if (sc.comps.length > 0) {
        sc.comps.forEach((c, cIdx) => {
          const matchedOld = prevComps.find(
            (oc) =>
              oc.examSubjectId === esId &&
              (oc.id === c.id || oc.name === c.name),
          );
          nextComps.push({
            id: matchedOld?.id || c.id || `${esId}__comp_${cIdx + 1}`,
            examId: id,
            examSubjectId: esId,
            classId: sc.classId,
            subjectId: sc.subjectId,
            academicSessionId: sessionId,
            sessionId,
            name: c.name.trim(),
            maxMarks: Number(c.maxMarks),
            passingMarks:
              c.passingMarks != null && c.passingMarks !== ""
                ? Number(c.passingMarks)
                : null,
            required: c.required !== false,
            order: cIdx + 1,
          });
        });
      } else {
        const matchedOld = prevComps.find(
          (oc) => oc.examSubjectId === esId && oc.isDefaultTotal,
        );
        nextComps.push({
          id: matchedOld?.id || `${esId}__total`,
          examId: id,
          examSubjectId: esId,
          classId: sc.classId,
          subjectId: sc.subjectId,
          academicSessionId: sessionId,
          sessionId,
          name: "Marks",
          maxMarks: sc.maxMarks,
          passingMarks: sc.passingMarks,
          required: true,
          isDefaultTotal: true,
          order: 1,
        });
      }

      const oldResp = prevResps.find(
        (r) => r.classId === sc.classId && r.subjectId === sc.subjectId,
      );
      const respObj = oldResp
        ? {
            ...oldResp,
            academicSessionId: sessionId,
            sessionId,
            responsibleTeacherId: sc.responsibleTeacherId,
            teacherId: sc.responsibleTeacherId,
            assignedByAdmin: true,
            deadline: sc.marksEntryDeadline,
            lastUpdatedAt: now,
          }
        : {
            id: `resp-${id}__${sc.classId}__${sc.subjectId}`,
            examId: id,
            examSubjectId: esId,
            academicSessionId: sessionId,
            sessionId,
            classId: sc.classId,
            sectionId: cls?.sectionId || "",
            subjectId: sc.subjectId,
            responsibleTeacherId: sc.responsibleTeacherId,
            teacherId: sc.responsibleTeacherId,
            assignedByAdmin: Boolean(sc.responsibleTeacherId),
            deadline: sc.marksEntryDeadline,
            status: "Not Started",
            submittedAt: null,
            submittedByUserId: null,
            submittedByRole: null,
            approvedAt: null,
            approvedByUserId: null,
            lockedAt: null,
            reviewRemarks: "",
            lastReminderAt: null,
            lastUpdatedAt: now,
            createdAt: now,
          };
      nextResps.push(respObj);
      syncLegacySubmission(db, respObj, examRecord);
    }

    db.examinationSubjects = [
      ...db.examinationSubjects.filter((es) => es.examId !== id),
      ...nextSubjects,
    ];
    db.assessmentComponents = [
      ...db.assessmentComponents.filter((c) => c.examId !== id),
      ...nextComps,
    ];
    db.examinationResponsibilities = [
      ...db.examinationResponsibilities.filter((r) => r.examId !== id),
      ...nextResps,
    ];

    if (nextStatus !== "Draft") {
      populateExamRoster(db, id, classIds);
    }

    audit(
      db,
      actor,
      existingExam
        ? publish
          ? "Updated and published examination"
          : "Updated examination"
        : publish
          ? "Created and published examination"
          : "Created draft examination",
      "examinations",
      id,
      beforeSnapshot,
      examRecord,
      reason,
    );

    return id;
  });
}

export async function publishExamination(examId, reason = "Published for marks entry") {
  return transaction((db) => {
    const actor = requireExamAuthority(db, ["examinations.create", "examinations.edit"]);
    const exam = db.examinations.find((e) => e.id === examId);
    check(exam, "Examination not found.");
    const classes = db.examinationClasses.filter((ec) => ec.examId === examId);
    check(classes.length > 0, "Select at least one class before publishing.");
    const resps = db.examinationResponsibilities.filter(
      (r) => r.examId === examId,
    );
    check(resps.length > 0, "Add at least one subject before publishing.");
    const unassigned = resps.filter((r) => !r.responsibleTeacherId);
    check(
      unassigned.length === 0,
      `Assign a teacher or Super Admin responsibility for ${unassigned.length} unassigned subject(s) before publishing.`,
    );

    const before = structuredClone(exam);
    const now = stamp();
    exam.status = "Published";
    exam.examPublishedAt ||= now;
    exam.updatedAt = now;
    populateExamRoster(
      db,
      examId,
      classes.map((c) => c.classId),
    );
    resps.forEach((r) => syncLegacySubmission(db, r, exam));
    audit(
      db,
      actor,
      "Published examination",
      "examinations",
      examId,
      before,
      exam,
      reason,
    );
  });
}

export async function syncExaminationRoster(examId, reason = "Synced student roster") {
  return transaction((db) => {
    const actor = requireExamAuthority(db, "examinations.edit");
    const exam = db.examinations.find((e) => e.id === examId);
    check(exam, "Examination not found.");
    const classes = db.examinationClasses.filter((ec) => ec.examId === examId);
    const added = populateExamRoster(
      db,
      examId,
      classes.map((c) => c.classId),
    );
    audit(
      db,
      actor,
      "Synced examination roster",
      "examinations",
      examId,
      null,
      { examId, added },
      reason,
    );
    return added;
  });
}

export async function reassignResponsibilityTeacher(
  responsibilityId,
  newTeacherId,
  reason,
) {
  return transaction((db) => {
    const actor = requireAdmin(db);
    check(reason?.trim(), "Enter a reason for changing the responsible teacher.");
    const resp = db.examinationResponsibilities.find(
      (r) => r.id === responsibilityId,
    );
    check(resp, "Responsibility record not found.");
    if (newTeacherId !== "admin-self") {
      check(
        db.teachers.some((t) => t.id === newTeacherId && t.status !== "Archived"),
        "Choose an active teacher.",
      );
    }
    const before = structuredClone(resp);
    resp.responsibleTeacherId = newTeacherId;
    resp.teacherId = newTeacherId;
    resp.assignedByAdmin = true;
    resp.lastUpdatedAt = stamp();
    const exam = db.examinations.find((e) => e.id === resp.examId);
    syncLegacySubmission(db, resp, exam);
    audit(
      db,
      actor,
      "Reassigned marks-entry teacher",
      "examinationResponsibilities",
      responsibilityId,
      before,
      resp,
      reason,
    );
  });
}

export async function updateResponsibilityDeadline(
  responsibilityId,
  newDeadline,
  reason,
) {
  return transaction((db) => {
    const actor = requireExamAuthority(db, ["examinations.edit", "examinations.schedule"]);
    check(isDate(newDeadline), "Enter a valid deadline date.");
    check(reason?.trim(), "Enter a reason for updating the deadline.");
    const resp = db.examinationResponsibilities.find(
      (r) => r.id === responsibilityId,
    );
    check(resp, "Responsibility record not found.");
    const before = structuredClone(resp);
    resp.deadline = newDeadline;
    resp.lastUpdatedAt = stamp();
    const es = db.examinationSubjects.find((x) => x.id === resp.examSubjectId);
    if (es) es.marksEntryDeadline = newDeadline;
    audit(
      db,
      actor,
      "Updated marks entry deadline",
      "examinationResponsibilities",
      responsibilityId,
      before,
      resp,
      reason,
    );
  });
}

export async function saveMarksAsAdmin(
  responsibilityId,
  entriesByStudent,
  { reason = "", action = "save" } = {},
) {
  return transaction((db) => {
    const actor = requireExamAuthority(db, "marks.edit");
    const resp = db.examinationResponsibilities.find(
      (r) => r.id === responsibilityId,
    );
    check(resp, "Marks-entry responsibility not found.");
    const exam = db.examinations.find((e) => e.id === resp.examId);
    check(exam, "Examination not found.");
    if (actor.role === "clerk" || actor.actingRole === "clerk") {
      check(
        resp.status !== "Locked" &&
          exam.status !== "Locked" &&
          exam.resultStatus !== "Published",
        "Locked or published examination results cannot be modified by a clerk without Super Admin approval.",
      );
      check(action !== "approve", "Only Super Admin can directly approve marks.");
    }
    const examSubject = db.examinationSubjects.find(
      (es) =>
        es.id === resp.examSubjectId ||
        (es.examId === resp.examId &&
          es.classId === resp.classId &&
          es.subjectId === resp.subjectId),
    );
    const components = effectiveComponentsForSubject(db, exam, examSubject);
    const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
    const roster = getResponsibilityRoster(db, exam, resp);
    const now = stamp();

    const requiresReason = ["Submitted", "Approved", "Locked"].includes(
      resp.status,
    );
    if (requiresReason) {
      check(
        reason?.trim(),
        "Enter a correction reason when modifying submitted, approved, or locked marks.",
      );
    }

    const prevMarksByStu = new Map(
      db.studentMarks
        .filter((m) => m.responsibilityId === resp.id)
        .map((m) => [m.studentId, m]),
    );
    const allowedIds = new Set(roster.map((s) => s.id));
    const keptOtherMarks = db.studentMarks.filter(
      (m) => m.responsibilityId !== resp.id || !allowedIds.has(m.studentId),
    );

    const nextMarks = [];
    const revisions = [];
    let enteredCount = 0;

    for (const student of roster) {
      const input = entriesByStudent[student.id];
      const existing = prevMarksByStu.get(student.id);
      if (!input) {
        if (existing) nextMarks.push(existing);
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
          const v = validateComponentScore(raw, comp.maxMarks, {
            allowDecimals: Boolean(exam.allowDecimals),
          });
          check(
            v.valid,
            `${student.name}: ${comp.name} — ${v.error || "Invalid marks."}`,
          );
          if (!v.missing) {
            cleanScores[comp.id] = v.value;
          } else if (
            ["submit", "approve"].includes(action) &&
            comp.required !== false
          ) {
            throw Error(
              `${student.name}: ${comp.name} is required (enter 0 or mark Absent).`,
            );
          }
        }
      }

      const hasAnyInput =
        examStatus !== "Present" ||
        Object.keys(cleanScores).length > 0 ||
        Boolean(input.remarks?.trim());

      if (!hasAnyInput) {
        check(
          !["submit", "approve"].includes(action),
          `Complete marks or attendance status for ${student.name} before ${action === "approve" ? "approving" : "submitting"}.`,
        );
        continue;
      }

      const candidate = {
        id: existing?.id || `${resp.id}__${student.id}`,
        examId: exam.id,
        responsibilityId: resp.id,
        studentId: student.id,
        classId: resp.classId,
        sectionId: resp.sectionId,
        subjectId: resp.subjectId,
        academicSessionId: exam.academicSessionId,
        sessionId: exam.sessionId,
        teacherId: resp.responsibleTeacherId,
        examStatus,
        absent: examStatus === "Absent",
        scores: cleanScores,
        maxMarks: examSubject?.maxMarks ?? exam.maxMarks,
        totalMarks: null,
        remarks: (input.remarks || "").trim(),
        enteredByUserId: existing?.enteredByUserId || actor.userId,
        enteredByRole:
          existing?.enteredByRole ||
          (actor.role === "clerk" || actor.actingRole === "clerk"
            ? "clerk"
            : "admin"),
        lastModifiedByUserId: actor.userId,
        lastModifiedByRole:
          actor.role === "clerk" || actor.actingRole === "clerk"
            ? "clerk"
            : "admin",
        updatedAt: now,
      };

      const evalRes = evaluateStudentMark({
        exam,
        examSubject,
        components,
        markRecord: candidate,
        scheme,
      });
      if (["submit", "approve"].includes(action)) {
        check(
          evalRes.complete && !evalRes.hasInvalid,
          `Complete valid marks for ${student.name} first.`,
        );
      }
      candidate.totalMarks = evalRes.total;
      if (evalRes.complete) enteredCount += 1;

      const changed =
        !existing ||
        existing.examStatus !== candidate.examStatus ||
        JSON.stringify(existing.scores || {}) !==
          JSON.stringify(candidate.scores) ||
        (existing.remarks || "") !== candidate.remarks;

      if (changed && (existing || requiresReason)) {
        revisions.push({
          id: uid(),
          examId: exam.id,
          responsibilityId: resp.id,
          studentId: student.id,
          classId: resp.classId,
          subjectId: resp.subjectId,
          responsibleTeacherId: resp.responsibleTeacherId,
          actorUserId: actor.userId,
          actorRole:
            actor.role === "clerk" || actor.actingRole === "clerk"
              ? "clerk"
              : "admin",
          actorName:
            actor.role === "clerk" || actor.actingRole === "clerk"
              ? db.clerks.find((c) => c.id === actor.clerkProfileId)?.name ||
                "Office Clerk"
              : "Super Admin",
          actingTeacherId: actor.actingTeacherId || null,
          previousStatus: existing?.examStatus || "Not Entered",
          updatedStatus: candidate.examStatus,
          originalScores: existing?.scores || {},
          updatedScores: candidate.scores,
          originalTotal: existing?.totalMarks ?? null,
          updatedTotal: candidate.totalMarks,
          reason:
            reason?.trim() ||
            "Entered by Super Admin on behalf of teacher",
          timestamp: now,
        });
      }

      nextMarks.push(candidate);
    }

    db.studentMarks = [...keptOtherMarks, ...nextMarks];
    if (revisions.length) {
      db.marksRevisionHistory.unshift(...revisions);
    }

    const beforeResp = structuredClone(resp);
    if (action === "approve") {
      resp.status = "Approved";
      resp.approvedAt = now;
      resp.approvedByUserId = actor.userId;
      resp.submittedAt ||= now;
      resp.submittedByUserId ||= actor.userId;
      resp.submittedByRole ||= "admin";
      resp.reviewRemarks = reason?.trim() || "Entered & approved by Super Admin";
    } else if (action === "submit") {
      resp.status = "Submitted";
      resp.submittedAt = now;
      resp.submittedByUserId = actor.userId;
      resp.submittedByRole =
        actor.role === "clerk" || actor.actingRole === "clerk"
          ? "clerk"
          : "admin";
      if (reason?.trim()) resp.reviewRemarks = reason.trim();
    } else if (!["Submitted", "Approved", "Locked"].includes(resp.status)) {
      resp.status = enteredCount > 0 ? "In Progress" : "Not Started";
    }
    resp.lastUpdatedAt = now;

    syncLegacySubmission(db, resp, exam);
    audit(
      db,
      actor,
      revisions.length
        ? "Admin edited examination marks"
        : "Admin entered examination marks",
      "examinationResponsibilities",
      resp.id,
      beforeResp,
      resp,
      reason || "Admin marks update",
    );

    // If result was already finalised/published, mark version superseded or regenerate cleanly
    if (exam.resultStatus === "Published" || exam.resultStatus === "Finalised") {
      regenerateResultSnapshotInternal(db, exam, actor, reason || "Marks corrected after publication");
    }
  });
}

export async function reviewResponsibility(
  responsibilityId,
  decision,
  remarks = "",
) {
  return transaction((db) => {
    const actor = requireAdmin(db);
    check(
      ["Approve", "Return", "Reopen", "Lock"].includes(decision),
      "Choose a valid review action.",
    );
    const resp = db.examinationResponsibilities.find(
      (r) => r.id === responsibilityId,
    );
    check(resp, "Responsibility record not found.");
    const exam = db.examinations.find((e) => e.id === resp.examId);
    check(exam, "Examination not found.");

    if (["Return", "Reopen"].includes(decision)) {
      check(
        remarks?.trim(),
        "Enter remarks explaining what needs attention.",
      );
    }

    if (decision === "Approve" || decision === "Lock") {
      const es = db.examinationSubjects.find((x) => x.id === resp.examSubjectId);
      const roster = getResponsibilityRoster(db, exam, resp);
      const comps = effectiveComponentsForSubject(db, exam, es);
      const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
      const marks = db.studentMarks.filter(
        (m) => m.responsibilityId === resp.id,
      );
      const sum = computeResponsibilitySummary({
        exam,
        examSubject: es,
        responsibility: resp,
        components: comps,
        roster,
        studentMarks: marks,
        scheme,
      });
      check(
        sum.pendingCount === 0,
        `${sum.pendingCount} eligible student(s) still have pending marks. Complete or enter them before approving.`,
      );
    }

    const before = structuredClone(resp);
    const now = stamp();

    if (decision === "Approve") {
      resp.status = "Approved";
      resp.approvedAt = now;
      resp.approvedByUserId = actor.userId;
      resp.submittedAt ||= now;
      resp.reviewRemarks = remarks?.trim() || "Marks verified and approved";
    } else if (decision === "Return") {
      resp.status = "Returned for Correction";
      resp.reviewRemarks = remarks.trim();
    } else if (decision === "Reopen") {
      resp.status = "In Progress";
      resp.lockedAt = null;
      resp.reviewRemarks = remarks.trim();
      if (exam.status === "Locked") exam.status = "Published";
    } else if (decision === "Lock") {
      resp.status = "Locked";
      resp.lockedAt = now;
      if (remarks?.trim()) resp.reviewRemarks = remarks.trim();
    }
    resp.lastUpdatedAt = now;

    syncLegacySubmission(db, resp, exam);
    // Resolve pending marks correction requests if reopened/returned
    if (["Return", "Reopen"].includes(decision)) {
      db.marksCorrectionRequests
        .filter(
          (r) =>
            (r.responsibilityId === resp.id || r.examId === exam.id) &&
            r.status === "Pending",
        )
        .forEach((r) => {
          r.status = "Approved";
          r.reviewRemarks = remarks.trim();
          r.reviewedBy = "Super Admin";
          r.updatedAt = now;
        });
    }

    audit(
      db,
      actor,
      `${decision} marks responsibility`,
      "examinationResponsibilities",
      resp.id,
      before,
      resp,
      remarks || decision,
    );
  });
}

export async function sendMarksReminder(responsibilityId, message = "") {
  return transaction((db) => {
    const actor = requireExamAuthority(db, "examinations.monitor");
    const resp = db.examinationResponsibilities.find(
      (r) => r.id === responsibilityId,
    );
    check(resp, "Responsibility record not found.");
    check(
      resp.responsibleTeacherId && resp.responsibleTeacherId !== "admin-self",
      "Cannot send a reminder to an unassigned or admin-owned subject.",
    );
    const exam = db.examinations.find((e) => e.id === resp.examId);
    const subj = db.subjects.find((s) => s.id === resp.subjectId);
    const now = stamp();
    resp.lastReminderAt = now;
    db.notifications.unshift({
      id: `notif-rem-${resp.id}-${Date.now()}`,
      teacherId: resp.responsibleTeacherId,
      sessionId: resp.sessionId,
      type: "Examination",
      title: `Marks reminder: ${exam?.name || "Examination"} (${subj?.name || ""})`,
      body:
        message?.trim() ||
        `Please complete and submit marks for ${classNameLabel(db, resp.classId)} by ${resp.deadline}.`,
      link: `/teacher/examinations/${resp.id}/marks`,
      date: today(),
      read: false,
      archived: false,
    });
    audit(
      db,
      actor,
      "Sent marks entry reminder",
      "examinationResponsibilities",
      resp.id,
      null,
      { teacherId: resp.responsibleTeacherId, message },
      message || "Reminder sent",
    );
  });
}

function regenerateResultSnapshotInternal(db, exam, actor, reason) {
  const now = stamp();
  const classes = db.examinationClasses.filter((ec) => ec.examId === exam.id);
  const prevVersions = db.resultVersions.filter((v) => v.examId === exam.id);
  const nextVersionNumber =
    prevVersions.reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;

  for (const pv of prevVersions) {
    if (pv.status !== "Superseded") pv.status = "Superseded";
  }

  const versionId = `rv-${exam.id}-v${nextVersionNumber}`;
  const isPublished = exam.resultStatus === "Published";
  const allResultRows = [];
  let totalStudents = 0;
  let passedCount = 0;
  let failedCount = 0;
  let incompleteCount = 0;
  const pctList = [];

  for (const ec of classes) {
    const clsRes = computeClassResults({
      db,
      examId: exam.id,
      classId: ec.classId,
    });
    if (!clsRes) continue;
    for (const row of clsRes.rows) {
      totalStudents += 1;
      if (row.resultStatus === "Pass") passedCount += 1;
      if (row.resultStatus === "Fail") failedCount += 1;
      if (row.resultStatus === "Incomplete") incompleteCount += 1;
      if (row.percentage != null) pctList.push(row.percentage);

      allResultRows.push({
        id: `res-${exam.id}__${row.student.id}`,
        examId: exam.id,
        versionId,
        academicSessionId: exam.academicSessionId,
        sessionId: exam.sessionId,
        classId: ec.classId,
        sectionId: ec.sectionId,
        studentId: row.student.id,
        roll: row.roll,
        studentName: row.studentName,
        admission: row.admission,
        subjects: row.subjectEntries.map((se) => ({
          subjectId: se.examSubject.subjectId,
          subjectName: se.subject?.name || se.examSubject.subjectId,
          applicable: se.applicable,
          maxMarks: se.evalRes?.maxMarks ?? se.examSubject.maxMarks,
          passingMarks: se.evalRes?.passingMarks ?? se.examSubject.passingMarks,
          obtainedMarks: se.evalRes?.total ?? null,
          percentage: se.evalRes?.percentage ?? null,
          grade: se.evalRes?.grade ?? "—",
          passed: se.evalRes?.passed ?? null,
          examStatus: se.evalRes?.examStatus ?? "Skipped",
          components: (se.components || []).map((c) => ({
            id: c.id,
            name: c.name,
            maxMarks: c.maxMarks,
            obtained: se.markRecord?.scores?.[c.id] ?? null,
          })),
        })),
        totalObtained: row.totalObtained,
        totalMaxMarks: row.totalMaxMarks,
        percentage: row.percentage,
        grade: row.grade,
        gradeLabel: row.gradeLabel,
        resultStatus: row.resultStatus,
        rank: row.rank,
        published: isPublished,
        publishedAt: isPublished ? exam.publishedAt || now : null,
      });
    }
  }

  const versionRecord = {
    id: versionId,
    examId: exam.id,
    academicSessionId: exam.academicSessionId,
    versionNumber: nextVersionNumber,
    status: isPublished ? "Published" : "Finalised",
    generatedByUserId: actor.userId,
    generatedAt: now,
    publishedAt: isPublished ? exam.publishedAt || now : null,
    reason,
    summary: {
      totalStudents,
      passedCount,
      failedCount,
      incompleteCount,
      averagePercentage: pctList.length
        ? Math.round(
            (pctList.reduce((a, b) => a + b, 0) * 10) / pctList.length,
          ) / 10
        : null,
    },
    records: structuredClone(allResultRows),
  };

  db.resultVersions.unshift(versionRecord);
  db.examinationResults = [
    ...db.examinationResults.filter((r) => r.examId !== exam.id),
    ...allResultRows,
  ];
  exam.currentResultVersionId = versionId;
  exam.updatedAt = now;
  return versionRecord;
}

export async function finaliseExamination(examId, reason = "Results verified and finalised") {
  return transaction((db) => {
    const actor = requireAdmin(db);
    const validation = validateExamFinalisation(db, examId);
    check(
      validation.ready,
      validation.issues.map((i) => i.message).join(" | "),
    );
    const exam = db.examinations.find((e) => e.id === examId);
    const before = structuredClone(exam);
    const now = stamp();

    db.examinationResponsibilities
      .filter((r) => r.examId === examId)
      .forEach((resp) => {
        resp.status = "Locked";
        resp.lockedAt = now;
        resp.lastUpdatedAt = now;
        syncLegacySubmission(db, resp, exam);
      });

    exam.status = "Locked";
    exam.resultStatus = "Finalised";
    exam.finalisedAt = now;
    const version = regenerateResultSnapshotInternal(db, exam, actor, reason);
    audit(
      db,
      actor,
      "Finalised examination results",
      "examinations",
      examId,
      before,
      exam,
      reason,
    );
    return version;
  });
}

export async function publishExaminationResults(examId, reason = "Results published") {
  return transaction((db) => {
    const actor = requireExamAuthority(db, "results.publish");
    check(reason?.trim(), "Enter a publication note or reason.");
    const exam = db.examinations.find((e) => e.id === examId);
    check(exam, "Examination not found.");
    check(
      exam.resultStatus === "Finalised" || exam.resultStatus === "Published",
      "Finalise the examination results before publishing.",
    );
    const before = structuredClone(exam);
    const now = stamp();
    exam.resultStatus = "Published";
    exam.publishedAt = now;
    exam.updatedAt = now;

    db.examinationResults
      .filter((r) => r.examId === examId)
      .forEach((r) => {
        r.published = true;
        r.publishedAt = now;
      });
    const activeVer = db.resultVersions.find(
      (v) => v.id === exam.currentResultVersionId,
    );
    if (activeVer) {
      activeVer.status = "Published";
      activeVer.publishedAt = now;
    }

    audit(
      db,
      actor,
      "Published examination results",
      "examinations",
      examId,
      before,
      exam,
      reason,
    );
  });
}

export async function updateExaminationSettings(input, reason = "Updated examination settings") {
  return transaction((db) => {
    const actor = requireAdmin(db);
    check(
      Array.isArray(input.examTypes) && input.examTypes.length > 0,
      "Keep at least one examination type.",
    );
    const before = structuredClone(resolveExaminationSettings(db));
    db.examinationSettings = {
      ...before,
      ...input,
      examTypes: input.examTypes.map((t) => t.trim()).filter(Boolean),
      defaultMaxMarks: Math.max(1, Number(input.defaultMaxMarks) || 100),
      defaultPassingPercentage: Math.min(
        100,
        Math.max(0, Number(input.defaultPassingPercentage) || 33),
      ),
    };
    audit(
      db,
      actor,
      "Updated examination settings",
      "examinationSettings",
      "examinationSettings",
      before,
      db.examinationSettings,
      reason,
    );
  });
}

export async function saveGradingScheme(input, schemeId = null, reason = "Updated grading scheme") {
  return transaction((db) => {
    const actor = requireAdmin(db);
    check(input.name?.trim(), "Enter a grading scheme name.");
    check(
      Array.isArray(input.bands) && input.bands.length > 0,
      "Define at least one grade band.",
    );
    for (let score = 0; score <= 100; score++) {
      const matches = input.bands.filter(
        (b) =>
          b.grade &&
          Number.isInteger(Number(b.min)) &&
          Number.isInteger(Number(b.max)) &&
          Number(b.min) >= 0 &&
          Number(b.max) <= 100 &&
          Number(b.min) <= score &&
          Number(b.max) >= score,
      );
      check(
        matches.length === 1,
        "Grade bands must cover 0–100 without gaps or overlaps.",
      );
    }

    const existing = schemeId
      ? db.gradingSchemes.find((g) => g.id === schemeId)
      : null;
    const before = existing ? structuredClone(existing) : null;
    const record = {
      ...(existing || {}),
      id: existing?.id || `scheme-${uid().slice(0, 8)}`,
      name: input.name.trim(),
      passPercentage: Math.min(100, Math.max(0, Number(input.passPercentage) || 33)),
      bands: input.bands.map((b) => ({
        grade: b.grade.trim(),
        min: Number(b.min),
        max: Number(b.max),
        label: (b.label || "").trim(),
      })),
    };
    if (existing) Object.assign(existing, record);
    else db.gradingSchemes.push(record);

    audit(
      db,
      actor,
      existing ? "Updated grading scheme" : "Created grading scheme",
      "gradingSchemes",
      record.id,
      before,
      record,
      reason,
    );
    return record.id;
  });
}

export function readSharedDatabase() {
  return readDatabase();
}

export function getActorSession() {
  return sessionFor(readDatabase());
}
