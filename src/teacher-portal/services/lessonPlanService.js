import { change, logActivity } from "./store.js";
import { isDate, today } from "../../shared/utils/dates.js";
export const lessonPlanService = {
  submit(input, id) {
    return change((view) => {
      const assignment = view.teacherAssignments.find(
        (a) => a.id === input.assignment,
      );
      if (
        !assignment ||
        !input.title?.trim() ||
        !input.content?.trim() ||
        !isDate(input.date)
      )
        throw Error("Complete the lesson details.");
      const old = id && view.lessonPlans.find((r) => r.id === id);
      if (
        id &&
        (!old ||
          !["Draft", "Rejected", "Changes Requested"].includes(old.status))
      )
        throw Error("This lesson plan is locked.");
      const row = {
        id: id || crypto.randomUUID(),
        teacherId: view.teacherId,
        sessionId: view.sessionId,
        classId: assignment.classId,
        subjectId: assignment.subjectId,
        assignment: assignment.id,
        title: input.title.trim(),
        content: input.content.trim(),
        date: input.date,
        status: "Submitted",
        submittedAt: new Date().toISOString(),
      };
      if (old) Object.assign(old, row);
      else view.lessonPlans.unshift(row);
      logActivity(view, "Submitted lesson plan " + row.title);
    });
  },
  conduct(id) {
    return change((view) => {
      const plan = view.lessonPlans.find((r) => r.id === id);
      if (plan?.status !== "Approved" || plan.date > today())
        throw Error("Choose an approved plan on or before today.");
      plan.status = "Conducted";
      plan.conductedAt = new Date().toISOString();
      logActivity(view, "Conducted lesson " + plan.title);
    });
  },
};
