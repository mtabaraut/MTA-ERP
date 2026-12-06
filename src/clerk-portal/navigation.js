import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpenCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Contact,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  IdCard,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Percent,
  ReceiptText,
  School,
  Settings2,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";

export const CLERK_NAV_GROUPS = [
  {
    group: "Overview",
    items: [
      { path: "dashboard", label: "Dashboard", icon: LayoutDashboard, perm: null },
      { path: "my-requests", label: "My Requests", icon: ListChecks, perm: null },
    ],
  },
  {
    group: "Students & Admissions",
    items: [
      { path: "students", label: "All Students", icon: Users, perm: "students.view" },
      { path: "students/register", label: "Register Student", icon: UserPlus, perm: "students.create" },
      { path: "admissions", label: "Admissions & Enquiries", icon: BookOpenCheck, perm: "students.create" },
      { path: "parents", label: "Parent Directory", icon: Contact, perm: "guardians.view" },
      { path: "documents", label: "Student Documents", icon: FolderOpen, perm: "documents.manage" },
    ],
  },
  {
    group: "Fees & Finance",
    items: [
      { path: "fees/dashboard", label: "Fee Dashboard", icon: Wallet, perm: "fees.view" },
      { path: "fees/collect", label: "Collect Fees", icon: IndianRupee, perm: "fees.collect" },
      { path: "fees/accounts", label: "Student Fee Accounts", icon: CreditCard, perm: "fees.view" },
      { path: "fees/structures", label: "Fee Structures", icon: FileSpreadsheet, perm: ["fees.configure", "fees.view"] },
      { path: "fees/instalments", label: "Fee Instalments", icon: CalendarClock, perm: "fees.view" },
      { path: "fees/outstanding", label: "Outstanding Fees", icon: Bell, perm: "fees.view" },
      { path: "fees/payments", label: "Payment History", icon: CheckCircle2, perm: "fees.view" },
      { path: "fees/receipts", label: "Fee Receipts", icon: ReceiptText, perm: ["fees.receipt.generate", "fees.view"] },
      { path: "fees/concessions", label: "Concessions & Refunds", icon: Percent, perm: ["fees.concession.request", "fees.refund.request", "fees.view"] },
      { path: "fees/daily-collection", label: "Daily Collection", icon: BarChart3, perm: "fees.view" },
      { path: "fees/reports", label: "Fee Reports", icon: FileText, perm: ["reports.export", "fees.view"] },
    ],
  },
  {
    group: "Academics",
    items: [
      { path: "classes", label: "Classes & Sections", icon: School, perm: ["classes.create", "sections.create"] },
      { path: "teachers", label: "Teacher Directory", icon: GraduationCap, perm: "teachers.view" },
      { path: "timetable", label: "Timetable Management", icon: CalendarClock, perm: "timetable.view" },
      {
        path: "examinations",
        label: "Examinations",
        icon: FileSpreadsheet,
        perm: ["examinations.create", "examinations.edit", "examinations.schedule", "examinations.monitor", "marks.view", "results.view"],
      },
      { path: "examinations/schedules", label: "Exam Schedules & Date Sheets", icon: CalendarDays, perm: ["examinations.schedule", "examinations.monitor"] },
      { path: "examinations/marks", label: "Marks Monitoring", icon: CheckCircle2, perm: ["examinations.monitor", "marks.view"] },
      { path: "examinations/results", label: "Results & Report Cards", icon: FileCheck2, perm: ["results.view", "results.export"] },
    ],
  },
  {
    group: "Attendance",
    items: [
      { path: "attendance/students", label: "Student Attendance", icon: ClipboardCheck, perm: "attendance.view" },
      { path: "attendance/staff", label: "Staff Attendance", icon: UserCheck, perm: "attendance.view" },
    ],
  },
  {
    group: "Certificates & Records",
    items: [
      { path: "certificates", label: "Certificates", icon: Award, perm: "certificates.generate" },
      { path: "id-cards", label: "ID Cards", icon: IdCard, perm: ["students.view", "certificates.generate"] },
    ],
  },
  {
    group: "Communication & Events",
    items: [
      { path: "notices", label: "Notices & Circulars", icon: Megaphone, perm: null },
      { path: "calendar", label: "Academic Calendar", icon: CalendarDays, perm: null },
    ],
  },
  {
    group: "Reports & Administration",
    items: [
      { path: "reports", label: "Administrative Reports", icon: BarChart3, perm: "reports.export" },
      { path: "activity", label: "My Activity & Audit", icon: Activity, perm: null },
      { path: "profile", label: "Profile & Permissions", icon: UserRound, perm: null },
      { path: "settings", label: "Preferences", icon: Settings2, perm: null },
    ],
  },
];

export const ALL_CLERK_NAV_ITEMS = CLERK_NAV_GROUPS.flatMap((g) => g.items);
