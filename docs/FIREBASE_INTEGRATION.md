# Firebase (Firestore) & Cloudinary Integration Guide — MTA-ERP

> **Status:** Firebase SDK (`firebase`) + Firestore sync and Cloudinary unsigned image/file uploads are wired in code. Provide your project credentials in `.env.local` to activate live cloud persistence; without `.env.local`, the app gracefully runs in local demo mode.

---

## 1. Central Firebase & Cloudinary Configuration

All four portals (`teacher-portal`, `student-portal`, `admin-portal`, `clerk-portal`) share two central configuration roots:

- [`src/config/firebase/config.js`](../src/config/firebase/config.js) & [`src/config/firebase/index.js`](../src/config/firebase/index.js) — validates `VITE_FIREBASE_*` environment variables, initializes Firebase App / Firestore / Auth, and exports canonical `FIRESTORE_COLLECTIONS`.
- [`src/config/cloudinary/config.js`](../src/config/cloudinary/config.js) & [`src/config/cloudinary/index.js`](../src/config/cloudinary/index.js) — validates `VITE_CLOUDINARY_*` environment variables and provides `uploadToCloudinary` and `buildCloudinaryImageUrl`.

### Environment variables for a future Firebase adapter

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_VAPID_KEY=

VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=
VITE_CLOUDINARY_FOLDER=mta-erp
```

Never place Firebase Admin SDK service-account keys or server secrets in `VITE_*` variables.

---

## 2. Mock Services to Replace

| Mock Service | Responsibility | Target Firebase Service |
| --- | --- | --- |
| `src/shared/services/authService.js` | Demo sign-in, session persistence | Firebase Authentication + Custom Claims (`role`) |
| `src/shared/services/fileService.js` | File validation, object-URL previews | Firebase Storage (`uploadBytesResumable`, signed/auth URLs) |
| `src/teacher-portal/services/store.js` | Local snapshot (`mta.teacher.workspace.v1`) | Firestore listeners (`onSnapshot`) + batched writes |
| `src/teacher-portal/services/teacherService.js` | Contact updates, preferences | Firestore `teachers/{teacherId}` & `users/{uid}` |
| `src/teacher-portal/services/attendanceService.js` | Student registers & corrections | Firestore `attendance` & `attendanceCorrectionRequests` |
| `src/teacher-portal/services/homeworkService.js` | Homework CRUD & tracking | Firestore `homework`, `homeworkSubmissions` + Storage |
| `src/teacher-portal/services/syllabusService.js` | Topic status & progress history | Firestore `syllabusTopics`, `syllabusChapters`, `syllabusProgress` |
| `src/shared/services/clerkFeeService.js` | Integer-paise student fee ledgers, receipts, concessions, refunds | Firestore transactional collections (`feeStructures`, `studentFeeAssessments`, `feePayments`, `paymentAllocations`, `feeReceipts`, `feeConcessionRequests`, `feeRefundRequests`) + Cloud Functions |
| `src/shared/services/clerkAdmissionsService.js` | Student lifecycle, admissions enquiries & application conversion | Firestore `students`, `studentEnrollments`, `guardianRelationships`, `admissionEnquiries`, `admissionApplications` |
| `src/shared/services/clerkOperationsService.js` | Clerk timetables, exam date sheets, certificates, documents, notices | Firestore `timetables`, `examSchedules`, `certificateRecords`, `studentDocuments`, `idCardHistory`, `notices` |
| `src/shared/services/studentPortalService.js` | Scoped student workspace, assignment submissions, bookmarks, correction/document requests | Firestore student-scoped rules (`assignmentSubmissions`, `assignmentSubmissionVersions`, `assignmentEvaluations`, `learningResources`, `studentProfileCorrectionRequests`, `studentDocumentRequests`) |
| `src/shared/services/studentPhotoService.js` | Official student profile photo upload/remove (Admin & Clerk only) | Firebase Storage `student-photos/{studentId}/` with Storage Rules blocking student self-writes |
| `src/shared/storage/localBlobStore.js` | Prototype IndexedDB local file/photo storage | Firebase Storage (`assignments/...`, `submissions/...`, `learning-resources/...`, `student-photos/...`); note local IndexedDB files do not sync across devices |
| `src/shared/services/examinationService.js` | Admin & authorised clerk exam lifecycle, monitoring, finalisation, publication | Firestore `examinations`, `examinationClasses`, `examinationSubjects`, `examinationResponsibilities`, `examinationStudentRoster`, `examinationResults`, `resultVersions` + Cloud Functions |
| `src/teacher-portal/services/examinationService.js` | Scoped teacher responsibilities & schedules | Firestore queries on `examinationResponsibilities`, `examinations`, `assessmentComponents`, `gradingSchemes` |
| `src/teacher-portal/services/marksService.js` | Drafts, submissions, corrections | Firestore `studentMarks`, `examinationResponsibilities`, `marksSubmissions`, `marksCorrectionRequests`, `marksRevisionHistory` |
| `src/teacher-portal/services/performanceService.js` | Aggregated analytics & remarks | Firestore queries + `teacherRemarks` |
| `src/teacher-portal/services/calendarService.js` | Events & personal reminders | Firestore `academicEvents` + derived queries |
| `src/teacher-portal/services/noticeService.js` | Notices, acknowledgements, inbox | Firestore `notices`, `noticeAcknowledgements`, `notifications` + FCM |
| `src/teacher-portal/services/taskService.js` | Management tasks & submissions | Firestore `tasks`, `taskSubmissions`, `taskReviews` |
| `src/teacher-portal/services/staffAttendanceService.js` | Personal check-in/out & corrections | Cloud Functions (`serverTimestamp`) + `staffAttendance` |
| `src/teacher-portal/services/leaveService.js` | Leave balance & applications | Firestore `leaveTypes`, `leaveBalances`, `leaveApplications`, `leaveApprovals` |
| `src/teacher-portal/services/communicationService.js` | Parent contact directory (`tel:` / `https://wa.me/`) | Firestore `students` + `guardianRelationships` |
| `src/teacher-portal/services/meetingService.js` | PTM scheduling & notes | Firestore `parentTeacherMeetings` |
| `src/teacher-portal/services/payrollService.js` | Read-only salary & payslips | Restricted `payrollRecords` & `payslips` + signed PDF Storage |
| `src/teacher-portal/services/reportService.js` | Cross-module reports & exports | Firestore queries / Cloud Functions for confidential reports |

---

## 3. Proposed Firestore Collections & Key Relationships

All collections are defined in `FIRESTORE_COLLECTIONS` (`src/config/firebase/config.js`):

- **Identity & Academics:** `users`, `teachers`, `students`, `classes`, `sections`, `subjects`, `academicSessions`, `teacherAssignments`, `timetables`
- **Classroom:** `attendance`, `attendanceCorrectionRequests`, `homework`, `homeworkSubmissions`
- **Curriculum & Assessment:** `syllabi`, `syllabusChapters`, `syllabusTopics`, `syllabusProgress`, `examinations`, `examinationClasses`, `examinationSubjects`, `examinationResponsibilities`, `examinationStudentRoster`, `assessmentComponents`, `gradingSchemes`, `studentMarks`, `marksSubmissions`, `marksCorrectionRequests`, `marksRevisionHistory`, `examinationResults`, `resultVersions`, `teacherRemarks`
- **Responsibilities & HR (Teacher-scoped):** `tasks`, `taskSubmissions`, `taskReviews`, `staffAttendance`, `staffAttendanceCorrectionRequests`, `leaveTypes`, `leaveBalances`, `leaveApplications`, `leaveApprovals`
- **Communication:** `academicEvents`, `notices`, `noticeAcknowledgements`, `notifications`, `guardianRelationships`, `conversations`, `messages`, `parentTeacherMeetings`
- **Payroll & Reviews (Strictly Read-Only for Teachers):** `payrollRecords`, `payslips`, `teacherReviews`, `professionalRecords`

Standard relational keys across records: `id`, `academicSessionId`, `teacherId`, `classId`, `sectionId`, `subjectId`, `studentId`, `createdBy`, `createdAt`, `updatedAt`, `status`, `submittedAt`, `reviewedBy`, `reviewedAt`.

---

## 4. Authentication, RBAC & Security Rules Requirements

1. **Firebase Authentication & Custom Claims:**
   - Assign custom claims (`role`: `"teacher" | "student" | "admin" | "clerk"`, `teacherId`, `schoolId`) via Admin SDK / Cloud Functions.
   - Map employee ID sign-in through a trusted server endpoint rather than client-side lookups.
2. **Firestore Security Rules (Mandatory Server-Side Enforcement):**
   - Teachers can **read** only examination records where `examinationResponsibilities.responsibleTeacherId == request.auth.token.teacherId` and `examinations.status != "Draft"`.
   - Teachers **cannot write** to `examinations`, `examinationClasses`, `examinationSubjects`, `examinationStudentRoster`, `examinationResults`, `resultVersions`, `gradingSchemes`, `payrollRecords`, `payslips`, `teacherReviews`, `leaveApprovals`, `taskReviews`, `notices`, or school-wide `academicEvents`.
   - Teachers **cannot self-approve** `attendanceCorrectionRequests`, `staffAttendanceCorrectionRequests`, `marksSubmissions`, `examinationResponsibilities` (`status == "Approved" || status == "Locked"`), `tasks`, or `leaveApplications`.
   - Teachers can only write `studentMarks` for their own editable `examinationResponsibilities` (`status in ["Not Started", "In Progress", "Returned for Correction"]`) while the parent examination is not `Draft` or `Locked`.
   - Teacher parent contact queries (`students` and `guardianRelationships`) must restrict reads to active students inside the teacher's assigned `classId`s (`teacherAssignments`).
3. **Firebase Storage Rules:**
   - Restrict attachments by authenticated `uid`, `contentType`, and `size <= 5MB`.
   - Store payslip PDFs in admin-writable, teacher-read-only paths (`/payslips/{teacherId}/{payslipId}.pdf`).

---

## 5. Operations Requiring Trusted Backend (Cloud Functions / Server)

Do **not** rely solely on client-side code for:

1. **Official Staff Attendance Timestamps:** Server-side `FieldValue.serverTimestamp()` or biometric device webhook ingestion.
2. **Payroll Processing & Payslip Generation:** Server-side salary calculations, tax deductions, and signed payslip persistence.
3. **Approvals:** Leave approvals, task approvals, marks approvals, and attendance correction approvals.
4. **Official Notifications & Push Delivery:** Firebase Cloud Messaging (FCM) dispatch and external WhatsApp/SMS/Email gateways.
5. **Confidential Reports & Audit Logs:** Immutable server-written `auditLogs` for marks changes, attendance edits, payroll views, and exports.

---

## 6. Data Migration Strategy

1. Provision Firebase project, enable Auth, Firestore, Storage, and FCM.
2. Seed `academicSessions`, `subjects`, `classes`, `sections`, `teachers`, `students`, `teacherAssignments`, `leaveTypes`, and `gradingSchemes` via an admin import script.
3. Implement `firebase/` adapter modules implementing the exact async signatures of the existing `src/teacher-portal/services/*.js` files.
4. Preserve historical records by keying documents by `academicSessionId` instead of overwriting prior sessions.
5. Test all allow/deny paths using the **Firebase Emulator Suite** before enabling production school data.

## Super Admin production handoff

Provision the first administrator through a trusted server-side bootstrap operation with a documented operator and school scope. Authorised backend handlers should create each teacher, clerk or student identity, link its profile, assign approved claims and handle password resets and disabling. Reconcile partially completed account creation with an idempotency key. Keep Admin SDK credentials in the deployment's server identity or secret manager. [Firebase Admin user management](https://firebase.google.com/docs/auth/admin/manage-users)

Verify the caller's ID token, account status, school membership and permissions on every sensitive operation. Use coarse custom claims for roles and backend records for frequently changing teaching allocations. Record an explicit, expiring delegated session when an administrator opens a teacher workspace. Each write should check the real administrator, selected teacher, mode, entity and allocation. [Firebase custom claims and access control](https://firebase.google.com/docs/auth/admin/custom-claims)

Implement attendance corrections, mark revisions, payroll publication and approval decisions as transactions. Validate the prior workflow state, write server timestamps, preserve the prior values and append a server-owned audit event. Restrict audit alteration using backend IAM and retention policies. Verify upload metadata and document access before issuing short-lived access to sensitive files. Send FCM notifications from the backend after a successful commit.

Define backup retention, export recovery procedures and operator access before importing school records. Schedule Firestore backups and rehearse a restore into an isolated database. Verify profile, enrolment, allocation and approval relationships after recovery. [Firestore backup and restore](https://firebase.google.com/docs/firestore/backups)

---

## 7. Student ID Generation, Account Provisioning & Password Management Backend

The trusted server layer is defined in [`firebase.json`](../firebase.json), [`firestore.rules`](../firestore.rules), and [`functions/index.js`](../functions/index.js):

1. **Cloud Functions (`functions/index.js`):**
   - `provisionStudentAccount`: Idempotent callable that reserves the student's normalized unique mobile number as `studentId` via `studentAuthDirectory/{mobile}`, creates Firebase Auth accounts with Admin SDK (`createUser`) without replacing the Admin/Clerk browser session, assigns custom claims (`role`, `studentId`, `profileId`, `mustChangePassword`), and links `students/{profileId}` and `users/{uid}`.
   - `completeFirstLoginPasswordChange`: Clears `mustChangePassword` and updates custom claims & `passwordChangedAt` after Firebase Auth reauthentication and password update.
   - `adminResetStudentPassword`: Restricted to Super Admin and Clerks explicitly granted `students.resetPassword` (teachers and unauthorised clerks rejected); updates Auth password, calls `revokeRefreshTokens`, enforces `mustChangePassword: true`, and records an audit log without passwords.
   - `adminManageStudentAccount`: Supports activation, deactivation (`disabled: true` + `revokeRefreshTokens`), forced password change, and session revocation.
   - `requestStudentPasswordResetEmail`: Anti-enumeration callable that sends resets only when a student has a real `recoveryEmailVerified == true` email (never synthetic internal domains).
   - `bulkProvisionExistingStudents`: Admin-only migration preserving existing accounts, UIDs, and passwords while provisioning unprovisioned records.
2. **Firestore Security Rules (`firestore.rules`):**
   - Enforces `passwordSetupComplete()` so student accounts with `mustChangePassword == true` or `Disabled` status cannot read or mutate protected student records (`students`, `studentMarks`, `attendance`, `feeReceipts`, `assignmentSubmissions`, etc.).
   - Prevents students from altering their `role`, `studentId`, `authUid`, `accountStatus`, or `mustChangePassword` fields.
   - Denies public reads/writes on `studentAuthDirectory`, `studentCounters`, `idempotencyRequests`, `authRateLimits`, and `auditLogs`.
3. **Deployment Steps:**
   - Install dependencies inside `functions/`: `cd functions && npm install`
   - Deploy rules and functions: `firebase deploy --only firestore:rules,functions`
   - Never expose Firebase Admin SDK service-account keys in `.env.local` or `VITE_*` client bundles.
