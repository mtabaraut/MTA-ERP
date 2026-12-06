import { dayOffset } from "../../../src/shared/utils/dates.js";

export function createMockNotices({ sessionId, date }) {
  const notices = [
    {
      id: "notice-1",
      academicSessionId: sessionId,
      sessionId,
      title: "Half-Yearly Marks Verification & Submission Schedule",
      shortDescription:
        "Submit theory and internal assessment marks for all assigned sections before the verification window closes.",
      content:
        "All subject teachers for Classes VIII–X are requested to complete marks entry for the Half-Yearly Examinations and submit registers for coordinator verification.\n\nEnsure absent students are marked Absent rather than zero, and verify practical lab registers before final submission.",
      category: "Examination notice",
      publishedBy: "Principal's Office",
      publishedDate: dayOffset(-2, date),
      priority: "Urgent",
      audience: "All Teaching Staff (Classes VIII–X)",
      acknowledgementRequired: true,
      attachments: [
        {
          id: "natt-1",
          name: "Marks_Verification_Checklist.pdf",
          type: "application/pdf",
          size: 184320,
        },
      ],
      read: false,
    },
    {
      id: "notice-2",
      academicSessionId: sessionId,
      sessionId,
      title: "Coordinator Review: Syllabus Pacing Checkpoint",
      shortDescription:
        "Update topic completion statuses and add delay remarks for any chapters extending beyond planned dates.",
      content:
        "Academic coordinators will review term syllabus progress this Friday. Please ensure all completed topics are updated with taught dates and any delayed chapters carry brief remarks for timetable support.",
      category: "Coordinator notice",
      publishedBy: "Dr. Arvind Kulkarni · Academic Coordinator",
      publishedDate: dayOffset(-1, date),
      priority: "High",
      audience: "Mathematics & Science Department",
      acknowledgementRequired: true,
      attachments: [],
      read: false,
    },
    {
      id: "notice-3",
      academicSessionId: sessionId,
      sessionId,
      title: "Parent-Teacher Meeting Duty Allocation",
      shortDescription:
        "Class teachers and subject teachers will meet parents in assigned rooms from 9:00 AM to 1:00 PM.",
      content:
        "Please keep student attendance summaries, homework completion notes, and recent unit test records ready for the upcoming Parent-Teacher Meeting.",
      category: "Meeting announcement",
      publishedBy: "Academic Office",
      publishedDate: dayOffset(-3, date),
      priority: "Normal",
      audience: "All Faculty",
      acknowledgementRequired: false,
      attachments: [
        {
          id: "natt-2",
          name: "PTM_Room_Roster.pdf",
          type: "application/pdf",
          size: 112640,
        },
      ],
      read: true,
    },
    {
      id: "notice-4",
      academicSessionId: sessionId,
      sessionId,
      title: "Founder's Day Holiday Notification",
      shortDescription:
        "School will remain closed on the upcoming Founder's Day holiday; classes resume the next working day.",
      content:
        "In observance of Founder's Day, all regular classes and school transport will remain suspended on the notified holiday date. Teachers are requested to adjust homework submission deadlines accordingly.",
      category: "Holiday notice",
      publishedBy: "School Administration",
      publishedDate: dayOffset(-5, date),
      priority: "Normal",
      audience: "Staff, Students & Parents",
      acknowledgementRequired: false,
      attachments: [],
      read: true,
    },
    {
      id: "notice-5",
      academicSessionId: sessionId,
      sessionId,
      title: "Science & Mathematics Exhibition Project Registration",
      shortDescription:
        "Submit student model teams and apparatus requirements before the end of this week.",
      content:
        "Subject teachers guiding exhibition teams should verify safety guidelines for physics and chemistry demonstrations and record student participants.",
      category: "Academic notice",
      publishedBy: "Science & Math Committee",
      publishedDate: dayOffset(-4, date),
      priority: "Normal",
      audience: "Mathematics & Science Teachers",
      acknowledgementRequired: false,
      attachments: [],
      read: false,
    },
  ];

  const noticeAcknowledgements = [];
  return { notices, noticeAcknowledgements };
}
