import {
  DEFAULT_GRADING_SCHEMES,
  DEFAULT_LEAVE_TYPES,
  DEFAULT_SECTIONS,
  DEFAULT_SETTINGS,
  DEFAULT_STAFF_ATTENDANCE_POLICY,
  buildDefaultAcademicSessions,
} from "../../shared/database/defaults.js";
import { today } from "../../shared/utils/dates.js";

/**
 * Clean-slate initial school workspace containing only structural defaults
 * (academic sessions, sections, leave policies, grading scales, school settings).
 * All people, classes, subjects, schedules, fees, marks, and records start empty
 * until registered by the Super Admin or authorized staff.
 */
export function seed() {
  const date = today();
  const { sessionId, academicSessions } = buildDefaultAcademicSessions(date);

  return {
    schema: 1,
    cleanSlate: 1,
    sessionId,
    academicSessions,
    teachers: [],
    clerks: [],
    subjects: [],
    classes: [],
    sections: DEFAULT_SECTIONS.map((s) => ({ ...s })),
    teacherAssignments: [],
    students: [],
    studentCounters: [],
    studentEnrollments: [],
    guardianRelationships: [],
    attendance: [],
    attendanceCorrectionRequests: [],
    timetables: [],
    homework: [],
    homeworkSubmissions: [],
    assignmentSubmissions: [],
    assignmentEvaluations: [],
    learningResources: [],
    syllabi: [],
    syllabusChapters: [],
    syllabusTopics: [],
    syllabusProgress: [],
    examinations: [],
    examinationClasses: [],
    examinationSubjects: [],
    examinationResponsibilities: [],
    examinationEligibility: [],
    examinationSchedules: [],
    assessmentComponents: [],
    gradingSchemes: DEFAULT_GRADING_SCHEMES.map((s) => ({
      ...s,
      bands: s.bands.map((b) => ({ ...b })),
    })),
    studentMarks: [],
    marksSubmissions: [],
    marksCorrectionRequests: [],
    marksAuditLogs: [],
    academicEvents: [],
    notices: [],
    noticeAcknowledgements: [],
    notifications: [],
    tasks: [],
    taskSubmissions: [],
    taskReviews: [],
    taskActivity: [],
    staffAttendance: [],
    staffAttendanceCorrectionRequests: [],
    staffAttendancePolicy: { ...DEFAULT_STAFF_ATTENDANCE_POLICY },
    leaveTypes: DEFAULT_LEAVE_TYPES.map((t) => ({ ...t })),
    leaveBalances: [],
    leaveApplications: [],
    leaveApprovals: [],
    conversations: [],
    messages: [],
    parentTeacherMeetings: [],
    teacherReviews: [],
    teacherRemarks: [],
    payrollRecords: [],
    lessonPlans: [],
    users: [],
    auditLogs: [],
    activity: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
