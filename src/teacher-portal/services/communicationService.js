import { change, logActivity } from "./store.js";
import { classInfo } from "../utils/records.js";
import { teacherId } from "../data/seed.js";

export function getAuthorisedGuardians(db) {
  const assignedClassIds = new Set(db.classes.map((c) => c.id));
  const studentMap = new Map(
    db.students
      .filter((s) => assignedClassIds.has(s.classId))
      .map((s) => [s.id, s]),
  );
  return (db.guardianRelationships || [])
    .filter((gr) => studentMap.has(gr.studentId))
    .map((gr) => {
      const student = studentMap.get(gr.studentId);
      return {
        ...gr,
        student,
        classInfo: classInfo(db, student.classId),
      };
    });
}

export const communicationService = {
  openOrCreateConversation({ studentId, subject }) {
    return change((db) => {
      const guardian = getAuthorisedGuardians(db).find(
        (g) => g.studentId === studentId,
      );
      if (!guardian) {
        throw Error(
          "Teachers may only message guardians of students in their assigned classes.",
        );
      }
      if (!subject?.trim()) {
        throw Error("Enter a subject for this parent conversation.");
      }
      const existing = (db.conversations || []).find(
        (c) =>
          c.studentId === studentId &&
          !c.archived &&
          c.subject.toLowerCase() === subject.trim().toLowerCase(),
      );
      if (existing) {
        existing.unreadCount = 0;
        return;
      }

      const now = new Date().toISOString();
      const conv = {
        id: "conv-" + crypto.randomUUID(),
        teacherId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        studentId: guardian.studentId,
        classId: guardian.classId,
        guardianId: guardian.id,
        guardianName: guardian.guardianName,
        subject: subject.trim(),
        status: "Active",
        unreadCount: 0,
        archived: false,
        draftText: "",
        lastMessage: "Draft conversation started",
        lastMessageAt: now,
        isSimulated: true,
      };
      db.conversations = [conv, ...(db.conversations || [])];
      logActivity(
        db,
        `Opened simulated parent conversation for ${guardian.student.name}`,
      );
    });
  },

  saveDraft(conversationId, draftText) {
    return change((db) => {
      const conv = (db.conversations || []).find(
        (c) => c.id === conversationId,
      );
      if (!conv) throw Error("Conversation not found.");
      conv.draftText = String(draftText || "");
    });
  },

  sendMessage(conversationId, { text, attachments = [] }) {
    return change((db) => {
      const conv = (db.conversations || []).find(
        (c) => c.id === conversationId,
      );
      if (!conv) throw Error("Conversation not found.");
      const authorised = getAuthorisedGuardians(db).some(
        (g) => g.studentId === conv.studentId,
      );
      if (!authorised) {
        throw Error("Not authorised to communicate for this student.");
      }
      if (!text?.trim()) {
        throw Error("Enter a message before saving to conversation.");
      }

      const now = new Date().toISOString();
      const msg = {
        id: "msg-" + crypto.randomUUID(),
        conversationId,
        senderRole: "teacher",
        senderName: db.teachers[0]?.name || "Teacher",
        text: text.trim(),
        attachments: Array.isArray(attachments) ? attachments : [],
        sentAt: now,
        isSimulated: true,
      };
      db.messages = [...(db.messages || []), msg];
      conv.lastMessage = msg.text;
      conv.lastMessageAt = now;
      conv.draftText = "";
      conv.unreadCount = 0;
      logActivity(
        db,
        `Recorded simulated message in conversation with ${conv.guardianName}`,
      );
    });
  },

  markRead(conversationId) {
    return change((db) => {
      const conv = (db.conversations || []).find(
        (c) => c.id === conversationId,
      );
      if (conv) conv.unreadCount = 0;
    });
  },

  archiveConversation(conversationId, archived = true) {
    return change((db) => {
      const conv = (db.conversations || []).find(
        (c) => c.id === conversationId,
      );
      if (!conv) throw Error("Conversation not found.");
      conv.archived = Boolean(archived);
      conv.status = archived ? "Archived" : "Active";
      if (archived) conv.unreadCount = 0;
      logActivity(
        db,
        `${archived ? "Archived" : "Restored"} conversation with ${conv.guardianName}`,
      );
    });
  },
};
