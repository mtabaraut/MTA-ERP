import {schoolWorkingDay} from "../../shared/utils/dates.js";
import { change, logActivity } from "./store.js";
import { dayOffset, isDate } from "../../shared/utils/dates.js";
import { classInfo } from "../utils/records.js";

export const CALENDAR_CATEGORIES = [
  "Examinations",
  "School events",
  "Holidays",
  "Staff meetings",
  "Parent-teacher meetings",
  "Homework deadlines",
  "Marks submission deadlines",
  "Syllabus completion deadlines",
  "Task deadlines",
  "Personal leave",
  "Academic activities",
];

export const CATEGORY_TONES = {
  Examinations: "violet",
  "School events": "blue",
  Holidays: "green",
  "Staff meetings": "amber",
  "Parent-teacher meetings": "teal",
  "Homework deadlines": "rose",
  "Marks submission deadlines": "red",
  "Syllabus completion deadlines": "amber",
  "Task deadlines": "rose",
  "Personal leave": "violet",
  "Academic activities": "teal",
};

export function getCalendarEvents(db) {
  const seen = new Set();
  const events = [];

  const pushUnique = (evt) => {
    if (!evt.id || seen.has(evt.id) || !evt.date) return;
    seen.add(evt.id);
    events.push(evt);
  };

  // 1. Persisted school events & personal reminders
  (db.academicEvents || []).forEach((e) => pushUnique(e));

  // 2. Homework deadlines
  (db.homework || [])
    .filter((h) => h.state === "Published")
    .forEach((h) => {
      const cls = classInfo(db, h.classId);
      pushUnique({
        id: "cal-hw-" + h.id,
        title: `Homework due: ${h.title}`,
        category: "Homework deadlines",
        date: h.due,
        startTime: "",
        endTime: "",
        location: cls?.room || "",
        description: h.description,
        relevantClassOrDept: cls?.label || "",
        organiser: "Teacher Assignment",
        attachments: h.attachments || [],
        editable: false,
        important: false,
        link: `/teacher/homework/${h.id}`,
      });
    });

  // 3. Examination schedules & marks submission deadlines
  (db.examinationResponsibilities || []).forEach((resp) => {
    const exam = (db.examinations || []).find((e) => e.id === resp.examId);
    if (!exam || exam.status === "Draft" || exam.status === "Archived") return;
    const cls = classInfo(db, resp.classId, resp.subjectId);
    const es = (db.examinationSubjects || []).find(
      (s) => s.id === resp.examSubjectId,
    );
    const examDate = es?.examDate || exam.startDate || exam.examDate;
    const deadline = resp.deadline || es?.marksEntryDeadline || exam.marksEntryDeadline;
    const maxMarks = es?.maxMarks ?? exam.maxMarks;
    pushUnique({
      id: "cal-exam-" + resp.id,
      title: `${exam.name}${cls?.subject?.name ? " · " + cls.subject.name : ""}`,
      category: "Examinations",
      date: examDate,
      startTime: "09:00",
      endTime: "12:00",
      location: cls?.room || "Examination Hall",
      description: `${exam.examType} · Max marks ${maxMarks}`,
      relevantClassOrDept: cls?.label || "",
      organiser: "Examination Cell",
      attachments: [],
      editable: false,
      important: true,
      link: `/teacher/examinations/${resp.id}`,
    });

    if (deadline) {
      pushUnique({
        id: "cal-marks-" + resp.id,
        title: `Marks deadline: ${exam.name}${cls?.subject?.name ? " · " + cls.subject.name : ""}`,
        category: "Marks submission deadlines",
        date: deadline,
        startTime: "17:00",
        endTime: "",
        location: "Teacher Portal",
        description: `Submit verified marks for ${cls?.label || "class"}.`,
        relevantClassOrDept: cls?.label || "",
        organiser: "Academic Coordinator",
        attachments: [],
        editable: false,
        important: true,
        link: `/teacher/examinations/${resp.id}/marks`,
      });
    }
  });

  // 4. Syllabus completion deadlines (chapters)
  (db.syllabusChapters || []).forEach((ch) => {
    const cls = classInfo(db, ch.classId);
    pushUnique({
      id: "cal-syl-" + ch.id,
      title: `Syllabus target: ${ch.title}`,
      category: "Syllabus completion deadlines",
      date: ch.plannedCompletionDate,
      startTime: "",
      endTime: "",
      location: cls?.label || "",
      description: `Chapter ${ch.chapterNumber} target completion (${cls?.subject?.name || ""}).`,
      relevantClassOrDept: cls?.label || "",
      organiser: "Academic Curriculum",
      attachments: [],
      editable: false,
      important: false,
      link: `/teacher/syllabus/${ch.syllabusId}`,
    });
  });

  // 5. Task deadlines
  (db.tasks || []).forEach((t) => {
    const cls = t.classId ? classInfo(db, t.classId) : null;
    pushUnique({
      id: "cal-task-" + t.id,
      title: `Task due: ${t.title}`,
      category: "Task deadlines",
      date: t.deadline,
      startTime: "",
      endTime: "",
      location: t.department,
      description: t.description,
      relevantClassOrDept: cls?.label || t.department,
      organiser: t.assignedBy,
      attachments: t.attachments || [],
      editable: false,
      important: ["High", "Urgent"].includes(t.priority),
      link: `/teacher/tasks/${t.id}`,
    });
  });

  // 7. Approved leave dates
  (db.leaveApplications || [])
    .filter((a) => a.status === "Approved")
    .forEach((a) => {
      const lt = (db.leaveTypes || []).find((x) => x.id === a.leaveTypeId);
      let cursor = a.startDate;
      for (let i = 0; i < 30 && cursor <= a.endDate; i++) {
        if (schoolWorkingDay(db,cursor)) {
          pushUnique({
            id: `cal-leave-${a.id}-${cursor}`,
            title: `${lt?.name || "Leave"}${a.halfDay ? " (Half day)" : ""}`,
            category: "Personal leave",
            date: cursor,
            startTime: "",
            endTime: "",
            location: "Approved Leave",
            description: a.reason,
            relevantClassOrDept: "Personal Leave",
            organiser: "Leave Management",
            attachments: [],
            editable: false,
            important: false,
            link: `/teacher/leave/${a.id}`,
          });
        }
        cursor = dayOffset(1, cursor);
      }
    });

  // 8. Parent-Teacher Meetings & follow-ups
  (db.parentTeacherMeetings || []).forEach((ptm) => {
    const cls = classInfo(db, ptm.classId);
    pushUnique({
      id: "cal-ptm-" + ptm.id,
      title: `PTM: ${ptm.title} (${ptm.guardianName})`,
      category: "Parent-teacher meetings",
      date: ptm.meetingDate,
      startTime: ptm.startTime,
      endTime: ptm.endTime,
      location: ptm.location,
      description: ptm.discussionTopics,
      relevantClassOrDept: cls?.label || "",
      organiser: "Parent Communication",
      attachments: [],
      editable: false,
      important: ptm.status === "Scheduled",
      link: "/teacher/communication/meetings",
    });
    if (ptm.followUpDate) {
      pushUnique({
        id: "cal-ptm-follow-" + ptm.id,
        title: `PTM follow-up: ${ptm.guardianName}`,
        category: "Parent-teacher meetings",
        date: ptm.followUpDate,
        startTime: "",
        endTime: "",
        location: cls?.label || "",
        description: ptm.actionItems || "Follow-up on agreed PTM action items.",
        relevantClassOrDept: cls?.label || "",
        organiser: "Parent Communication",
        attachments: [],
        editable: false,
        important: false,
        link: "/teacher/communication/meetings",
      });
    }
  });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export const calendarService = {
  saveReminder(input) {
    return change((db) => {
      const existing = (db.academicEvents || []).find((e) => e.id === input.id);
      if (existing && !existing.editable) {
        throw Error("School-wide events are read-only for teachers.");
      }
      if (!input.title?.trim() || !isDate(input.date)) {
        throw Error("Enter a reminder title and valid date.");
      }

      const record = {
        id: existing?.id || "evt-personal-" + crypto.randomUUID(),
        academicSessionId: db.sessionId,
        sessionId: db.sessionId,
        ownerTeacherId: db.teachers[0].id,
        title: input.title.trim(),
        category: CALENDAR_CATEGORIES.includes(input.category)
          ? input.category
          : "Academic activities",
        date: input.date,
        startTime: input.startTime || "",
        endTime: input.endTime || "",
        location: (input.location || "").trim(),
        description: (input.description || "").trim(),
        relevantClassOrDept: (input.relevantClassOrDept || "Personal").trim(),
        organiser: db.teachers[0]?.name + " (Personal reminder)",
        attachments: [],
        editable: true,
        important: Boolean(input.important),
      };

      db.academicEvents = [
        ...(db.academicEvents || []).filter((e) => e.id !== record.id),
        record,
      ];
      logActivity(
        db,
        `Personal reminder "${record.title}" ${existing ? "updated" : "added"}`,
      );
    });
  },

  deleteReminder(id) {
    return change((db) => {
      const existing = (db.academicEvents || []).find((e) => e.id === id);
      if (!existing) throw Error("Reminder not found.");
      if (!existing.editable) {
        throw Error("School-wide events cannot be deleted by teachers.");
      }
      db.academicEvents = db.academicEvents.filter((e) => e.id !== id);
      logActivity(db, `Personal reminder "${existing.title}" removed`);
    });
  },
};
