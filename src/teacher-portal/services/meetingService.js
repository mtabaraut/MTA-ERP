import { change, logActivity } from "./store.js";
import { isDate } from "../../shared/utils/dates.js";
import { getAuthorisedGuardians } from "./communicationService.js";
import { teacherId } from "../data/seed.js";

export const meetingService = {
  createMeeting({
    studentId,
    title,
    meetingDate,
    startTime = "10:00",
    endTime = "10:20",
    location = "Assigned Classroom",
    discussionTopics = "",
  }) {
    return change((db) => {
      const guardian = getAuthorisedGuardians(db).find(
        (g) => g.studentId === studentId,
      );
      if (!guardian) {
        throw Error("Choose a student from your assigned classes.");
      }
      if (!title?.trim() || !isDate(meetingDate)) {
        throw Error("Enter a meeting title and valid date.");
      }

      const record = {
        id: "ptm-" + crypto.randomUUID(),
        teacherId,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        studentId: guardian.studentId,
        classId: guardian.classId,
        guardianName: guardian.guardianName,
        title: title.trim(),
        meetingDate,
        startTime,
        endTime,
        location: location.trim(),
        status: "Scheduled",
        discussionTopics: discussionTopics.trim(),
        meetingNotes: "",
        actionItems: "",
        followUpDate: "",
        createdAt: new Date().toISOString(),
      };
      db.parentTeacherMeetings = [
        record,
        ...(db.parentTeacherMeetings || []),
      ];
      logActivity(
        db,
        `Scheduled PTM "${record.title}" with ${guardian.guardianName}`,
      );
    });
  },

  updateMeetingNotes(
    meetingId,
    { discussionTopics, meetingNotes, actionItems, followUpDate, status },
  ) {
    return change((db) => {
      const meeting = (db.parentTeacherMeetings || []).find(
        (m) => m.id === meetingId,
      );
      if (!meeting) throw Error("Meeting record not found.");
      if (followUpDate && !isDate(followUpDate)) {
        throw Error("Choose a valid follow-up date.");
      }
      if (discussionTopics !== undefined) {
        meeting.discussionTopics = discussionTopics.trim();
      }
      if (meetingNotes !== undefined) {
        meeting.meetingNotes = meetingNotes.trim();
      }
      if (actionItems !== undefined) {
        meeting.actionItems = actionItems.trim();
      }
      if (followUpDate !== undefined) {
        meeting.followUpDate = followUpDate;
      }
      if (status && ["Scheduled", "Completed"].includes(status)) {
        meeting.status = status;
      }
      logActivity(db, `Updated PTM notes for "${meeting.title}"`);
    });
  },
};
