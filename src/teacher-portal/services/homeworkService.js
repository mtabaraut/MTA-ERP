import { change, logActivity } from "./store.js";
import { classInfo, roster } from "../utils/records.js";
import { isDate } from "../../shared/utils/dates.js";
export {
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
      const record = {
        ...input,
        id: old?.id || crypto.randomUUID(),
        title: input.title.trim(),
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
};
