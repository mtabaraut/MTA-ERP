import { change, logActivity } from "./store.js";
import { today } from "../../shared/utils/dates.js";

const TEACHER_EDITABLE_STATUSES = ["Pending", "In Progress", "Rejected"];

export function isTaskOverdue(task, refDate = today()) {
  return (
    Boolean(task?.deadline) &&
    task.deadline < refDate &&
    task.status !== "Completed"
  );
}

export const taskService = {
  startTask(taskId) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (task.status !== "Pending") {
        throw Error("Only pending tasks can be started.");
      }
      const now = new Date().toISOString();
      task.status = "In Progress";
      task.progressPercent = Math.max(15, task.progressPercent || 0);
      task.updatedAt = now;
      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: "Task started by teacher",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Started task "${task.title}"`);
    });
  },

  updateProgress(taskId, { progressPercent, teacherRemarks, evidenceAttachments }) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!TEACHER_EDITABLE_STATUSES.includes(task.status)) {
        throw Error("Submitted or completed tasks cannot be edited directly.");
      }
      const pct = Number(progressPercent ?? task.progressPercent ?? 0);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        throw Error("Progress percentage must be between 0 and 100.");
      }
      const now = new Date().toISOString();
      if (task.status === "Pending" && pct > 0) task.status = "In Progress";
      task.progressPercent = Math.round(pct);
      if (teacherRemarks !== undefined) {
        task.teacherRemarks = String(teacherRemarks).trim();
      }
      if (evidenceAttachments !== undefined) {
        task.evidenceAttachments = Array.isArray(evidenceAttachments)
          ? evidenceAttachments
          : [];
      }
      task.updatedAt = now;
      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: `Progress updated to ${task.progressPercent}%`,
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Updated progress for "${task.title}"`);
    });
  },

  submitWork(taskId, { completionNotes, evidenceAttachments }) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!TEACHER_EDITABLE_STATUSES.includes(task.status)) {
        throw Error("This task has already been submitted or completed.");
      }
      if (!completionNotes?.trim()) {
        throw Error("Enter completion notes before submitting for review.");
      }
      const now = new Date().toISOString();
      const wasRejected = task.status === "Rejected";
      task.status = "Submitted";
      task.progressPercent = 100;
      task.completionNotes = completionNotes.trim();
      if (evidenceAttachments !== undefined) {
        task.evidenceAttachments = Array.isArray(evidenceAttachments)
          ? evidenceAttachments
          : [];
      }
      task.updatedAt = now;

      db.taskSubmissions = [
        {
          id: crypto.randomUUID(),
          taskId,
          teacherId: db.teachers[0].id,
          academicSessionId: db.sessionId,
          completionNotes: task.completionNotes,
          attachments: task.evidenceAttachments,
          submittedAt: now,
        },
        ...(db.taskSubmissions || []),
      ];

      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: wasRejected
            ? "Resubmitted task work for coordinator review"
            : "Submitted task completion for review",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Submitted task "${task.title}" for review`);
    });
  },
};
