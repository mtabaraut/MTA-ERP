import { change, logActivity } from "./store.js";
import { dayOffset, today, weekday } from "../../shared/utils/dates.js";
import { homeworkStatus } from "../utils/records.js";
import { topicIsDelayed } from "../utils/syllabusUtils.js";

/**
 * Computes deterministic derived in-app notifications from current records
 * using stable IDs so duplicates are never created and existing read/archived
 * flags are preserved.
 */
export function buildDerivedNotifications(db) {
  const date = today();
  const existingMap = new Map(
    (db.notifications || []).map((n) => [n.id, n]),
  );
  const derived = [];

  const add = (id, type, title, body, link, notifDate = date) => {
    if (db.teacherId && db.teacherId !== "teacher-meera") id = db.teacherId + "-" + id;
    const prev = existingMap.get(id);
    derived.push({
      id,
      teacherId: db.teachers[0].id,
      sessionId: db.sessionId,
      type,
      title,
      body,
      link,
      date: prev?.date || notifDate,
      read: prev?.read ?? false,
      archived: prev?.archived ?? false,
    });
  };

  // Pending attendance for today on school days
  if (weekday(date) !== 0) {
    const pendingClasses = db.classes.filter(
      (c) =>
        !db.attendance.some(
          (r) =>
            r.classId === c.id && r.date === date && r.status === "Submitted",
        ),
    );
    if (pendingClasses.length > 0) {
      add(
        `notif-att-${date}`,
        "Attendance",
        `${pendingClasses.length} class registers pending today`,
        `Mark and submit today's student attendance for remaining assigned sections.`,
        "/teacher/attendance",
        date,
      );
    }
  }

  // Upcoming homework deadlines (next 3 days)
  (db.homework || [])
    .filter(
      (h) =>
        homeworkStatus(db, h) === "Active" &&
        h.due >= date &&
        h.due <= dayOffset(3, date),
    )
    .forEach((h) => {
      add(
        `notif-hw-${h.id}`,
        "Homework",
        `Deadline approaching: ${h.title}`,
        `Assignment due on ${h.due}. Review student submission tracking.`,
        `/teacher/homework/${h.id}`,
        date,
      );
    });

  // Syllabus delays
  const delayedTopics = (db.syllabusTopics || []).filter((t) =>
    topicIsDelayed(t, date),
  );
  if (delayedTopics.length > 0) {
    const first = delayedTopics[0];
    add(
      `notif-syl-delays-${first.syllabusId}`,
      "Syllabus",
      `${delayedTopics.length} syllabus topics behind schedule`,
      `Review delayed topics such as "${first.title}" and record teaching progress.`,
      `/teacher/syllabus/${first.syllabusId}`,
      date,
    );
  }

  // Marks submission deadlines & correction requests
  (db.examinations || []).forEach((exam) => {
    const sub = (db.marksSubmissions || []).find((s) => s.examId === exam.id);
    if (sub?.status === "Correction Requested") {
      add(
        `notif-marks-corr-${exam.id}`,
        "Examination",
        `Marks correction requested: ${exam.name}`,
        sub.feedback || "Review flagged marks and resubmit for verification.",
        `/teacher/examinations/${exam.id}/marks`,
        date,
      );
    } else if (
      (!sub || sub.status === "Draft") &&
      exam.marksEntryDeadline >= date &&
      exam.marksEntryDeadline <= dayOffset(5, date)
    ) {
      add(
        `notif-marks-due-${exam.id}`,
        "Examination",
        `Marks deadline: ${exam.name}`,
        `Complete and submit marks before ${exam.marksEntryDeadline}.`,
        `/teacher/examinations/${exam.id}/marks`,
        date,
      );
    }
  });

  // Urgent / unacknowledged notices
  (db.notices || [])
    .filter((n) => n.status === "Published" || n.priority === "Urgent" || n.acknowledgementRequired)
    .forEach((n) => {
      add(
        `notif-notice-${n.id}`,
        "School notice",
        n.title,
        n.shortDescription,
        `/teacher/notices/${n.id}`,
        n.publishedDate,
      );
    });

  // Upcoming calendar events within 3 days
  (db.academicEvents || [])
    .filter((e) => e.date >= date && e.date <= dayOffset(3, date))
    .forEach((e) => {
      add(
        `notif-cal-${e.id}`,
        "Calendar",
        `Upcoming event: ${e.title}`,
        `${e.category} on ${e.date}${e.location ? " · " + e.location : ""}.`,
        "/teacher/calendar",
        date,
      );
    });

  // Phase 3: Task deadlines & rejections
  (db.tasks || [])
    .filter(
      (t) =>
        t.status !== "Completed" &&
        (t.status === "Rejected" ||
          t.deadline <= dayOffset(3, date)),
    )
    .forEach((t) => {
      add(
        `notif-task-${t.id}`,
        "Task",
        t.status === "Rejected"
          ? `Task needs revision: ${t.title}`
          : t.deadline < date
            ? `Task overdue: ${t.title}`
            : `Task deadline approaching: ${t.title}`,
        `${t.priority} priority · Due ${t.deadline}`,
        `/teacher/tasks/${t.id}`,
        date,
      );
    });

  // Phase 3: Leave approval/rejection updates
  (db.leaveApplications || [])
    .filter((a) => ["Approved", "Rejected"].includes(a.status))
    .forEach((a) => {
      add(
        `notif-leave-${a.id}-${a.status}`,
        "Leave",
        `Leave application ${a.status.toLowerCase()}`,
        `${a.startDate} to ${a.endDate} (${a.requestedDays} day(s)).`,
        `/teacher/leave/${a.id}`,
        a.updatedAt?.slice(0, 10) || date,
      );
    });

  // Phase 3: Staff attendance correction updates
  (db.staffAttendanceCorrectionRequests || [])
    .filter((r) => ["Approved", "Rejected"].includes(r.status))
    .forEach((r) => {
      add(
        `notif-staffatt-${r.id}-${r.status}`,
        "Staff attendance",
        `Attendance correction ${r.status.toLowerCase()}`,
        `${r.date} · ${r.reviewRemarks || r.requestedCorrection}`,
        "/teacher/my-attendance/corrections",
        date,
      );
    });

  // Phase 3: Unread parent communication & upcoming PTMs
  (db.conversations || [])
    .filter((c) => !c.archived && c.unreadCount > 0)
    .forEach((c) => {
      add(
        `notif-msg-${c.id}`,
        "Communication",
        `Parent message from ${c.guardianName}`,
        c.lastMessage,
        `/teacher/communication/${c.id}`,
        c.lastMessageAt?.slice(0, 10) || date,
      );
    });

  (db.parentTeacherMeetings || [])
    .filter(
      (m) =>
        m.status === "Scheduled" &&
        m.meetingDate >= date &&
        m.meetingDate <= dayOffset(7, date),
    )
    .forEach((m) => {
      add(
        `notif-ptm-${m.id}`,
        "Communication",
        `Upcoming PTM: ${m.guardianName}`,
        `${m.title} on ${m.meetingDate} at ${m.startTime}`,
        "/teacher/communication/meetings",
        date,
      );
    });

  // Merge preserved manual/seed notifications with derived ones without duplicates
  const derivedIds = new Set(derived.map((d) => d.id));
  const preserved = (db.notifications || []).filter(
    (n) => !derivedIds.has(n.id) && !n.id.includes("notif-"),
  );
  return [...derived, ...preserved].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}

export const noticeService = {
  markRead(noticeId, read = true) {
    return change((db) => {
      const notice = (db.notices || []).find((n) => n.id === noticeId);
      if (!notice) throw Error("Notice not found.");
      notice.read = Boolean(read);
    });
  },

  acknowledge(noticeId) {
    return change((db) => {
      const notice = (db.notices || []).find((n) => n.id === noticeId);
      if (!notice) throw Error("Notice not found.");
      notice.read = true;
      db.noticeAcknowledgements = db.noticeAcknowledgements || [];
      const already = db.noticeAcknowledgements.some(
        (a) => a.noticeId === noticeId && a.teacherId === db.teachers[0].id,
      );
      if (!already) {
        db.noticeAcknowledgements.push({
          id: `ack-${noticeId}-${db.teachers[0].id}`,
          noticeId,
          teacherId: db.teachers[0].id,
          sessionId: db.sessionId,
          acknowledgedAt: new Date().toISOString(),
        });
        logActivity(db, `Acknowledged notice: ${notice.title}`);
      }
    });
  },
};
