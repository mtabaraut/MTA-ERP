import { change, logActivity } from "./store.js";
import { isDate, today } from "../../shared/utils/dates.js";
import { teacherId } from "../data/seed.js";

const TEACHER_EDITABLE_STATUSES = ["Pending", "In Progress", "Rejected"];
export const TASK_PRIORITIES = ["Urgent", "High", "Medium", "Low"];
export const CUSTOM_TASK_CATEGORIES = [
  "Classroom Prep",
  "Student Follow-Up",
  "Academic Planning",
  "Examination & Assessment",
  "Co-Curricular Activities",
  "Personal & Administration",
];

function validateCustomTaskInput(db, input) {
  const title = String(input?.title || "").trim();
  if (!title) throw Error("Enter a task title.");
  if (!isDate(input?.deadline)) throw Error("Select a valid deadline date.");
  const priority = TASK_PRIORITIES.includes(input?.priority)
    ? input.priority
    : "Medium";
  const department =
    String(input?.department || "").trim() || CUSTOM_TASK_CATEGORIES[0];
  const classId = input?.classId ? String(input.classId) : "";
  const linkedClass = classId
    ? db.classes.find((c) => c.id === classId)
    : null;
  if (classId && !linkedClass) {
    throw Error("Choose a valid assigned class.");
  }
  return {
    title,
    description: String(input?.description || "").trim(),
    department,
    priority,
    deadline: input.deadline,
    classId: linkedClass ? linkedClass.id : "",
    subjectId: linkedClass ? linkedClass.subjectId : "",
    completionRequirements: String(input?.completionRequirements || "").trim(),
    attachments: Array.isArray(input?.attachments) ? input.attachments : [],
  };
}

export function isTaskOverdue(task, refDate = today()) {
  return (
    Boolean(task?.deadline) &&
    task.deadline < refDate &&
    task.status !== "Completed"
  );
}

export const taskService = {
  createCustomTask(input) {
    return change((db) => {
      const clean = validateCustomTaskInput(db, input);
      const now = new Date().toISOString();
      const teacherName = db.teachers?.[0]?.name || "Meera Sharma";
      const taskId = "ctask-" + crypto.randomUUID().slice(0, 8);
      const record = {
        id: taskId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        teacherId,
        isCustom: true,
        ...clean,
        assignedBy: `${teacherName} (Self-created)`,
        assignedDate: today(),
        relatedType: clean.classId ? "class" : "personal",
        relatedId: clean.classId || "",
        status: "Pending",
        progressPercent: 0,
        teacherRemarks: "",
        completionNotes: "",
        evidenceAttachments: [],
        createdAt: now,
        updatedAt: now,
      };
      db.tasks = [record, ...(db.tasks || [])];
      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: "Custom task created by teacher",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Created custom task "${record.title}"`);
    });
  },

  updateCustomTask(taskId, input) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!task.isCustom) {
        throw Error("Management-assigned tasks cannot be edited.");
      }
      if (task.status === "Completed") {
        throw Error("Reopen this custom task before editing its details.");
      }
      const clean = validateCustomTaskInput(db, input);
      const now = new Date().toISOString();
      Object.assign(task, clean, {
        relatedType: clean.classId ? "class" : "personal",
        relatedId: clean.classId || "",
        updatedAt: now,
      });
      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: "Custom task details updated",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Updated custom task "${task.title}"`);
    });
  },

  completeCustomTask(taskId, { completionNotes, evidenceAttachments } = {}) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!task.isCustom) {
        throw Error("Management-assigned tasks must be submitted for review.");
      }
      const now = new Date().toISOString();
      task.status = "Completed";
      task.progressPercent = 100;
      task.completionNotes =
        String(completionNotes || "").trim() ||
        task.completionNotes ||
        "Completed by teacher.";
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
          text: "Custom task marked as completed",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Completed custom task "${task.title}"`);
    });
  },

  reopenCustomTask(taskId) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!task.isCustom) {
        throw Error("Only custom tasks can be reopened.");
      }
      if (task.status !== "Completed") {
        throw Error("Only completed custom tasks can be reopened.");
      }
      const now = new Date().toISOString();
      task.status = "In Progress";
      task.progressPercent = 50;
      task.updatedAt = now;
      db.taskActivity = [
        {
          id: crypto.randomUUID(),
          taskId,
          text: "Custom task reopened by teacher",
          date: now,
        },
        ...(db.taskActivity || []),
      ];
      logActivity(db, `Reopened custom task "${task.title}"`);
    });
  },

  deleteCustomTask(taskId) {
    return change((db) => {
      const task = (db.tasks || []).find((t) => t.id === taskId);
      if (!task) throw Error("Task not found.");
      if (!task.isCustom) {
        throw Error("Management-assigned tasks cannot be deleted.");
      }
      db.tasks = (db.tasks || []).filter((t) => t.id !== taskId);
      db.taskActivity = (db.taskActivity || []).filter(
        (a) => a.taskId !== taskId,
      );
      db.taskSubmissions = (db.taskSubmissions || []).filter(
        (s) => s.taskId !== taskId,
      );
      logActivity(db, `Deleted custom task "${task.title}"`);
    });
  },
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
      if (task.isCustom) {
        throw Error(
          "Custom tasks can be marked completed directly without management review.",
        );
      }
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
          teacherId,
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
