import { readEnv } from "../../shared/utils/env.js";

export const REQUIRED_FIREBASE_KEYS = Object.freeze([
  "apiKey",
  "authDomain",
  "projectId",
  "appId",
]);

export function getFirebaseConfig() {
  return Object.freeze({
    apiKey: readEnv("VITE_FIREBASE_API_KEY"),
    authDomain: readEnv("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId: readEnv("VITE_FIREBASE_PROJECT_ID"),
    storageBucket: readEnv("VITE_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: readEnv("VITE_FIREBASE_MESSAGING_SENDER_ID"),
    appId: readEnv("VITE_FIREBASE_APP_ID"),
    vapidKey: readEnv("VITE_FIREBASE_VAPID_KEY"),
  });
}

export const firebaseConfig = getFirebaseConfig();

export function isFirebaseConfigured(config = getFirebaseConfig()) {
  return REQUIRED_FIREBASE_KEYS.every((key) => Boolean(config[key]));
}

export const FIRESTORE_COLLECTIONS = Object.freeze({
  WORKSPACES: "workspaces",
  USERS: "users",
  CLERKS: "clerks",
  STUDENT_ENROLLMENTS: "studentEnrollments",
  LESSON_PLANS: "lessonPlans",
  AUDIT_LOGS: "auditLogs",
  TEACHERS: "teachers",
  STUDENTS: "students",
  CLASSES: "classes",
  SECTIONS: "sections",
  SUBJECTS: "subjects",
  ACADEMIC_SESSIONS: "academicSessions",
  TEACHER_ASSIGNMENTS: "teacherAssignments",
  ATTENDANCE: "attendance",
  ATTENDANCE_CORRECTION_REQUESTS: "attendanceCorrectionRequests",
  TIMETABLES: "timetables",
  HOMEWORK: "homework",
  HOMEWORK_SUBMISSIONS: "homeworkSubmissions",
  SYLLABI: "syllabi",
  SYLLABUS_CHAPTERS: "syllabusChapters",
  SYLLABUS_TOPICS: "syllabusTopics",
  SYLLABUS_PROGRESS: "syllabusProgress",
  EXAMINATIONS: "examinations",
  EXAMINATION_CLASSES: "examinationClasses",
  EXAMINATION_SUBJECTS: "examinationSubjects",
  EXAMINATION_RESPONSIBILITIES: "examinationResponsibilities",
  EXAMINATION_STUDENT_ROSTER: "examinationStudentRoster",
  ASSESSMENT_COMPONENTS: "assessmentComponents",
  GRADING_SCHEMES: "gradingSchemes",
  STUDENT_MARKS: "studentMarks",
  MARKS_SUBMISSIONS: "marksSubmissions",
  MARKS_CORRECTION_REQUESTS: "marksCorrectionRequests",
  MARKS_REVISION_HISTORY: "marksRevisionHistory",
  EXAMINATION_RESULTS: "examinationResults",
  RESULT_VERSIONS: "resultVersions",
  ACADEMIC_EVENTS: "academicEvents",
  NOTICES: "notices",
  NOTICE_ACKNOWLEDGEMENTS: "noticeAcknowledgements",
  NOTIFICATIONS: "notifications",
  TEACHER_REMARKS: "teacherRemarks",
  TASKS: "tasks",
  TASK_SUBMISSIONS: "taskSubmissions",
  TASK_REVIEWS: "taskReviews",
  TASK_ACTIVITY: "taskActivity",
  STAFF_ATTENDANCE_POLICY: "staffAttendancePolicy",
  STAFF_ATTENDANCE: "staffAttendance",
  STAFF_ATTENDANCE_CORRECTION_REQUESTS: "staffAttendanceCorrectionRequests",
  LEAVE_TYPES: "leaveTypes",
  LEAVE_BALANCES: "leaveBalances",
  LEAVE_APPLICATIONS: "leaveApplications",
  LEAVE_APPROVALS: "leaveApprovals",
  GUARDIAN_RELATIONSHIPS: "guardianRelationships",
  MESSAGE_TEMPLATES: "messageTemplates",
  CONVERSATIONS: "conversations",
  MESSAGES: "messages",
  PARENT_TEACHER_MEETINGS: "parentTeacherMeetings",
  PAYROLL_RECORDS: "payrollRecords",
  PAYSLIPS: "payslips",
  TEACHER_REVIEWS: "teacherReviews",
  PROFESSIONAL_RECORDS: "professionalRecords",
});
