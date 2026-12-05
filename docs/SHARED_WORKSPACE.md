# Shared school workspace

## Persistence and migration

Schema 2 retains the original `mta.teacher.workspace.v1` browser key so an existing installation can open its Phase 1–3 records in place. An empty workspace receives the synthetic fixture once. Migration fills missing phase collections, keeps original entity IDs and lesson plans, links the existing demo account, creates enrolment history and stores the original teacher's synthetic salary statements. A malformed JSON value or unsupported version is left in storage for recovery.

The database adapter reads the latest snapshot for each transaction and writes once after validation. Participating tabs use the browser's Web Locks API to serialize writes. The fallback serializes operations within a single JavaScript context. The writing tab receives a change event. Other tabs listen for storage events and revalidate the session and workspace. Browser storage quotas apply to the complete school snapshot, including audit history.

## Collections and relationships

| Domain | Records | Relationships |
| --- | --- | --- |
| Accounts | users, teachers, clerks, students, teacherPreferences | A user has one role and linked profile. Staff employee IDs and student admission numbers are distinct from internal record IDs. Reset and deactivation advance the account revision. |
| Admissions | students, guardianRelationships, studentEnrollments | A student keeps one ID across transfers. The enrolment records preserve class, session, roll and transfer history. A legacy student without credentials can receive an account from the detail dialog. |
| Academics | academicSessions, classes, sections, subjects, teacherAssignments | A class is a session-specific teaching group with a section. An allocation links that group, subject and teacher, and can have effective dates and a class-teacher responsibility. |
| Timetable | timetables | Periods reference the teacher, class, subject and session, with weekday, start/end and room. Check time overlaps before publishing. |
| Attendance | attendance, attendanceCorrectionRequests, staffAttendance, staffAttendanceCorrectionRequests | Each class/date register holds marks keyed by stable student ID. Staff records reference an employee and date. Corrections preserve the reason and before/after values in the audit log. |
| Curriculum | syllabi, syllabusChapters, syllabusTopics, syllabusProgress, lessonPlans | Topic progress belongs to an official topic and chapter. Lesson plans link to a teaching allocation and carry their own review state. |
| Assessment | examinations, examinationClasses, examinationSubjects, examinationResponsibilities, examinationStudentRoster, assessmentComponents, gradingSchemes, studentMarks, marksSubmissions, marksCorrectionRequests, marksRevisionHistory, examinationResults, resultVersions | Examinations span multiple classes and subjects. Each `(classId, subjectId)` has an assigned marks-entry responsibility (`Not Started`, `In Progress`, `Submitted`, `Returned for Correction`, `Approved`, `Locked`). Student marks reference the responsibility and optional assessment components. Finalised and published results store immutable versioned snapshots and support A4 PDF report cards. |
| Homework | homework, homeworkSubmissions | A submission belongs to one homework record and student. The assignment retains its original teacher. |
| Staff | tasks, taskSubmissions, taskReviews, taskActivity, leaveTypes, leaveBalances, leaveApplications, leaveApprovals, teacherReviews | Reviewed work and management feedback refer to the original record. Approved leave feeds the teacher calendar and staff attendance. |
| Salary | payrollRecords | Each monthly record contains the employee, synthetic earnings, deductions and publication state. A published record supplies the teacher's read-only payslip. |
| Communication | notices, noticeAcknowledgements, notifications, academicEvents, conversations, messages, parentTeacherMeetings | Notice read state and acknowledgements are scoped to individual teachers. In-app reminders derive from the recipient's accessible records. |
| Administration | settings, auditLogs | An audit entry identifies the authenticated actor, delegated teacher/clerk context, entity, timestamp, reason and relevant changes. Credential verifiers and temporary passwords are excluded. |
| Admissions & Fees (Clerk v1) | admissionEnquiries, admissionApplications, feeCategories, feeStructures, feeStructureVersions, studentFeeAssessments, feeInstalments, feePayments, paymentAllocations, feeReceipts, feeReceiptCancellationRequests, feeConcessionRequests, feeConcessions, feeRefundRequests, feeAdjustments | Fee ledgers compute balances strictly in integer paise (`assessments + lateFees - approvedConcessions - completedPayments + approvedRefunds`). Receipts, concessions, refunds and receipt cancellations retain an immutable trail and sync pending requests with Admin `Approval centre`. |
| Operations (Clerk v1) | certificateTemplates, certificateRecords, studentDocuments, examSchedules, idCardHistory, approvalRequests | Sample school certificates carry sequential IDs (`MTA/CERT/<year>/NNNN`); restricted types (such as Transfer Certificates) queue for Super Admin approval before issuance. |
| Learning & Student (Student v1) | assignmentSubmissions, assignmentSubmissionVersions, submissionAttachments, assignmentEvaluations, learningResources, resourceBookmarks, studentProfileCorrectionRequests, studentDocumentRequests, studentPreferences | Official student photos and uploaded assignment files store binaries inside browser IndexedDB (`mta.erp.blobs.v1`) via [localBlobStore.js](../src/shared/storage/localBlobStore.js) while keeping only metadata in `localStorage`. Submissions preserve version history and sync directly with Teacher homework evaluations. |

## How portal changes propagate

**Registration** commits a profile and account together. Student registration also commits enrolment and any guardian relationship. Temporary credentials are returned to the caller for one-time display. Seeded demonstration credentials are documented separately.

**Teacher access** begins with the signed-in profile or an explicit administrator context. The projection includes the active session's effective teaching allocations, eligible class rosters, scoped staff records and child records associated with accessible parent IDs. Ending an allocation removes class access. Administrators can still inspect historical records.

**Teacher writes** use the existing domain services against the scoped projection. The shared transaction merges the changed records, preserving other teachers' data. Preview mode blocks writes. Account permissions, submitted registers, approved marks and task review states are checked by the applicable service.

**Approvals** read pending work from the original records. A review changes the source status and stores feedback and audit history. Task and leave reviews also populate the existing teacher-facing history collections. A marks-correction approval reopens the marks submission for correction. An attendance-correction approval authorises a corrected resubmission. Administrators can also directly correct a register with a reason.

**Student and Clerk previews** retain the administrator identity and identify the selected profile in the placeholder banner. The delegated context has no management write access.

**Session scope** in the Admin header filters management views. Activating a session in Academic sessions sets the school's teacher-facing active session. A new session needs class records, teaching allocations and student enrolments. Existing sessions remain available for administrative history. A session can specify working weekdays and a vacation range. Leave calculations also account for calendar holidays.

**Future adapters** can retain the domain commands and teacher-facing record shapes. Move authority, timestamps, transactions, credential management and audit writes to the backend before introducing real school information. See the [Firebase integration guide](FIREBASE_INTEGRATION.md).
