import {
  LayoutDashboard,
  School,
  ClipboardCheck,
  CalendarDays,
  NotebookPen,
  Target,
  FileSpreadsheet,
  TrendingUp,
  CheckSquare,
  UserCheck,
  CalendarOff,
  CalendarRange,
  Megaphone,
  MessageSquare,
  Wallet,
  BarChart3,
  UserRound,
  Settings2,
} from "lucide-react";

export const navGroups = [
  {
    id: "overview",
    title: "OVERVIEW",
    items: [
      {
        path: "/teacher/dashboard",
        label: "Dashboard",
        short: "Home",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: "classroom",
    title: "CLASSROOM",
    items: [
      {
        path: "/teacher/classes",
        label: "My classes",
        short: "Classes",
        icon: School,
      },
      {
        path: "/teacher/attendance",
        label: "Student attendance",
        short: "Attendance",
        icon: ClipboardCheck,
      },
      {
        path: "/teacher/timetable",
        label: "My timetable",
        short: "Timetable",
        icon: CalendarDays,
      },
      {
        path: "/teacher/homework",
        label: "Homework & assignments",
        short: "Homework",
        icon: NotebookPen,
      },
    ],
  },
  {
    id: "academics",
    title: "ACADEMICS",
    items: [
      {path:"/teacher/lesson-plans",label:"Lesson plans",icon:NotebookPen},
      {
        path: "/teacher/syllabus",
        label: "Syllabus tracking",
        short: "Syllabus",
        icon: Target,
      },
      {
        path: "/teacher/examinations",
        label: "Examinations",
        short: "Exams",
        icon: FileSpreadsheet,
      },
      {
        path: "/teacher/performance",
        label: "Student performance",
        short: "Performance",
        icon: TrendingUp,
      },
    ],
  },
  {
    id: "responsibilities",
    title: "RESPONSIBILITIES",
    items: [
      {
        path: "/teacher/tasks",
        label: "My tasks",
        short: "Tasks",
        icon: CheckSquare,
      },
      {
        path: "/teacher/my-attendance",
        label: "My attendance",
        short: "My Attendance",
        icon: UserCheck,
      },
      {
        path: "/teacher/leave",
        label: "Leave management",
        short: "Leave",
        icon: CalendarOff,
      },
    ],
  },
  {
    id: "communication",
    title: "COMMUNICATION",
    items: [
      {
        path: "/teacher/calendar",
        label: "Academic calendar",
        short: "Calendar",
        icon: CalendarRange,
      },
      {
        path: "/teacher/notices",
        label: "Notices & notifications",
        short: "Notices",
        icon: Megaphone,
        matchPaths: ["/teacher/notices", "/teacher/notifications"],
      },
      {
        path: "/teacher/communication",
        label: "Parent communication",
        short: "Messages",
        icon: MessageSquare,
      },
    ],
  },
  {
    id: "professional",
    title: "PROFESSIONAL",
    items: [
      {
        path: "/teacher/salary",
        label: "Salary & payslips",
        short: "Salary",
        icon: Wallet,
      },
      {
        path: "/teacher/reports",
        label: "My reports",
        short: "Reports",
        icon: BarChart3,
      },
    ],
  },
  {
    id: "account",
    title: "ACCOUNT",
    items: [
      { path: "/teacher/profile", label: "My profile", icon: UserRound },
      { path: "/teacher/settings", label: "Settings", icon: Settings2 },
    ],
  },
];

export const navItems = navGroups.flatMap((group) => group.items);
