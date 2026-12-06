import { today, dayOffset, weekday } from "../../../src/shared/utils/dates.js";
import {
  DEMO_TEACHER_ID,
  DEMO_TEACHER_IDENTITY,
} from "./demoAuth.js";
import { createMockSyllabus } from "./mockSyllabus.js";
import { createMockExaminations } from "./mockExaminations.js";
import { createMockMarks } from "./mockMarks.js";
import { createMockCalendar } from "./mockCalendar.js";
import { createMockNotices } from "./mockNotices.js";
import { createMockTasks } from "./mockTasks.js";
import { createMockStaffAttendance } from "./mockStaffAttendance.js";
import { createMockLeave } from "./mockLeave.js";
import { createMockConversations } from "./mockConversations.js";
import { createMockReviews } from "./mockReviews.js";
import { buildDerivedNotifications } from "../../../src/teacher-portal/services/noticeService.js";

export const teacherId = DEMO_TEACHER_ID;
export const demoIdentity = DEMO_TEACHER_IDENTITY;

const first = [
  "Aanya",
  "Vihaan",
  "Ishani",
  "Aarav",
  "Diya",
  "Kabir",
  "Anika",
  "Reyansh",
  "Saanvi",
  "Rohan",
  "Avni",
  "Arjun",
  "Tara",
  "Ishaan",
  "Mehul",
  "Kiara",
  "Pranav",
  "Ruhi",
  "Dev",
  "Mira",
  "Anay",
  "Riya",
  "Yash",
  "Pari",
  "Nila",
  "Dhruv",
  "Ira",
  "Veer",
  "Sia",
  "Tejas",
  "Ritu",
  "Om",
];
const last = [
  "Mehta",
  "Kapoor",
  "Rao",
  "Joshi",
  "Shah",
  "Sen",
  "Verma",
  "Bose",
  "Nair",
  "Das",
  "Malhotra",
  "Sethi",
  "Singh",
];
const classSpecs = [
  ["VIII", "A", "math", 30],
  ["IX", "B", "math", 32],
  ["X", "A", "physics", 28],
  ["VIII", "B", "science", 29],
  ["IX", "A", "physics", 31],
  ["X", "B", "math", 32],
];

export function seedPhase2({
  sessionId,
  classes,
  teacherAssignments,
  students,
  date,
}) {
  const syllabusData = createMockSyllabus({
    sessionId,
    teacherId,
    classes,
    teacherAssignments,
    date,
  });
  const examData = createMockExaminations({
    sessionId,
    teacherId,
    classes,
    teacherAssignments,
    date,
  });
  const marksData = createMockMarks({
    sessionId,
    teacherId,
    examinations: examData.examinations,
    assessmentComponents: examData.assessmentComponents,
    students,
    date,
  });
  const academicEvents = createMockCalendar({
    sessionId,
    teacherId,
    date,
  });
  const noticeData = createMockNotices({
    sessionId,
    date,
  });

  return {
    ...syllabusData,
    ...examData,
    ...marksData,
    academicEvents,
    ...noticeData,
  };
}

export function seedPhase3({ sessionId, classes, students, date }) {
  const tasksData = createMockTasks({ sessionId, teacherId, classes, date });
  const staffAttendanceData = createMockStaffAttendance({
    sessionId,
    teacherId,
    date,
  });
  const leaveData = createMockLeave({ sessionId, teacherId, date });
  const commData = createMockConversations({
    sessionId,
    teacherId,
    students,
    date,
  });
  const teacherReviews = createMockReviews({ sessionId, teacherId, date });

  return {
    ...tasksData,
    ...staffAttendanceData,
    ...leaveData,
    ...commData,
    teacherReviews,
  };
}

export function seed() {
  const date = today(),
    year = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0),
    sessionId = "session-" + year,
    prevSessionId = "session-" + (year - 1);
  const academicSessions = [
    { id: sessionId, name: year + "–" + String(year + 1).slice(2) },
    { id: prevSessionId, name: year - 1 + "–" + String(year).slice(2) },
  ];
  const teachers = [
    {
      id: teacherId,
      name: "Meera Sharma",
      employeeId: demoIdentity.employeeId,
      email: demoIdentity.email,
      phone: "+91 00000 00000",
      designation: "Senior Mathematics Teacher",
      department: "Mathematics & Science",
      qualifications: "M.Sc. Mathematics, B.Ed.",
      experience: "12 years",
      joined: "2018-07-02",
      photo: "/teacher.jpg",
    },
  ];
  const subjects = [
    { id: "math", name: "Mathematics", tone: "blue" },
    { id: "physics", name: "Physics", tone: "violet" },
    { id: "science", name: "General Science", tone: "teal" },
  ];
  const classes = classSpecs.map(([grade, section], i) => ({
    id: "class-" + i,
    name: "Class " + grade,
    sectionId: "section-" + section,
    grade,
    sessionId,
    room: "Room " + (201 + i),
  }));
  const sections = ["A", "B"].map((name) => ({ id: "section-" + name, name }));
  const teacherAssignments = classes.map((c, i) => ({
    id: "ta-" + i,
    teacherId,
    classId: c.id,
    subjectId: classSpecs[i][2],
    classTeacher: i === 0,
    sessionId,
  }));
  const guardianFirstF = ["Kavita", "Sunita", "Anita", "Rekha", "Meena", "Pooja", "Seema", "Neha"];
  const guardianFirstM = ["Rajesh", "Vivek", "Sanjay", "Alok", "Manoj", "Deepak", "Ramesh", "Ashok"];
  const students = classes.flatMap((c, i) =>
    Array.from({ length: classSpecs[i][3] }, (_, j) => {
      const lastName = last[(j * 3 + i) % last.length];
      const useMother = (i + j) % 2 === 0;
      const guardianName = useMother
        ? `Mrs. ${guardianFirstF[(i + j) % guardianFirstF.length]} ${lastName}`
        : `Mr. ${guardianFirstM[(i + j) % guardianFirstM.length]} ${lastName}`;
      // Leave two contacts intentionally missing and one invalid in seed data
      const missing = (i === 1 && j === 4) || (i === 3 && j === 5);
      const invalid = i === 2 && j === 4;
      const phone = missing
        ? ""
        : invalid
          ? "9810"
          : `9810${i}${String(j + 10).padStart(2, "0")}${String(((i * 17 + j * 31 + 100) % 900) + 100)}`;
      return {
        id: "s-" + i + "-" + j,
        classId: c.id,
        sessionId,
        name: first[(j + i * 3) % first.length] + " " + lastName,
        roll: j + 1,
        admission: "MTA-" + (24000 + i * 100 + j),
        status: "Active",
        guardianName,
        relationship: useMother ? "Mother" : "Father",
        phone,
      };
    }),
  );
  const attendance = [];
  for (let offset = -34; offset <= 0; offset++) {
    const d = dayOffset(offset, date);
    if (!weekday(d)) continue;
    classes.slice(0, offset === 0 ? 3 : classes.length).forEach((c, k) => {
      const marks = Object.fromEntries(
        students
          .filter((s) => s.classId === c.id)
          .map((s, j) => {
            const n = (j * 7 + Math.abs(offset) * 3 + k) % 37;
            return [
              s.id,
              n < 2 || (j === 3 && offset % 3 === 0)
                ? "Absent"
                : n === 5
                  ? "Late"
                  : "Present",
            ];
          }),
      );
      attendance.push({
        id: c.id + "_" + d,
        classId: c.id,
        sessionId,
        teacherId,
        date: d,
        status: "Submitted",
        marks,
      });
    });
  }
  const slots = [
    ["08:15", "09:00"],
    ["09:05", "09:50"],
    ["09:50", "10:10"],
    ["10:10", "10:55"],
    ["11:00", "11:45"],
    ["11:45", "12:15"],
    ["12:15", "13:00"],
    ["13:05", "13:50"],
  ];
  const timetables = [1, 2, 3, 4, 5, 6].flatMap((day) =>
    slots.slice(0, day === 6 ? 5 : 8).map(([start, end], i) => {
      const kind =
          i === 2 || i === 5
            ? "Break"
            : i === 4
              ? "Free"
              : day === 3 && i === 6
                ? "Substitute"
                : "Lesson",
        c = classes[([0, 1, 0, 2, 0, 0, 3, 4][i] + day - 2 + 6) % 6];
      return {
        id: "p-" + day + "-" + i,
        sessionId,
        teacherId,
        day,
        start,
        end,
        period: [1, 2, null, 3, 4, null, 5, 6][i],
        kind,
        label:
          kind === "Break"
            ? i === 2
              ? "Morning break"
              : "Lunch break"
            : kind === "Free"
              ? "Planning period"
              : null,
        classId: ["Lesson", "Substitute"].includes(kind) ? c.id : null,
      };
    }),
  );
  const homework = [
    ["Linear equations practice", 0, -2, 2, "Published"],
    ["Motion and force worksheet", 2, -3, 3, "Published"],
    ["Exploring natural resources", 3, -1, 4, "Published"],
    ["Geometry problem set", 1, -4, 1, "Published"],
    ["Light and reflection", 4, 0, 6, "Draft"],
    ["Algebra revision", 5, 2, 9, "Published"],
    ["Fractions review", 0, -12, -4, "Published"],
    ["Measurement journal", 3, -15, -8, "Published"],
    ["Number patterns", 1, -20, -10, "Archived"],
  ].map(([title, ci, a, b, state], i) => ({
    id: "hw-" + i,
    title,
    classId: classes[ci].id,
    subjectId: classSpecs[ci][2],
    sessionId,
    teacherId,
    assigned: dayOffset(a, date),
    due: dayOffset(b, date),
    state,
    description:
      "Apply the ideas from our latest lesson in a short independent exercise.",
    instructions:
      "Complete the questions in your notebook. Show your working and submit your answers in class.",
    maxMarks: 20,
    attachments: [],
  }));
  const homeworkSubmissions = homework.flatMap((h, i) =>
    students
      .filter(
        (s) =>
          s.classId === h.classId &&
          h.state === "Published" &&
          h.assigned <= date,
      )
      .slice(0, i === 7 ? 100 : 14 + i)
      .map((s) => ({
        id: h.id + "_" + s.id,
        homeworkId: h.id,
        studentId: s.id,
        sessionId,
        submitted: true,
        remarks: "",
      })),
  );
  const notices = [
    [
      "School notice",
      "Staff meeting",
      "Meet in the staff room on Friday after the final period.",
      "/teacher/calendar",
    ],
    [
      "Attendance",
      "Attendance reminder",
      "Review outstanding class registers before the school day ends.",
      "/teacher/attendance",
    ],
    [
      "Homework",
      "Homework deadlines",
      "Check the upcoming deadlines in your homework workspace.",
      "/teacher/homework",
    ],
    [
      "Timetable",
      "Timetable update",
      "This week’s teaching timetable is available.",
      "/teacher/timetable",
    ],
  ];

  const phase2 = seedPhase2({
    sessionId,
    classes,
    teacherAssignments,
    students,
    date,
  });
  const phase3 = seedPhase3({
    sessionId,
    classes,
    students,
    date,
  });

  const initialDb = {
    schema: 1,
    sessionId,
    academicSessions,
    users: [{ id: "demo-user", teacherId, role: "teacher" }],
    teachers,
    subjects,
    classes,
    sections,
    teacherAssignments,
    students,
    attendance,
    attendanceCorrectionRequests: [],
    timetables,
    homework,
    homeworkSubmissions,
    ...phase2,
    ...phase3,
    notifications: notices.map(([type, title, body, link], i) => ({
      id: "n-" + i,
      teacherId,
      sessionId,
      type,
      title,
      body,
      link,
      date: dayOffset(-Math.floor(i / 2)),
      read: i === 3,
      archived: false,
    })),
    preferences: {
      attendance: true,
      homework: true,
      school: true,
      timetable: true,
      syllabus: true,
      examinations: true,
      calendar: true,
      tasks: true,
      leave: true,
      communication: true,
      staffAttendance: true,
      language: "en-IN",
    },
    activity: [
      {
        id: "act-1",
        text: "Linear equations practice was published",
        date: dayOffset(-2),
      },
    ],
  };

  initialDb.notifications = buildDerivedNotifications(initialDb);
  return initialDb;
}
