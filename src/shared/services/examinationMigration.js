import {
  DEFAULT_EXAMINATION_SETTINGS,
  evaluateStudentMark,
  resolveGradingScheme,
} from "../utils/examinationUtils.js";

function mapLegacySubmissionStatus(status, hasAnyMarks) {
  if (status === "Approved") return "Approved";
  if (status === "Locked") return "Locked";
  if (status === "Submitted" || status === "Under Review") return "Submitted";
  if (status === "Correction Requested" || status === "Returned for Correction") {
    return "Returned for Correction";
  }
  return hasAnyMarks ? "In Progress" : "Not Started";
}

function normalizeExamLifecycleStatus(status) {
  if (!status || status === "Upcoming" || status === "Scheduled") {
    return "Published";
  }
  return status;
}

/**
 * Idempotently upgrades existing examination records (schema 1/2) into the
 * shared multi-class, subject-responsibility examination architecture without
 * deleting historical examinations, marks, or correction history.
 */
export function ensureExaminationSchema(db) {
  if (!db) return db;

  db.examinationClasses ??= [];
  db.examinationSubjects ??= [];
  db.examinationResponsibilities ??= [];
  db.examinationStudentRoster ??= [];
  db.marksRevisionHistory ??= [];
  db.examinationResults ??= [];
  db.resultVersions ??= [];
  db.assessmentComponents ??= [];
  db.studentMarks ??= [];
  db.marksSubmissions ??= [];
  db.marksCorrectionRequests ??= [];

  db.examinationSettings = {
    ...DEFAULT_EXAMINATION_SETTINGS,
    ...(db.examinationSettings || {}),
    examTypes:
      Array.isArray(db.examinationSettings?.examTypes) &&
      db.examinationSettings.examTypes.length
        ? db.examinationSettings.examTypes
        : [...DEFAULT_EXAMINATION_SETTINGS.examTypes],
  };

  for (const exam of db.examinations || []) {
    const sessionId = exam.academicSessionId || exam.sessionId || db.sessionId;
    exam.academicSessionId = sessionId;
    exam.sessionId = sessionId;
    exam.startDate ||= exam.examDate;
    exam.endDate ||= exam.examDate || exam.startDate;
    exam.examDate ||= exam.startDate;
    exam.marksEntryOpenDate ||=
      exam.createdAt?.slice(0, 10) || exam.startDate || exam.examDate;
    exam.marksEntryDeadline ||= exam.endDate || exam.examDate;
    exam.status = normalizeExamLifecycleStatus(exam.status);
    exam.resultStatus ||= exam.publishedAt ? "Published" : "Not Generated";
    exam.rankingEnabled ??= false;
    exam.tieHandling ||= "competition";
    exam.passingCriteria ||= "subject-and-overall";
    exam.allowDecimals ??= false;

    const scheme = resolveGradingScheme(db, exam.gradingSchemeId);
    if (!exam.gradingSchemeId && scheme?.id) {
      exam.gradingSchemeId = scheme.id;
    }

    // Migrate legacy single-class / single-subject exams
    if (exam.classId) {
      const cls = (db.classes || []).find((c) => c.id === exam.classId);
      const sectionId = exam.sectionId || cls?.sectionId || "";
      const ecId = `${exam.id}__${exam.classId}`;
      if (
        !db.examinationClasses.some(
          (ec) => ec.examId === exam.id && ec.classId === exam.classId,
        )
      ) {
        db.examinationClasses.push({
          id: ecId,
          examId: exam.id,
          academicSessionId: sessionId,
          sessionId,
          classId: exam.classId,
          sectionId,
        });
      }

      if (exam.subjectId) {
        const subj = (db.subjects || []).find((s) => s.id === exam.subjectId);
        let es = db.examinationSubjects.find(
          (x) =>
            x.examId === exam.id &&
            x.classId === exam.classId &&
            x.subjectId === exam.subjectId,
        );
        const rawComps = db.assessmentComponents.filter(
          (c) =>
            c.examId === exam.id &&
            (!c.classId || c.classId === exam.classId) &&
            (!c.subjectId || c.subjectId === exam.subjectId),
        );
        const maxMarks = rawComps.length
          ? rawComps.reduce((n, c) => n + Number(c.maxMarks || 0), 0)
          : Number(exam.maxMarks || 100);
        const passingMarks =
          exam.passingMarks != null
            ? Number(exam.passingMarks)
            : Math.round(maxMarks * ((scheme?.passPercentage ?? 33) / 100));

        if (!es) {
          es = {
            id: `${exam.id}__${exam.classId}__${exam.subjectId}`,
            examId: exam.id,
            academicSessionId: sessionId,
            sessionId,
            classId: exam.classId,
            sectionId,
            subjectId: exam.subjectId,
            maxMarks,
            passingMarks,
            examDate: exam.examDate,
            marksEntryDeadline: exam.marksEntryDeadline,
            optional: Boolean(subj?.optional),
            hasComponents:
              rawComps.length > 1 ||
              (rawComps.length === 1 && !rawComps[0].isDefaultTotal),
            order: 1,
          };
          db.examinationSubjects.push(es);
        }

        for (const comp of rawComps) {
          comp.examSubjectId ||= es.id;
          comp.classId ||= exam.classId;
          comp.subjectId ||= exam.subjectId;
          comp.academicSessionId ||= sessionId;
          comp.sessionId ||= sessionId;
        }

        const respId = `resp-${exam.id}__${exam.classId}__${exam.subjectId}`;
        let resp = db.examinationResponsibilities.find(
          (r) =>
            r.examId === exam.id &&
            r.classId === exam.classId &&
            r.subjectId === exam.subjectId,
        );
        const legacySub = db.marksSubmissions.find(
          (s) =>
            s.examId === exam.id &&
            (!s.classId || s.classId === exam.classId) &&
            (!s.subjectId || s.subjectId === exam.subjectId),
        );
        const existingMarks = db.studentMarks.filter(
          (m) =>
            m.examId === exam.id &&
            (!m.classId || m.classId === exam.classId) &&
            (!m.subjectId || m.subjectId === exam.subjectId),
        );

        if (!resp) {
          const assignment = (db.teacherAssignments || []).find(
            (a) =>
              a.classId === exam.classId &&
              a.subjectId === exam.subjectId &&
              a.status !== "Archived",
          );
          const responsibleTeacherId =
            legacySub?.teacherId ||
            exam.teacherId ||
            assignment?.teacherId ||
            "";
          const status = mapLegacySubmissionStatus(
            legacySub?.status,
            existingMarks.length > 0,
          );
          resp = {
            id: respId,
            examId: exam.id,
            examSubjectId: es.id,
            academicSessionId: sessionId,
            sessionId,
            classId: exam.classId,
            sectionId,
            subjectId: exam.subjectId,
            responsibleTeacherId,
            teacherId: responsibleTeacherId,
            assignedByAdmin: false,
            deadline: es.marksEntryDeadline || exam.marksEntryDeadline,
            status,
            submittedAt: legacySub?.submittedAt || null,
            submittedByUserId: legacySub?.submittedAt ? responsibleTeacherId : null,
            submittedByRole: legacySub?.submittedAt ? "teacher" : null,
            approvedAt:
              status === "Approved" || status === "Locked"
                ? legacySub?.updatedAt || exam.updatedAt
                : null,
            approvedByUserId:
              status === "Approved" || status === "Locked"
                ? legacySub?.reviewedBy || "super-admin"
                : null,
            lockedAt: status === "Locked" ? exam.finalisedAt || exam.updatedAt : null,
            reviewRemarks: legacySub?.feedback || "",
            lastReminderAt: null,
            lastUpdatedAt:
              legacySub?.updatedAt || exam.updatedAt || exam.createdAt,
            createdAt: exam.createdAt || new Date().toISOString(),
          };
          db.examinationResponsibilities.push(resp);
        }

        if (legacySub) {
          legacySub.responsibilityId ||= resp.id;
        }

        // Populate eligible roster for published/non-draft exams
        if (exam.status !== "Draft") {
          const hasRosterForClass = db.examinationStudentRoster.some(
            (r) => r.examId === exam.id && r.classId === exam.classId,
          );
          if (!hasRosterForClass) {
            const classStudents = (db.students || []).filter(
              (s) => s.classId === exam.classId && s.status !== "Archived",
            );
            const seenStudentIds = new Set();
            for (const s of classStudents) {
              seenStudentIds.add(s.id);
              db.examinationStudentRoster.push({
                id: `roster-${exam.id}__${exam.classId}__${s.id}`,
                examId: exam.id,
                academicSessionId: sessionId,
                sessionId,
                classId: exam.classId,
                sectionId,
                studentId: s.id,
                roll: s.roll,
                studentName: s.name,
                admission: s.admission,
                electiveIds: s.electiveIds || [],
                status: "Eligible",
                addedAt: exam.createdAt || new Date().toISOString(),
                updatedAt: exam.updatedAt || new Date().toISOString(),
              });
            }
            for (const m of existingMarks) {
              if (seenStudentIds.has(m.studentId)) continue;
              seenStudentIds.add(m.studentId);
              const stu = (db.students || []).find((s) => s.id === m.studentId);
              db.examinationStudentRoster.push({
                id: `roster-${exam.id}__${exam.classId}__${m.studentId}`,
                examId: exam.id,
                academicSessionId: sessionId,
                sessionId,
                classId: exam.classId,
                sectionId,
                studentId: m.studentId,
                roll: stu?.roll || 0,
                studentName: stu?.name || "Student",
                admission: stu?.admission || "",
                electiveIds: stu?.electiveIds || [],
                status: "Eligible",
                addedAt: exam.createdAt || new Date().toISOString(),
                updatedAt: exam.updatedAt || new Date().toISOString(),
              });
            }
          }
        }

        // Enrich existing marks records
        for (const m of existingMarks) {
          m.responsibilityId ||= resp.id;
          m.classId ||= exam.classId;
          m.sectionId ||= sectionId;
          m.subjectId ||= exam.subjectId;
          m.academicSessionId ||= sessionId;
          m.sessionId ||= sessionId;
          m.maxMarks ??= es.maxMarks;
          m.absent ??= m.examStatus === "Absent";
          if (m.totalMarks === undefined) {
            const ev = evaluateStudentMark({
              exam,
              examSubject: es,
              components: rawComps,
              markRecord: m,
              scheme,
            });
            m.totalMarks = ev.total;
          }
          m.enteredByUserId ||= m.teacherId || resp.responsibleTeacherId || "";
          m.enteredByRole ||= "teacher";
          m.lastModifiedByUserId ||= m.enteredByUserId;
          m.lastModifiedByRole ||= m.enteredByRole;
        }
      }
    }
  }

  db.examinationSchema = 1;
  return db;
}
