# School ERP cloud integration audit

## Release decision

Keep this build in staging. Local Firebase Emulator Suite results establish the registration path across independent browser profiles. They do not establish continuity with an existing production database, delivery through a real mailbox, or private Cloudinary delivery. No production deployment, account migration, billing change or asset deletion was performed.

## Root causes

Both registration entry points created a browser-generated placeholder Auth UID. A JSON school database was written to localStorage when Firebase configuration was incomplete. In cloud mode the login service attempted to hydrate school collections before authentication, and the staff path could fall back to a browser password verifier. A generated UID in a profile is insufficient to establish a Firebase Auth account. Fresh devices could therefore have neither the local profile nor a usable identity. These defects were found in source. The configuration and historical records of the affected hosted instance were unavailable for inspection.

The previous Firestore wildcard overlapped specific rules and admitted broader reads and writes. The reset function generated a link without sending it. Legacy photo and attachment paths could use an unsigned upload preset, local IndexedDB, base64 or temporary browser URLs. A photo update could upload bytes before checking the clerk's permission. The workspace migration could replace mixed real and demo records on read.

## Changes and module status

| Area | Status | Evidence or outstanding work |
|---|---|---|
| Admin registration, Clerk directory, Student login | Fixed and tested | Admin form in Chrome, Admin SDK lookup of Auth UID and linked student, guardian and enrolment records, independent signed-in Clerk browser, and student sign-in from a clean profile. |
| Password setup | Fixed and tested | Previous credential rejected after password change. Real registered email is the Auth identity. The server resolves the mobile login privately and checks the password with Firebase Auth. |
| Role and record privacy | Partially working | Emulator tests check unrelated students, private login directory, role updates and academic/financial writes. Coverage of every allowed operation and account revocation scenario remains incomplete. |
| Shared Firestore data | Partially working | Role-specific server snapshots in memory. Admin still subscribes to whole operational collections. Large-directory server pagination and full parity for teacher and clerk modules are outstanding. |
| Payments and attendance | Partially working | Stable payment IDs, shared receipt documents, teacher allocation index and per-student projections. See verification below. Simultaneous independent payments and receipt numbering require contention testing. |
| Examinations, PDF results, notices, timetable | Partially working | Local domain tests exercise these modules. Live exam responsibility, publication, notices targeting and timetable workflows need additional scope/query and end-to-end coverage. |
| Assignments, submissions and evaluation | Partially working | Upload and delivery implemented for homework and submissions. Full student submission transaction and teacher feedback permissions still need cloud verification. |
| Student photos and private files | Configuration required | Functions validate binary signatures, record upload intent, request authenticated Cloudinary storage and issue short-lived delivery links. Official photo changes update the student and retire the previous reference transactionally. A staging Cloudinary account is required to verify replacement, delivery, signed URL expiry and orphan cleanup. |
| Staff records, payroll, leave, syllabus, tasks and other media | Partially working | Available local domain tests do not cover every cloud write or recipient. Several legacy attachment call sites still need an authorised record scope. |
| Existing-data migration | Partially working | Read-only inventory implemented. No genuine device backup, remote account inventory, approved import manifest, production backup or validated apply/resume operation available. |
| Hosted deployment and physical devices | Not tested | Isolated browsers on one computer and local Firebase emulators only. |

## Implementation map

- Identity and provisioning: functions/identity.js, functions/index.js, src/shared/services/authService.js, studentAccountService.js, adminService.js and clerkAdmissionsService.js. The backend reserves a mobile identifier and a retry job, creates a deterministic UID, and writes linked records atomically. An email collision does not adopt another account. A pending job after Auth creation needs reconciliation. A retry after loss of the one-time password requires an authorised reset.
- Portal wiring: src/config/firebase/index.js, src/shared/context/AuthContext.jsx, src/shared/database/database.js, cloudWorkspace.js, teacherWorkspace.js, src/teacher-portal/services/firestoreSync.js, src/admin-portal/catalog.js, admin registration fields and the Clerk registration and fee pages.
- File handling: functions/assets.js, src/shared/services/privateAssets.js, fileService.js, studentPhotoService.js, studentPortalService.js, shared UI components and the homework/submission forms. Existing assets are preserved. Old public URLs are not retroactively private.
- Projection and security: functions/projections.js, firestore.rules, firebase.json. Teacher class access uses teacherAccess documents. A student sees a separate studentAttendance document containing only their own mark. Existing allocations and attendance need projection backfill. Time-bound allocations also need expiry reconciliation without relying solely on assignment write triggers.
- Local migration inventory and verification: functions/migration-preview.mjs, tests/cloud-browser.mjs, tests/integrations.test.js and the existing service suites. Functions dependencies are pinned in functions/package-lock.json.

## Collections and indexes

Identity writes use users keyed by Firebase UID, students, teachers, clerks, studentEnrollments, guardianRelationships, studentAuthDirectory, staffLoginDirectory, idempotencyRequests, auditLogs and authRateLimits. Media records use schoolAssets. Academic and financial records retain their existing names. The operational inventory is WORKSPACE_COLLECTION_KEYS in src/teacher-portal/services/firestoreSync.js. Auth roles and permission grants come from the protected user document. The browser no longer needs to fetch a school directory before signing in. Duplicate guardian contact details must not be used to attach two students to one Firebase email identity.

The exercised queries use document IDs, single-field equality or equality conjunctions. Production composite indexes remain unverified. The emulator does not establish production index availability. Capture any failed-precondition index link against staging before release.

## Configuration, migration and cost

Use the same Firebase web project for every portal. Set VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_AUTH_DOMAIN and VITE_FIREBASE_APP_ID. Optional SDK settings include VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID and VITE_FIREBASE_VAPID_KEY. VITE_FIREBASE_EMULATORS=true is accepted only for a development build using a demo project. Set FIREBASE_WEB_API_KEY in the Functions runtime for the same project. Store CLOUDINARY_URL in Functions Secret Manager. SCHOOL_UPLOAD_MAX_BYTES may lower the attachment limit. Never put server credentials in Vite variables.

Enable Email/Password sign-in, configure authorised domains and verification/reset templates, provision a trusted initial administrator with a matching users/{uid} record, configure Firestore, and deploy reviewed functions and rules together to staging. Set up authenticated Cloudinary delivery and remove any unrestricted unsigned upload preset after inventorying existing consumers. Exercise PDF and raw-file delivery with the account's actual restrictions.

Preserve the original device and its IndexedDB files. Export the legacy mta.teacher.workspace.v1 value to an access-controlled encrypted backup. Treat that backup as sensitive. Export Firestore and Auth independently and retain matching timestamps. With a read-only identity run node functions/migration-preview.mjs PROJECT_ID PRIVATE_WORKSPACE_EXPORT.json. Review aggregate differences, reconcile UID, email, mobile, enrolment and file identity privately, separate demo records, and approve a precise import manifest. Do not import local password verifiers. Preserve existing Auth UIDs. Verify restores and a dry run in staging before authorising writes.

Functions deployment, Secret Manager, Firestore reads/writes, trigger fan-out, exports and Cloudinary storage/delivery can incur charges. No paid service was enabled. Verify the intended account, plans, budgets and limits with the school before deployment.

## Verification results

The production bundle built successfully. ESLint passed and all 54 service/integration tests passed. The service suites include synthetic local fixtures and mocked uploads.

The emulator browser run passed the following distinct checks:

1. Admin registered a synthetic student through the form. Firebase Admin SDK reads confirmed the Auth account and UID, student, guardian and enrolment. A separate Clerk browser saw the new student.
2. A fresh browser signed in with the mobile number and changed password. The former temporary password failed.
3. The Auth emulator produced a reset code for the verified test address. Applying it changed the accepted password. External email delivery remains untested.
4. The Clerk payment operation was retried with the same key. One payment existed in Firestore and the student session received a receipt.
5. A Teacher with an assignment saw the roster and submitted attendance. The student session received its private attendance projection.
6. Direct SDK-equivalent Firestore requests from the student session were denied for an unrelated student, private identifier directory, rate-limit data, role escalation, fee modification and marks modification.

Outstanding mandatory tests include a real Cloudinary photo, full examination publication and PDF, the assignment attachment round trip, failure injection at each provider boundary, broad role-by-role allowed actions, and staged migration. No staging provider configuration or approved recovery inbox was available during this run. Re-run tests/cloud-browser.mjs against the local demo-mta-audit emulator suite with the Vite emulator build on port 5188. The test writes synthetic records exclusively in the demo project.
