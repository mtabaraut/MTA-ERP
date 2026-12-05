# Super Admin implementation and verification

The local prototype provides an administrator workspace, shared demo authentication, role routing, teacher delegation and a versioned school database. The Admin navigation, directories, registration forms, academic configuration, approval centre, report exports and audit log use the same school records as the Teacher Portal.

## Executed checks

- All 30 service tests passed, including account creation with an initial assignment, rollback after conflicting allocations, and session-specific working days.
- ESLint completed with zero reported errors or warnings. The Vite production build completed successfully.
- Chrome passed 296 Admin route-and-width checks, one-time teacher credentials, both teacher access modes, the student placeholder preview, a teacher submission reviewed in the Admin approval centre, browser restart, cross-tab roster synchronization and live session revocation. The console assertion passed.
- The Teacher Portal suite passed 40 route checks at each of the eight requested widths, along with its Phase 1–3 workflow and console assertions.

## Verification coverage

The service suite exercises all twelve integration scenarios in the brief. The browser suite uses an isolated Chrome profile and synthetic accounts. It also opens concurrent Admin and Teacher tabs to check roster updates and immediate revocation. A persistent-profile restart checks that both the signed-in session and registered records survive closing the browser.

| Check | What it exercises |
| --- | --- |
| `npm test` | Original teacher service regressions, migration, account creation, assignments, enrolment history, attendance, examinations, lesson plans, leave, task review, payroll visibility, notices, scoped permissions, delegation and audit attribution |
| `npm run test:admin-browser` | Registration wizard and one-time credentials, teacher login, empty and assigned classes, roster, attendance, preview and administrative access, attributed action, reopening Chrome, theme persistence, cross-tab updates and revocation |
| Admin responsive matrix | 37 routes including directories, academic and staff modules, reports, settings and registration forms at 320, 375, 390, 430, 768, 1024, 1440 and 1920 pixels. Each check measures document overflow. |
| `npm run test:browser` | Original teacher login, navigation, daily workflows, legacy URLs, mobile navigation, settings and responsive route coverage |
| `npm run lint` and `npm run build` | ESLint and the Vite production bundle |

The cross-portal browser test registers the teacher and student, creates a class and subject, allocates the teacher and assigns a task through the rendered forms. It signs in as the teacher, submits the task, reviews it in the Admin approval centre and checks the feedback in the teacher tab. The cross-tab revocation check uses the shared services to perform its setup and asserts the resulting UI changes. Viewport coverage measures layout and route rendering. It does not individually exercise every administrative action at every width.

## Prototype limits

- Records and school audit history reside in the current browser profile. Another device or browser profile has its own workspace. Browser quota limits the amount of history and photo data.
- Credentials, role restrictions, delegated access and audit events are demonstrations. Local storage is opt-in browser state under the user's control. Production authorization requires a trusted backend.
- Staff and student information is synthetic. The seeded class register includes pre-existing pupils. An administrator can issue credentials to a seeded pupil on demand.
- Bulk admissions use CSV and display a preview. A partially imported batch keeps successful registrations and leaves the remaining rows available for correction. Temporary credential handoff is available during that import dialog.
- Document attachments keep local metadata. Preview URLs last for the current page session. Photos selected at registration are limited to 150 KB.
- The payroll ledger records synthetic calculations and payment status. Payslips can be published locally. External messages, bank transfers, Firebase services and complete Clerk and Student workspaces are outside this phase.
- The schedule uses the school timezone, Asia/Kolkata. Reports are browser-generated demonstration exports. PDF exports use the existing text-based PDF renderer, with limited support for non-Latin text.
- Use a browser with Web Locks for concurrent writes across tabs. Browsers without it serialize writes only within the active tab.

## Dashboard screenshots

[Desktop](qa/admin-desktop.png) · [Mobile](qa/admin-mobile.png) · [Dark mode](qa/admin-dark.png)

## Files changed

### Created

- [docs/ADMIN_VERIFICATION.md](../docs/ADMIN_VERIFICATION.md)
- [docs/SHARED_WORKSPACE.md](../docs/SHARED_WORKSPACE.md)
- [docs/qa/admin-dark.png](../docs/qa/admin-dark.png)
- [docs/qa/admin-desktop.png](../docs/qa/admin-desktop.png)
- [docs/qa/admin-mobile.png](../docs/qa/admin-mobile.png)
- [src/admin-portal/admin.css](../src/admin-portal/admin.css)
- [src/admin-portal/catalog.js](../src/admin-portal/catalog.js)
- [src/admin-portal/components/AcademicViews.jsx](../src/admin-portal/components/AcademicViews.jsx)
- [src/admin-portal/components/Forms.jsx](../src/admin-portal/components/Forms.jsx)
- [src/admin-portal/components/RecordActions.jsx](../src/admin-portal/components/RecordActions.jsx)
- [src/admin-portal/components/StaffAttendanceForm.jsx](../src/admin-portal/components/StaffAttendanceForm.jsx)
- [src/admin-portal/components/StudentImport.jsx](../src/admin-portal/components/StudentImport.jsx)
- [src/admin-portal/pages/Dashboard.jsx](../src/admin-portal/pages/Dashboard.jsx)
- [src/admin-portal/pages/Records.jsx](../src/admin-portal/pages/Records.jsx)
- [src/admin-portal/pages/Settings.jsx](../src/admin-portal/pages/Settings.jsx)
- [src/shared/components/PasswordForm.jsx](../src/shared/components/PasswordForm.jsx)
- [src/shared/constants/permissions.js](../src/shared/constants/permissions.js)
- [src/shared/database/database.js](../src/shared/database/database.js)
- [src/shared/database/teacherWorkspace.js](../src/shared/database/teacherWorkspace.js)
- [src/shared/services/adminService.js](../src/shared/services/adminService.js)
- [src/teacher-portal/pages/LessonPlans.jsx](../src/teacher-portal/pages/LessonPlans.jsx)
- [src/teacher-portal/services/lessonPlanService.js](../src/teacher-portal/services/lessonPlanService.js)
- [tests/admin-browser.mjs](../tests/admin-browser.mjs)
- [tests/admin-services.test.js](../tests/admin-services.test.js)

### Modified

- [README.md](../README.md)
- [docs/FIREBASE_INTEGRATION.md](../docs/FIREBASE_INTEGRATION.md)
- [package.json](../package.json)
- [src/admin-portal/routes/AdminRoutes.jsx](../src/admin-portal/routes/AdminRoutes.jsx)
- [src/config/firebase/config.js](../src/config/firebase/config.js)
- [src/routes/AppRoutes.jsx](../src/routes/AppRoutes.jsx)
- [src/shared/components/PortalComingSoon.jsx](../src/shared/components/PortalComingSoon.jsx)
- [src/shared/components/PortalSwitcher.jsx](../src/shared/components/PortalSwitcher.jsx)
- [src/shared/components/ui/index.jsx](../src/shared/components/ui/index.jsx)
- [src/shared/context/AuthContext.jsx](../src/shared/context/AuthContext.jsx)
- [src/shared/context/ThemeContext.jsx](../src/shared/context/ThemeContext.jsx)
- [src/shared/services/authService.js](../src/shared/services/authService.js)
- [src/shared/styles/tokens.css](../src/shared/styles/tokens.css)
- [src/shared/utils/dates.js](../src/shared/utils/dates.js)
- [src/shared/utils/exportUtils.js](../src/shared/utils/exportUtils.js)
- [src/shared/utils/storage.js](../src/shared/utils/storage.js)
- [src/teacher-portal/TeacherPortal.jsx](../src/teacher-portal/TeacherPortal.jsx)
- [src/teacher-portal/components/navigation.js](../src/teacher-portal/components/navigation.js)
- [src/teacher-portal/context/TeacherPortalContext.jsx](../src/teacher-portal/context/TeacherPortalContext.jsx)
- [src/teacher-portal/data/mockPayroll.js](../src/teacher-portal/data/mockPayroll.js)
- [src/teacher-portal/layouts/TeacherLayout.jsx](../src/teacher-portal/layouts/TeacherLayout.jsx)
- [src/teacher-portal/pages/Attendance.jsx](../src/teacher-portal/pages/Attendance.jsx)
- [src/teacher-portal/pages/Classes.jsx](../src/teacher-portal/pages/Classes.jsx)
- [src/teacher-portal/pages/Homework.jsx](../src/teacher-portal/pages/Homework.jsx)
- [src/teacher-portal/pages/Login.jsx](../src/teacher-portal/pages/Login.jsx)
- [src/teacher-portal/pages/Profile.jsx](../src/teacher-portal/pages/Profile.jsx)
- [src/teacher-portal/pages/Timetable.jsx](../src/teacher-portal/pages/Timetable.jsx)
- [src/teacher-portal/pages/examinations/MarksEntry.jsx](../src/teacher-portal/pages/examinations/MarksEntry.jsx)
- [src/teacher-portal/pages/leave/LeaveDetails.jsx](../src/teacher-portal/pages/leave/LeaveDetails.jsx)
- [src/teacher-portal/pages/notices/NoticeDetails.jsx](../src/teacher-portal/pages/notices/NoticeDetails.jsx)
- [src/teacher-portal/pages/notices/Notices.jsx](../src/teacher-portal/pages/notices/Notices.jsx)
- [src/teacher-portal/pages/payroll/SalaryOverview.jsx](../src/teacher-portal/pages/payroll/SalaryOverview.jsx)
- [src/teacher-portal/routes/TeacherRoutes.jsx](../src/teacher-portal/routes/TeacherRoutes.jsx)
- [src/teacher-portal/services/attendanceService.js](../src/teacher-portal/services/attendanceService.js)
- [src/teacher-portal/services/calendarService.js](../src/teacher-portal/services/calendarService.js)
- [src/teacher-portal/services/communicationService.js](../src/teacher-portal/services/communicationService.js)
- [src/teacher-portal/services/examinationService.js](../src/teacher-portal/services/examinationService.js)
- [src/teacher-portal/services/homeworkService.js](../src/teacher-portal/services/homeworkService.js)
- [src/teacher-portal/services/leaveService.js](../src/teacher-portal/services/leaveService.js)
- [src/teacher-portal/services/marksService.js](../src/teacher-portal/services/marksService.js)
- [src/teacher-portal/services/meetingService.js](../src/teacher-portal/services/meetingService.js)
- [src/teacher-portal/services/noticeService.js](../src/teacher-portal/services/noticeService.js)
- [src/teacher-portal/services/payrollService.js](../src/teacher-portal/services/payrollService.js)
- [src/teacher-portal/services/performanceService.js](../src/teacher-portal/services/performanceService.js)
- [src/teacher-portal/services/staffAttendanceService.js](../src/teacher-portal/services/staffAttendanceService.js)
- [src/teacher-portal/services/store.js](../src/teacher-portal/services/store.js)
- [src/teacher-portal/services/taskService.js](../src/teacher-portal/services/taskService.js)
- [src/teacher-portal/utils/records.js](../src/teacher-portal/utils/records.js)
- [tests/services.test.js](../tests/services.test.js)

The workspace also had pre-existing edits in `src/shared/styles/global.css` and `tests/browser.mjs`. These were retained.
