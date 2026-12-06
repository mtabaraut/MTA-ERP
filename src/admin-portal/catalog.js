import {
  LayoutDashboard,
  ListChecks,
  Users,
  GraduationCap,
  BriefcaseBusiness,
  Contact,
  ShieldCheck,
  CalendarRange,
  School,
  Layers3,
  BookOpen,
  Network,
  CalendarClock,
  LibraryBig,
  NotebookPen,
  FileSpreadsheet,
  ClipboardList,
  UserCheck,
  FileClock,
  ListTodo,
  CalendarMinus,
  Wallet,
  Award,
  Megaphone,
  CalendarDays,
  Bell,
  ChartNoAxesCombined,
  ScrollText,
  PanelsTopLeft,
  Settings2,
  UserRound,
  ClipboardCheck,
} from "lucide-react";

export const groups = [
  [
    "Overview",
    [
      ["dashboard", "Dashboard", LayoutDashboard],
      ["approvals", "Approval centre", ListChecks],
    ],
  ],
  [
    "User management",
    [
      ["users", "All users", Users],
      ["teachers", "Teachers", GraduationCap],
      ["clerks", "Clerks", BriefcaseBusiness],
      ["students", "Students", Contact],
      ["roles", "Roles & permissions", ShieldCheck],
    ],
  ],
  [
    "Academic management",
    [
      ["academic-sessions", "Academic sessions", CalendarRange],
      ["classes", "Classes", School],
      ["sections", "Sections", Layers3],
      ["subjects", "Subjects", BookOpen],
      ["teacher-allocation", "Teacher allocation", Network],
      ["timetable", "Timetable", CalendarClock],
      ["syllabus", "Syllabus", LibraryBig],
      ["lesson-plans", "Lesson plans", NotebookPen],
      ["examinations", "Examinations", FileSpreadsheet],
      ["homework", "Homework", ClipboardList],
    ],
  ],
  [
    "Attendance",
    [
      ["attendance/students", "Student attendance", ClipboardCheck],
      ["attendance/staff", "Staff attendance", UserCheck],
      ["attendance/corrections", "Correction requests", FileClock],
    ],
  ],
  [
    "Staff management",
    [
      ["tasks", "Tasks & responsibilities", ListTodo],
      ["leave", "Leave management", CalendarMinus],
      ["payroll", "Payroll", Wallet],
      ["professional-records", "Professional records", Award],
    ],
  ],
  [
    "Communication",
    [
      ["notices", "Notices", Megaphone],
      ["calendar", "Academic calendar", CalendarDays],
      ["notifications", "Notifications", Bell],
    ],
  ],
  [
    "Management",
    [
      ["reports", "Reports & analytics", ChartNoAxesCombined],
      ["audit-logs", "Audit logs", ScrollText],
      ["portal-access", "Portal access", PanelsTopLeft],
    ],
  ],
  [
    "Settings",
    [
      ["settings", "School settings", Settings2],
      ["account", "Account settings", UserRound],
    ],
  ],
];
export const navigation = groups.flatMap((g) => g[1]);
export const collections = {
  "academic-sessions": "academicSessions",
  classes: "classes",
  sections: "sections",
  subjects: "subjects",
  "teacher-allocation": "teacherAssignments",
  timetable: "timetables",
  syllabus: "syllabi",
  chapters: "syllabusChapters",
  topics: "syllabusTopics",
  "lesson-plans": "lessonPlans",
  examinations: "examinations",
  homework: "homework",
  "attendance/students": "attendance",
  "attendance/staff": "staffAttendance",
  tasks: "tasks",
  leave: "leaveApplications",
  payroll: "payrollRecords",
  notices: "notices",
  calendar: "academicEvents",
  "professional-records": "teacherReviews",
  "audit-logs": "auditLogs",
  users: "users",
  roles: "users",
  students: "students",
  teachers: "teachers",
  clerks: "clerks",
  "leave-types": "leaveTypes",
  "leave-balances": "leaveBalances",
  "grading-schemes": "gradingSchemes",
};
export const labels = Object.fromEntries(navigation.map(([p, n]) => [p, n]));
Object.assign(labels, {
  chapters: "Syllabus chapters",
  topics: "Syllabus topics",
  "leave-types": "Leave categories",
  "leave-balances": "Leave balances",
  "grading-schemes": "Grading schemes",
});
export const createLabels = {
  students: "Register student",
  teachers: "Add teacher",
  clerks: "Create clerk account",
  classes: "Create class",
  sections: "Create section",
  subjects: "Create subject",
  "academic-sessions": "Create session",
  "teacher-allocation": "Assign teacher",
  timetable: "Create timetable",
  syllabus: "Create syllabus",
  chapters: "Add chapter",
  topics: "Add topic",
  tasks: "Assign task",
  examinations: "Create examination",
  payroll: "Create salary record",
  notices: "Publish notice",
  calendar: "Schedule event",
  homework: "Create homework",
  "professional-records": "Add review",
  "leave-types": "Add leave category",
  "leave-balances": "Set leave balance",
  "grading-schemes": "Create grading scheme",
};
export {
  clerkPermissions as permissionOptions,
  teachingPermissions,
} from "../shared/constants/permissions.js";
export const field = (key, label, type = "text", required = false) => ({
  key,
  label,
  type,
  required,
});
const f = field,
  name = f("name", "Name", "text", true),
  title = f("title", "Title", "text", true),
  teacher = f("teacherId", "Teacher", "@teachers", true),
  cls = f("classId", "Class and section", "@classes", true),
  subject = f("subjectId", "Subject", "@subjects", true),
  session = f("sessionId", "Academic session", "@academicSessions", true),
  description = f("description", "Description", "textarea"),
  start = f("startDate", "Effective start", "date"),
  end = f("endDate", "Effective end", "date"),
  priority = f("priority", "Priority", ["Normal", "High", "Urgent"]),
  target = f("plannedCompletionDate", "Completion deadline", "date", true),
  planStart = f("plannedStartDate", "Planned start", "date", true);
export const forms = {
  academicSessions: [
    name,
    f("startDate", "Start date", "date", true),
    f("endDate", "End date", "date", true),
    f("status", "Session status", ["Planned", "Active", "Closed"]),
    f("workingDays", "Working days", "workweek"),
    f("vacationStart", "Vacation starts", "date"),
    f("vacationEnd", "Vacation ends", "date"),
  ],
  classes: [
    session,
    f("name", "Name", "className", true),
    f("sectionId", "Section", "@sections", true),
    f("room", "Classroom"),
    f("capacity", "Section capacity", "number"),
    f("sortOrder", "Class order", "number"),
  ],
  sections: [name],
  subjects: [
    name,
    f("code", "Subject code"),
    f("classIds", "Available in classes", "classChoices"),
    f("category", "Category", ["Core", "Elective", "Co-curricular"]),
    f("optional", "Optional subject", "checkbox"),
    f("practical", "Includes practical component", "checkbox"),
  ],
  teacherAssignments: [
    session,
    teacher,
    cls,
    subject,
    f("assignmentType", "Responsibility", [
      "Subject Teacher",
      "Class Teacher",
      "Substitute Teacher",
      "Academic Coordinator",
      "Class Coordinator",
    ]),
    start,
    end,
    f("remarks", "Remarks", "textarea"),
  ],
  timetables: [
    session,
    teacher,
    cls,
    subject,
    f("day", "Weekday", "weekday", true),
    f("period", "Period number", "number", true),
    f("start", "Start time", "time", true),
    f("end", "End time", "time", true),
    f("room", "Room"),
    f("kind", "Period type", ["Lesson", "Substitute", "Free", "Break"]),
    f("label", "Period label"),
    f("status", "Publication", ["Published", "Draft"]),
  ],
  syllabi: [session, teacher, cls, subject, title, target],
  syllabusChapters: [
    f("syllabusId", "Syllabus", "@syllabi", true),
    title,
    planStart,
    target,
  ],
  syllabusTopics: [
    f("chapterId", "Chapter", "@syllabusChapters", true),
    title,
    planStart,
    target,
  ],
  examinations: [
    session,
    cls,
    subject,
    f("teacherId", "Marks-entry teacher", "@teachers"),
    name,
    f("examType", "Examination type", [
      "Unit Test",
      "Term Examination",
      "Annual Examination",
      "Practical",
    ]),
    f("examDate", "Exam date", "date", true),
    f("marksEntryDeadline", "Marks deadline", "date", true),
    f("gradingSchemeId", "Grading scheme", "@gradingSchemes", true),
    f("components", "Assessment components", "components"),
    f("allowExempt", "Allow exempt entries", "checkbox"),
  ],
  homework: [
    teacher,
    cls,
    subject,
    title,
    description,
    f("instructions", "Instructions", "textarea", true),
    f("assigned", "Assigned date", "date", true),
    f("due", "Due date", "date", true),
    f("maxMarks", "Maximum marks", "number"),
    f("driveLink", "Direct Google Drive link (optional)", "url"),
    f("state", "Publication", ["Published", "Draft"]),
  ],
  tasks: [
    f("teacherId", "Primary teacher", "@teachers"),
    f("teacherIds", "Additional teachers", "teachersMultiple"),
    f("targetDepartment", "Assign to a department", "departments"),
    title,
    description,
    f("priority", "Priority", ["Medium", "High", "Urgent", "Low"]),
    f("deadline", "Deadline", "date", true),
    f("department", "Department"),
    f("completionRequirements", "Completion requirements", "textarea"),
    f("attachments", "Supporting files", "files"),
  ],
  payrollRecords: [
    teacher,
    f("monthKey", "Salary month", "month", true),
    f("basic", "Basic salary (INR)", "number", true),
    f("allowances", "Allowances (INR)", "number"),
    f("deduction", "Deductions (INR)", "number"),
    f("workingDays", "Working days", "number"),
    f("paidDays", "Paid days", "number"),
    f("paymentStatus", "Payment status", ["Pending", "Paid"]),
    f("paymentDate", "Ledger date", "date"),
    f("status", "Payslip status", ["Draft", "Approved", "Published"]),
  ],
  notices: [
    title,
    f("content", "Notice content", "textarea", true),
    priority,
    f("category", "Category", [
      "School notice",
      "Examination notice",
      "Staff meeting",
      "Holiday announcement",
    ]),
    f("targetRole", "Audience", ["All", "Teacher", "Clerk", "Student"]),
    f("teacherId", "Specific teacher", "@teachers"),
    f("classId", "Specific class", "@classes"),
    f("acknowledgementRequired", "Require acknowledgement", "checkbox"),
    f("attachments", "Attachments", "files"),
  ],
  academicEvents: [
    title,
    f("category", "Category", [
      "Academic activities",
      "Staff meetings",
      "Holidays",
      "Parent-teacher meetings",
      "Examinations",
    ]),
    f("date", "Event date", "date", true),
    f("startTime", "Start time", "time"),
    f("endTime", "End time", "time"),
    f("location", "Location"),
    description,
    f("classId", "Specific class", "@classes"),
  ],
  teacherReviews: [
    teacher,
    f("focusArea", "Focus area", "text", true),
    f("remarks", "Review", "textarea", true),
    f("assignedDuties", "Professional responsibilities", "textarea"),
    f("reviewDate", "Review date", "date", true),
  ],
  leaveTypes: [
    name,
    f("code", "Category code"),
    f("annualEntitlement", "Annual entitlement", "number", true),
    f("balanceTracked", "Track balance", "checkbox"),
    f("allowHalfDay", "Allow half days", "checkbox"),
  ],
  leaveBalances: [
    teacher,
    f("leaveTypeId", "Leave category", "@leaveTypes", true),
    f("allocated", "Allocated days", "number", true),
  ],
  gradingSchemes: [
    name,
    f("passPercentage", "Pass percentage", "number", true),
    f("bands", "Grade bands", "bands", true),
  ],
};
const identity = [
  f("name", "Full name", "text", true),
  f("photo", "Photograph", "photo"),
  f("gender", "Gender", ["", "Female", "Male", "Other"]),
  f("dob", "Date of birth", "date"),
];
const contact = [
  f("email", "Email", "email"),
  f("phone", "Contact number", "tel"),
  f("address", "Address", "textarea"),
  f("emergencyContact", "Emergency contact"),
];
const employment = [
  f("employeeId", "Employee ID (auto-generated if blank)"),
  f("designation", "Designation"),
  f("department", "Department"),
  f("qualifications", "Qualifications"),
  f("experience", "Experience"),
  f("joined", "Joining date", "date"),
  f("employmentType", "Employment type", [
    "Permanent",
    "Contract",
    "Part-time",
  ]),
];
const account = [
  f("loginId", "Login ID (auto-generated if blank)"),
  f(
    "temporaryPassword",
    "Temporary password (auto-generated if blank)",
    "password",
  ),
  f("accountStatus", "Account status", ["Active", "Inactive"]),
  f("permissions", "Module permissions", "permissions"),
];
const studentAccount = [
  f(
    "temporaryPassword",
    "Temporary password (auto-generated if blank)",
    "password",
  ),
  f("accountStatus", "Account status", ["Active", "Inactive"]),
];
const studentContact = [
  f("phone", "Student mobile number (unique Student ID)", "tel", true),
  f("email", "Student account and recovery email", "email", true),
  f("guardianEmail", "Guardian contact email", "email"),
  f("address", "Address", "textarea"),
  f("emergencyContact", "Emergency contact"),
];
export const registration = {
  teachers: [
    ["Personal information", [...identity, ...contact]],
    ["Professional information", employment],
    [
      "Academic responsibilities",
      [
        f("classId", "Initial class and section", "@classes"),
        f("subjectId", "Initial subject", "@subjects"),
        f("classTeacher", "Assign as class teacher", "checkbox"),
        f("responsibilities", "Coordinator responsibilities"),
      ],
    ],
    ["Login account", account],
  ],
  clerks: [
    ["Personal information", [...identity, ...contact]],
    [
      "Professional information",
      [
        ...employment,
        f("responsibilities", "Administrative responsibilities", "textarea"),
      ],
    ],
    ["Login account", account],
  ],
  students: [
    [
      "Student information",
      [
        ...identity,
        f("admission", "Admission number (auto-generated if blank)"),
        f("previousSchool", "Previous school"),
        f("admissionDate", "Admission date", "date"),
      ],
    ],
    [
      "Family and guardian",
      [
        f("fatherName", "Father’s name"),
        f("motherName", "Mother’s name"),
        f("guardianName", "Guardian name"),
        f("relationship", "Relationship"),
        ...studentContact,
      ],
    ],
    [
      "Academic placement",
      [
        session,
        cls,
        f("roll", "Roll number", "number"),
        f("electiveIds", "Optional subjects", "subjectChoices"),
      ],
    ],
    [
      "Additional information",
      [
        f("feeCategory", "Fee category"),
        f("transport", "Transport requirement"),
        f("emergencyNotes", "Emergency information", "textarea"),
        f("documents", "Document metadata", "files"),
      ],
    ],
    ["Login account", studentAccount],
  ],
};
export const roleFor = {
  students: "student",
  teachers: "teacher",
  clerks: "clerk",
};
export function classLabel(db, id) {
  const c = db.classes.find((x) => x.id === id);
  return c
    ? [c.name, db.sections.find((s) => s.id === c.sectionId)?.name]
        .filter(Boolean)
        .join(" · ")
    : "—";
}
export function recordLabel(db, key, r) {
  if (!r) return "—";
  if (key === "classes") return classLabel(db, r.id);
  if (key === "teacherAssignments" || key === "timetables")
    return [
      classLabel(db, r.classId),
      db.subjects.find((s) => s.id === r.subjectId)?.name || r.kind,
    ]
      .filter(Boolean)
      .join(" · ");
  if (key === "attendance") return classLabel(db, r.classId) + " · " + r.date;
  if (key === "studentMarks")
    return (
      db.students.find((s) => s.id === r.studentId)?.name || "Student mark"
    );
  if (key === "studentEnrollments")
    return (
      db.students.find((s) => s.id === r.studentId)?.name || "Student enrolment"
    );
  if (key === "payrollRecords") return r.employeeName + " · " + r.monthKey;
  if (key === "marksSubmissions" || key === "marksCorrectionRequests")
    return db.examinations.find((e) => e.id === r.examId)?.name || "Exam marks";
  if (key === "leaveApplications")
    return (
      db.leaveTypes.find((t) => t.id === r.leaveTypeId)?.name +
      " · " +
      r.startDate
    );
  if (key === "staffAttendance")
    return (
      (db.teachers.find((t) => t.id === r.teacherId)?.name ||
        db.clerks.find((c) => c.id === r.clerkId)?.name ||
        "Staff") +
      " · " +
      r.date
    );
  return (
    r.name ||
    r.title ||
    r.loginId ||
    r.focusArea ||
    r.action ||
    r.reason ||
    r.requestedCorrection ||
    r.date ||
    r.id
  );
}
