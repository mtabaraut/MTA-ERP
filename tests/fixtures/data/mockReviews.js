import { dayOffset } from "../../../src/shared/utils/dates.js";

export function createMockReviews({ sessionId, teacherId, date }) {
  return [
    {
      id: "rev-0",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      reviewedBy: "Dr. Arvind Kulkarni",
      reviewerRole: "Academic Coordinator",
      reviewDate: dayOffset(-15, date),
      focusArea: "Classroom Pedagogy & Syllabus Pacing",
      remarks:
        "Clear board derivations and effective pair-work activities in Class VIII and X. Keep maintaining timely digital register submissions.",
      assignedDuties: "Class VIII-A Class Teacher, Mathematics & Physics Lead",
      readOnly: true,
    },
    {
      id: "rev-1",
      teacherId,
      academicSessionId: sessionId,
      sessionId,
      reviewedBy: "Mrs. Vandana Sharma",
      reviewerRole: "Principal",
      reviewDate: dayOffset(-42, date),
      focusArea: "Assessment & Student Support",
      remarks:
        "Thoughtful remediation notes for learners needing additional practice in linear equations. Appreciated support during Science Exhibition planning.",
      assignedDuties: "Olympiad Mentorship & Science Exhibition Committee",
      readOnly: true,
    },
  ];
}
