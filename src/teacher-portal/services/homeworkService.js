import { change, logActivity } from "./store.js";
import { classInfo, roster } from "../utils/records.js";
import { isDate, today } from "../../shared/utils/dates.js";
import { normalizeGoogleDriveLink } from "../../shared/utils/validation.js";
export {
  downloadStoredFile,
  fileMetadata,
  getPreview,
  uploadFile,
  uploadFiles,
  uploadImage,
} from "../../shared/services/fileService.js";

export const homeworkService = {
  save(input, state) {
    return change((db) => {
      const old = db.homework.find((h) => h.id === input.id),
        c = classInfo(db, input.classId);
      if (
        !c ||
        !db.teacherAssignments.some(a=>a.classId===input.classId && a.subjectId===input.subjectId) ||
        !input.title.trim() ||
        !input.description.trim() ||
        !input.instructions.trim()
      )
        throw Error(
          "Complete the title, class, subject, description and instructions.",
        );
      if (
        !isDate(input.assigned) ||
        !isDate(input.due) ||
        input.due < input.assigned
      )
        throw Error("The deadline must be on or after the assigned date.");
      if (
        input.maxMarks !== "" &&
        (!Number.isFinite(Number(input.maxMarks)) ||
          Number(input.maxMarks) <= 0)
      )
        throw Error("Maximum marks must be positive.");
      if (
        old?.state === "Archived" ||
        (old?.state === "Published" &&
          (state !== "Published" || old.classId !== input.classId))
      )
        throw Error("Published work stays with its original class.");
      if (input.id && !old) throw Error("This assignment no longer exists.");
      if (!["Draft", "Published"].includes(state))
        throw Error("Choose a valid assignment status.");
      const driveLink = normalizeGoogleDriveLink(input.driveLink);
      const record = {
        ...input,
        id: old?.id || input.draftId || crypto.randomUUID(),
        title: input.title.trim(),
        driveLink,
        state,
        teacherId: db.teachers[0].id,
        sessionId: db.sessionId,
        updated: new Date().toISOString(),
      };
      db.homework = [record, ...db.homework.filter((h) => h.id !== record.id)];
      logActivity(
        db,
        record.title +
          " " +
          (old
            ? "updated"
            : state === "Draft"
              ? "saved as draft"
              : "published"),
      );
    });
  },
  remove(id) {
    return change((db) => {
      const h = db.homework.find((h) => h.id === id);
      if (!h || h.state === "Archived")
        throw Error("This assignment is unavailable.");
      if (h.state === "Draft")
        db.homework = db.homework.filter((h) => h.id !== id);
      else h.state = "Archived";
      logActivity(
        db,
        h.title + " " + (h.state === "Archived" ? "archived" : "deleted"),
      );
    });
  },
  track(id, studentId, submitted, remarks) {
    return change((db) => {
      const h = db.homework.find((h) => h.id === id);
      if (
        h?.state !== "Published" ||
        !roster(db, h.classId).some((s) => s.id === studentId)
      )
        throw Error("Choose a student in a published assignment.");
      const key = id + "_" + studentId;
      db.homeworkSubmissions = db.homeworkSubmissions
        .filter((s) => s.id !== key)
        .concat({
          id: key,
          homeworkId: id,
          studentId,
          submitted,
          remarks: remarks.trim(),
          sessionId: db.sessionId,
        });
      logActivity(db, "Submission record updated for " + h.title);
    });
  },
  evaluateSubmission(
    homeworkId,
    studentId,
    { status = "Evaluated", marksObtained = "", feedback = "", resubmissionAllowed = false } = {},
  ) {
    return change((db) => {
      const h = db.homework.find((x) => x.id === homeworkId);
      if (
        h?.state !== "Published" ||
        !roster(db, h.classId).some((s) => s.id === studentId)
      ) {
        throw Error("Choose an eligible student in a published assignment.");
      }
      if (!["Evaluated", "Returned for Correction", "Under Review"].includes(status)) {
        throw Error("Choose a valid evaluation status.");
      }
      let cleanMarks = null;
      if (marksObtained !== "" && marksObtained !== null && marksObtained !== undefined) {
        const n = Number(marksObtained);
        const cap = Number(h.maxMarks) || 100;
        if (!Number.isFinite(n) || n < 0 || n > cap) {
          throw Error(`Marks must be between 0 and ${cap}.`);
        }
        cleanMarks = n;
      }
      const cleanFeedback = String(feedback || "").trim();
      if (status === "Returned for Correction" && !cleanFeedback) {
        throw Error("Add written feedback when returning an assignment for correction.");
      }

      const now = new Date().toISOString();
      db.assignmentSubmissions ??= [];
      db.assignmentEvaluations ??= [];
      const subId = `asub-${homeworkId}__${studentId}`;
      let sub = db.assignmentSubmissions.find((s) => s.id === subId);
      if (!sub) {
        sub = {
          id: subId,
          assignmentId: homeworkId,
          studentId,
          sessionId: h.sessionId || db.sessionId,
          classId: h.classId,
          submissionText: "",
          attachments: [],
          studentRemarks: "",
          status,
          submittedAt: now,
          updatedAt: now,
          version: 1,
          isLate: false,
          evaluationId: "",
        };
        db.assignmentSubmissions.unshift(sub);
      } else {
        sub.status = status;
        sub.updatedAt = now;
      }

      const evalId = sub.evaluationId || `aeval-${subId}`;
      const evalRec = {
        id: evalId,
        submissionId: subId,
        assignmentId: homeworkId,
        studentId,
        teacherId: db.teachers[0]?.id || h.teacherId,
        marksObtained: cleanMarks,
        maxMarks: h.maxMarks || null,
        feedback: cleanFeedback,
        status,
        evaluatedAt: now,
        resubmissionAllowed: Boolean(resubmissionAllowed || status === "Returned for Correction"),
      };
      sub.evaluationId = evalId;
      db.assignmentEvaluations = [
        evalRec,
        ...db.assignmentEvaluations.filter((e) => e.id !== evalId),
      ];

      // Mirror cleanly to legacy homeworkSubmissions
      const key = `${homeworkId}_${studentId}`;
      db.homeworkSubmissions = [
        {
          id: key,
          homeworkId,
          studentId,
          submitted: status !== "Returned for Correction",
          remarks: cleanFeedback,
          sessionId: h.sessionId || db.sessionId,
        },
        ...db.homeworkSubmissions.filter((s) => s.id !== key),
      ];

      // Notify student inside Student Portal
      db.notifications ??= [];
      db.notifications.unshift({
        id: `notif-eval-${subId}-${Date.now()}`,
        studentId,
        sessionId: h.sessionId || db.sessionId,
        category: "Assignments",
        title:
          status === "Returned for Correction"
            ? `Returned for correction: ${h.title}`
            : `Assignment evaluated: ${h.title}`,
        body:
          cleanFeedback ||
          (cleanMarks != null ? `Marks: ${cleanMarks}/${h.maxMarks || 100}` : status),
        link: `/student/assignments/${h.id}`,
        date: today(),
        read: false,
        archived: false,
      });

      logActivity(db, `Evaluated submission (${status}) for ${h.title}`);
    });
  },
  publishLearningResource(input) {
    return change((db) => {
      const c = classInfo(db, input.classId);
      if (
        !c ||
        !db.teacherAssignments.some(
          (a) => a.classId === input.classId && a.subjectId === input.subjectId,
        ) ||
        !input.title?.trim()
      ) {
        throw Error("Choose an assigned class, subject and resource title.");
      }
      db.learningResources ??= [];
      const row = {
        id: `lres-${crypto.randomUUID().slice(0, 8)}`,
        title: input.title.trim(),
        description: String(input.description || "").trim(),
        classId: input.classId,
        subjectId: input.subjectId,
        teacherId: db.teachers[0]?.id,
        sessionId: db.sessionId,
        chapterName: String(input.chapterName || "General").trim(),
        resourceType: input.resourceType || "Revision Notes",
        fileName: input.file?.name || input.fileName || "",
        fileSize: input.file?.size || 0,
        storageKey: input.file?.storageKey || "",
        secureUrl: input.file?.secureUrl || "",
        externalUrl: String(input.externalUrl || "").trim(),
        publishedDate: today(),
        status: "Published",
      };
      db.learningResources.unshift(row);
      logActivity(db, `Shared study resource: ${row.title}`);
      return row;
    });
  },
};
