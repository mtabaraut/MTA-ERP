import { change, logActivity } from "./store.js";
import { isDate, today } from "../../shared/utils/dates.js";
import { computeChapterStats } from "../utils/syllabusUtils.js";

const VALID_TOPIC_STATUSES = ["Not Started", "In Progress", "Completed"];

export const syllabusService = {
  updateTopic(topicId, updates) {
    return change((db) => {
      const topic = (db.syllabusTopics || []).find((t) => t.id === topicId);
      if (!topic) throw Error("This syllabus topic could not be found.");

      const nextStatus = updates.status ?? topic.status;
      if (!VALID_TOPIC_STATUSES.includes(nextStatus)) {
        throw Error("Choose a valid topic completion status.");
      }

      let nextTaughtDate =
        updates.taughtDate !== undefined ? updates.taughtDate : topic.taughtDate;
      if (nextStatus === "Completed") {
        nextTaughtDate = nextTaughtDate || today();
        if (!isDate(nextTaughtDate) || nextTaughtDate > today()) {
          throw Error("Choose a valid taught date up to today.");
        }
      } else if (nextTaughtDate && (!isDate(nextTaughtDate) || nextTaughtDate > today())) {
        throw Error("Choose a valid taught date up to today.");
      }

      const previousStatus = topic.status;
      topic.status = nextStatus;
      topic.taughtDate = nextStatus === "Not Started" ? null : nextTaughtDate;
      if (updates.remarks !== undefined) {
        topic.remarks = String(updates.remarks).trim();
      }
      if (updates.delayReason !== undefined) {
        topic.delayReason = String(updates.delayReason).trim();
      }
      if (updates.resources !== undefined) {
        topic.resources = Array.isArray(updates.resources)
          ? updates.resources
          : [];
      }
      topic.updatedAt = new Date().toISOString();

      const chapter = (db.syllabusChapters || []).find(
        (ch) => ch.id === topic.chapterId,
      );
      if (chapter) {
        const chTopics = db.syllabusTopics.filter(
          (t) => t.chapterId === chapter.id,
        );
        const stats = computeChapterStats(chTopics, chapter);
        chapter.status = stats.status;
        chapter.actualCompletionDate = stats.actualCompletionDate;
      }

      const syllabus = (db.syllabi || []).find(
        (s) => s.id === topic.syllabusId,
      );
      if (syllabus) syllabus.updatedAt = new Date().toISOString();

      db.syllabusProgress = db.syllabusProgress || [];
      db.syllabusProgress.unshift({
        id: crypto.randomUUID(),
        syllabusId: topic.syllabusId,
        chapterId: topic.chapterId,
        topicId: topic.id,
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        teacherId: topic.teacherId,
        previousStatus,
        newStatus: nextStatus,
        taughtDate: topic.taughtDate,
        remarks: topic.remarks,
        delayReason: topic.delayReason,
        updatedAt: new Date().toISOString(),
      });
      db.syllabusProgress = db.syllabusProgress.slice(0, 120);

      logActivity(
        db,
        `Syllabus topic "${topic.title}" marked ${nextStatus}`,
      );
    });
  },

  updateChapterResources(chapterId, { remarks, resources }) {
    return change((db) => {
      const chapter = (db.syllabusChapters || []).find(
        (ch) => ch.id === chapterId,
      );
      if (!chapter) throw Error("This chapter could not be found.");
      if (remarks !== undefined) chapter.remarks = String(remarks).trim();
      if (resources !== undefined) {
        chapter.resources = Array.isArray(resources) ? resources : [];
      }
      logActivity(db, `Updated resources for ${chapter.title}`);
    });
  },
};
