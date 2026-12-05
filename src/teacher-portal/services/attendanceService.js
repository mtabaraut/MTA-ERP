import { change, logActivity } from "./store.js";
import { isDate, today } from "../../shared/utils/dates.js";
import { roster, classInfo, statuses } from "../utils/records.js";

export const attendanceService = {
  save(classId, date, marks, submit) {
    return change((db) => {
      const c = classInfo(db, classId);
      if (!c || !isDate(date) || date > today())
        throw Error("Select an assigned class and a date up to today.");
      const id = classId + "_" + date,
        previous = db.attendance.find((r) => r.id === id);
      const approval = db.attendanceCorrectionRequests.find(
        (r) => r.recordId === id && r.status === "Approved",
      );
      if (previous?.status === "Submitted" && !approval)
        throw Error("This register has already been submitted.");
      const students = roster(db, classId);
      const clean = Object.fromEntries(
        students
          .filter((s) => statuses.includes(marks[s.id]))
          .map((s) => [s.id, marks[s.id]]),
      );
      if (submit && Object.keys(clean).length !== students.length)
        throw Error("Mark every student before submitting.");
      if (previous?.status === "Submitted" && !submit)
        throw Error("Submit the corrected register to finalise this change.");
      const record = {
        id,
        classId,
        date,
        teacherId: db.teachers[0].id,
        sessionId: db.sessionId,
        marks: {...(previous?.marks||{}),...clean},
        status: submit ? "Submitted" : "Draft",
      };
      db.attendance = db.attendance.filter((r) => r.id !== id).concat(record);
      if (submit && approval) approval.status = "Applied";
      logActivity(
        db,
        c.label + " attendance " + (submit ? "submitted" : "saved as draft"),
      );
    });
  },
  request(recordId, reason) {
    return change((db) => {
      if (
        !db.attendance.some(
          (r) => r.id === recordId && r.status === "Submitted",
        ) ||
        !reason.trim()
      )
        throw Error("Enter a reason for the correction.");
      if (
        db.attendanceCorrectionRequests.some(
          (r) =>
            r.recordId === recordId &&
            ["Pending", "Approved"].includes(r.status),
        )
      )
        throw Error("A correction is already being reviewed.");
      db.attendanceCorrectionRequests.push({
        id: crypto.randomUUID(),
        recordId,
        reason: reason.trim(),
        status: "Pending",
        teacherId: db.teachers[0].id,
        sessionId: db.sessionId,
        date: today(),
      });
      logActivity(db, "Attendance correction requested");
    });
  },
};
