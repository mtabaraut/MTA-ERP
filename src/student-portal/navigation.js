import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  IdCard,
  IndianRupee,
  LayoutDashboard,
  LibraryBig,
  NotebookPen,
  ReceiptText,
  Settings2,
  UserRound,
} from "lucide-react";

export const STUDENT_NAV_GROUPS = [
  {
    group: "Overview",
    items: [
      { path: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    group: "Academics",
    items: [
      { path: "attendance", label: "My Attendance", icon: CalendarCheck2 },
      { path: "timetable", label: "My Timetable", icon: CalendarClock },
      { path: "syllabus", label: "My Syllabus", icon: LibraryBig },
      { path: "teachers", label: "My Teachers", icon: GraduationCap },
    ],
  },
  {
    group: "Learning",
    items: [
      { path: "assignments", label: "Assignments & Homework", icon: NotebookPen },
      { path: "materials", label: "Study Materials", icon: BookOpen },
    ],
  },
  {
    group: "Examinations",
    items: [
      { path: "examinations", label: "Examination Schedule", icon: FileSpreadsheet },
      { path: "results", label: "My Results", icon: FileCheck2 },
    ],
  },
  {
    group: "Finance",
    items: [
      { path: "fees", label: "My Fees", icon: IndianRupee },
      { path: "fees/history", label: "Payment History", icon: CreditCard },
      { path: "fees/receipts", label: "Fee Receipts", icon: ReceiptText },
    ],
  },
  {
    group: "School",
    items: [
      { path: "notices", label: "Notices", icon: Bell },
      { path: "calendar", label: "Academic Calendar", icon: CalendarDays },
      { path: "documents", label: "My Documents", icon: FolderOpen },
      { path: "id-card", label: "Digital ID Card", icon: IdCard },
    ],
  },
  {
    group: "Account",
    items: [
      { path: "profile", label: "My Profile", icon: UserRound },
      { path: "notifications", label: "Notifications", icon: Award },
      { path: "settings", label: "Settings", icon: Settings2 },
    ],
  },
];
