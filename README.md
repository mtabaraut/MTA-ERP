# Mother Teresa Academy · School ERP

The Super Admin and Teacher portals share one versioned school database in this React and Vite application. Clerk and Student accounts can sign in to their portal placeholders. This local prototype uses synthetic records and browser storage.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the Vite address printed in the terminal. Add the sign-in path for the portal you want.

| Workspace | Sign-in path | Demo login ID | Demo password |
| --- | --- | --- | --- |
| Super Admin | `/admin/login` | `admin` | `AdminDemo1` |
| Seeded teacher | `/teacher/login` | `MTA-014` or `meera@academy.example` | `TeacherDemo1` |
| Registered teacher, clerk or student | `/teacher/login` | ID from the registration dialog | Temporary password shown at creation |

**Open demo dashboard** opens the seeded account for the selected login page. A newly registered user should enter their credentials and choose **Sign in**. Role routing opens their own workspace. **Remember me** retains the session across browser restarts. Leave it unchecked when testing another account in a separate tab.

## Try the connected workflow

1. Sign in as Super Admin. Under **Teachers**, choose **Add teacher**, complete registration and copy the credentials from the confirmation dialog.
2. In **Academic management**, choose a session, section, class and subject. The seeded current session already includes Class IX, section A and Mathematics. Class records represent a particular session and section.
3. Open **Teacher allocation → Assign teacher**. Select the teacher, class and subject. Registration also supports an initial allocation.
4. Choose **Students → Register student**, select the same class and complete the review. The student account and enrolment are created together.
5. Open **Portal access**, select the teacher and choose **Preview Mode** to inspect the roster. **Administrative Mode** records actions on behalf of the teacher. Both banner exit controls restore the administrator workspace.
6. Sign out and sign in as the registered teacher. Open **My classes** or **Student attendance** to see the student. Submit attendance, a lesson plan, marks, a task or a leave application. Return to Admin to inspect the register or review the submission in **Approval centre**.
7. Reopen the teacher workspace to see the decision or correction. A deactivated account loses access while its school records remain available.

The admin navigation also includes syllabus chapters and topics, timetable publishing, homework, staff attendance, leave entitlements, payroll, notices, reporting and audit history. Search in the header opens modules or individual records. Report exports use the active filters.

## Data and deployment

The application runs locally without Firebase credentials. Demo passwords use per-account PBKDF2 verifiers. The local database and audit history are editable by anyone who controls the browser profile. Use synthetic data only.

- [Shared data model and integration guide](docs/SHARED_WORKSPACE.md)
- [Firebase production requirements](docs/FIREBASE_INTEGRATION.md)
- [Implementation inventory and verification](docs/ADMIN_VERIFICATION.md)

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
- **My Tasks & Responsibilities (`/teacher/tasks`, `/teacher/tasks/:taskId`)**: Management-assigned tasks with List & Kanban views (compact status-filtered list on mobile), derived overdue indicators, progress tracking, completion evidence, and simulated review feedback.
- **Staff Attendance (`/teacher/my-attendance`, `/teacher/my-attendance/history`, `/teacher/my-attendance/corrections`)**: Demo local check-in/check-out with working duration, late/early flags, monthly logs, and correction requests.
- **Staff Leave Management (`/teacher/leave`, `/teacher/leave/apply`, `/teacher/leave/:applicationId`)**: Configurable leave policies/balances, weekend/holiday-aware working day calculation, overlap protection, timetable affected-period handover notes, draft/withdraw/cancellation workflows, and calendar sync for approved leave.
- **Parent Communication (`/teacher/communication`, `/teacher/communication/meetings`)**: Authorised Parent Contact Directory synced directly from shared Admin Portal student and guardian records, supporting live search/class/section filtering, multi-guardian selection, missing/invalid phone guards, native `tel:` Call and `https://wa.me/` WhatsApp actions (disabled in Preview Mode), and separate PTM meeting records.
- **Salary & Payslips (`/teacher/salary`, `/teacher/salary/:payslipId`)**: Published synthetic payroll history from the shared workspace, printable payslip sheet, and downloadable watermarked sample PDF generation.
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
npm run test:admin-browser
npm run test:exam-browser
```
