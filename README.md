# Mother Teresa Academy · School ERP (Teacher Portal Phases 1–3)

A responsive, multi-portal React + Vite School ERP workspace for **Mother Teresa Academy, Baraut**. The repository is structured into four portal namespaces (`teacher-portal`, `student-portal`, `admin-portal`, `clerk-portal`) sharing a unified design system, routing shell, and central Firebase readiness configuration.

At this stage, **Teacher Portal Phases 1, 2, and 3** are fully implemented as a frontend prototype backed by synthetic mock services and `localStorage`. The Student, Admin, and Clerk portals are scaffolded with entry points and Coming Soon views for future phases.

## Run locally

Use Node.js 22.12 or newer and npm:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, click **Open demo dashboard**, or sign in with the synthetic demo account:

| Sign-in field | Demo value |
| --- | --- |
| Employee ID | `MTA-014` |
| Email | `meera@academy.example` |
| Password | `TeacherDemo1` |

To build and preview the production bundle:

```sh
npm run build
npm run preview
```

## Implemented Teacher Portal Modules

### Phase 1 — Core Classroom Operations
- **Authentication & Role Shell (`/teacher/login`)**: Email/employee ID login, remember-me (`localStorage` vs `sessionStorage`), protected routes, return-to-origin redirect, logout, and recovery explanation.
- **Dashboard (`/teacher/dashboard`)**: Prioritised overview of today's timetable, student attendance, personal demo attendance punch, pending tasks, upcoming homework/exam deadlines, important notices, unread parent messages, and expandable analytics.
- **My Classes (`/teacher/classes`, `/teacher/classes/:classId`)**: Assigned class cards, grid/list views, searchable student directory, and read-only student profiles.
- **Student Attendance (`/teacher/attendance`, `/teacher/attendance/history`)**: Daily register marking (`Present`, `Absent`, `Late`), bulk mark present, draft saving, locked submission, history filters, and correction requests.
- **My Timetable (`/teacher/timetable`)**: Daily timeline and weekly grid with print stylesheet (`Save as PDF`).
- **Homework & Assignments (`/teacher/homework`, `/teacher/homework/create`, `/teacher/homework/:id`)**: Create, draft, publish, edit, archive, delete drafts, attachment previews, and per-student submission tracking.
- **Profile & Settings (`/teacher/profile`, `/teacher/settings`)**: Employment details, editable contact info, photo preview, Light/Dark/System theme, language preference architecture, and per-module notification toggles.

### Phase 2 — Academic Management
- **Syllabus Tracking (`/teacher/syllabus`, `/teacher/syllabus/:syllabusId`)**: Dynamic chapter/topic progress calculation, delay detection, accordion chapter views, topic status updates, teaching resource attachments, progress history, and analytics charts.
- **Examinations & Marks (`/teacher/examinations`, `/teacher/examinations/:examId`, `/teacher/examinations/:examId/marks`)**: Configurable assessment components and grading scales, keyboard-navigable desktop marks grid, dedicated student-by-student mobile marks entry, strict validation (`0` vs missing, `Absent`, `Exempt`), auto-saved local drafts, locked submission workflow, and correction requests.
- **Student Performance Analytics (`/teacher/performance`, `/teacher/performance/student/:studentId`)**: Cross-module metrics from attendance, homework, and exams, responsive Recharts visualizations, supportive progress indicators, and persistent teacher support notes.
- **Academic Calendar (`/teacher/calendar`)**: Monthly, weekly, daily agenda, and upcoming views combining school events with derived homework, exam, marks, syllabus, task, leave, and PTM entries, plus editable personal reminders.
- **Notices & Notifications (`/teacher/notices`, `/teacher/notices/:noticeId`, `/teacher/notifications`)**: Categorised circulars, acknowledgement persistence, and unified notification centre with archive and module deep-links.

### Phase 3 — Responsibilities, Communication & Reporting
- **My Tasks & Responsibilities (`/teacher/tasks`, `/teacher/tasks/create`, `/teacher/tasks/:taskId`)**: Management-assigned tasks and teacher-created custom tasks with List & Kanban views (compact status-filtered list on mobile), derived overdue indicators, progress tracking, completion evidence, and simulated review feedback.
- **Staff Attendance (`/teacher/my-attendance`, `/teacher/my-attendance/history`, `/teacher/my-attendance/corrections`)**: Demo local check-in/check-out with working duration, late/early flags, monthly logs, and correction requests.
- **Staff Leave Management (`/teacher/leave`, `/teacher/leave/apply`, `/teacher/leave/:applicationId`)**: Configurable leave policies/balances, weekend/holiday-aware working day calculation, overlap protection, timetable affected-period handover notes, draft/withdraw/cancellation workflows, and calendar sync for approved leave.
- **Parent Communication (`/teacher/communication`, `/teacher/communication/:conversationId`, `/teacher/communication/meetings`)**: Simulated school-channel inbox restricted to authorised guardians of assigned students, editable message templates, drafts, attachments, archiving, and PTM meeting notes/follow-ups.
- **Salary & Payslips (`/teacher/salary`, `/teacher/salary/:payslipId`)**: Read-only synthetic payroll history (not persisted to `localStorage`), printable payslip sheet, and downloadable watermarked sample PDF generation.
- **Teacher Reports (`/teacher/reports`, `/teacher/reports/:reportType`)**: Academic, administrative, and professional overview reports with Recharts visualizations, filters, print view, CSV export, and PDF download.

## Architecture & Future Firebase Integration

- **Four-Portal Structure:** `src/teacher-portal/`, `src/student-portal/`, `src/admin-portal/`, `src/clerk-portal/`, plus `src/shared/` and `src/config/firebase/`.
- **Firebase Readiness:** See [docs/FIREBASE_INTEGRATION.md](docs/FIREBASE_INTEGRATION.md) for proposed Firestore collections, security rules requirements, Storage rules, FCM integration, and backend-only operations.

## Verification

```sh
npm run lint
npm test
npm run build
```

With the local preview or dev server running:

```sh
npm run test:browser
```
