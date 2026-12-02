# MTA-ERP — School ERP System Requirements

**Institution:** Mother Teresa Academy, Baraut (`motherteresaacademybaraut.in`)

---

## 1. Admin & Management Dashboard

Create a central dashboard for school management with a real-time overview of the entire school.

### Dashboard Displays
- Total students enrolled.
- Class-wise and section-wise student strength.
- Today’s student attendance.
- Absent students.
- Staff attendance.
- Total teachers and employees.
- Today’s fee collection.
- Total fee collected this month.
- Outstanding fee amount.
- Pending fee dues.
- Upcoming examinations.
- Upcoming events.
- Pending teacher tasks.
- Pending approvals.
- Student performance overview.
- Class-wise academic progress.
- Notifications and alerts.
- Admissions enquiries and conversion.
- Daily expense overview.

### Management Dashboard Features
- Filter data by academic session, month, class, and department.
- Click any statistic to see detailed records.
- Generate downloadable reports.
- Display graphs and trends.
- Show alerts for important matters.

---

## 2. User Accounts & Role-Based Access

The ERP must support multiple user roles.

### Required User Roles
1. Super Admin / Owner / Management
2. Principal
3. Academic Coordinator
4. Class Coordinator
5. Teacher
6. Accountant
7. Reception / Admission Office
8. Transport Manager
9. Librarian
10. Parents
11. Students

### Permissions
- Each role should have a separate dashboard.
- Permissions should be configurable.
- Users should only see the data relevant to their role.
- Teachers should not have access to financial or confidential management data.
- Accountants should have access to financial modules but not unrestricted access to all HR or management records.
- Principal and management should have broader access.
- Super Admin should be able to create, edit, disable, and manage user accounts.
- Access permissions should be configurable at module and action level wherever practical.

---

## 3. Student Management Module

Create a complete digital student database.

### Student Profile
- Student name.
- Admission number.
- Class and section.
- Academic session.
- Date of birth.
- Gender.
- Photograph.
- Father’s name.
- Mother’s name.
- Guardian details.
- Contact numbers.
- Address.
- Emergency contact.
- Previous school.
- Admission date.
- Documents and certificates.
- Fee category.
- Transport details.
- Medical/emergency information where necessary.
- Student status: Active, Transferred, Withdrawn, Graduated, etc.

### Features
- New student registration.
- Student admission workflow.
- Student profile editing.
- Bulk student import through Excel.
- Student document upload.
- Class and section assignment.
- Student promotion to next class.
- Transfer between sections.
- Transfer certificate management.
- Student withdrawal management.
- Student search.
- Student ID card generation.
- Student list export.
- Historical student records.

> The database should retain the student’s historical academic and fee records even after promotion, transfer, or withdrawal.

---

## 4. Admission & Enquiry Management *(if possible)*

Create a dedicated admission management system.

### Features
- Online admission enquiry form.
- Walk-in enquiry registration.
- Enquiry source tracking.
- Parent contact information.
- Class applied for.
- Follow-up dates.
- Follow-up reminders.
- Enquiry status:
  - New
  - Contacted
  - Visit scheduled
  - Admission pending
  - Admitted
  - Rejected
  - Closed
- Follow-up notes.
- Admission documents checklist.
- Admission fee records.
- Admission confirmation.
- Conversion analytics.
- Enquiry dashboard.

> Management should be able to see how many enquiries are received, how many are converted, and which sources are generating admissions.

---

## 5. Attendance Management

### A. Student Attendance
- Daily attendance by class and section.
- Teachers mark attendance digitally.
- Present, absent, late, and other configurable statuses.
- Attendance submission deadline.
- Coordinator verification.
- Attendance correction with approval.
- Attendance history.
- Monthly attendance reports.
- Class-wise attendance reports.
- Student attendance percentage.
- Low attendance alerts.
- Attendance threshold alerts.
- Parent notifications for absence.
- Bulk attendance.
- Attendance export.

### B. Staff Attendance
- Daily staff attendance.
- Check-in and check-out.
- Late arrival records.
- Early departure.
- Leave records.
- Attendance correction requests.
- Monthly attendance summary.
- Attendance report for salary calculation.

> If technically feasible, allow future integration with biometric attendance devices.

---

## 6. Academic Management Module

### Academic Session Management
- Create academic sessions.
- Set session dates.
- Configure holidays.
- Configure vacations.
- Create classes and sections.
- Assign class teachers.
- Assign subject teachers.
- Assign coordinators.
- Manage subjects.
- Configure class-specific academic structures.

### Class Management
- Class-wise student list.
- Subject-wise teacher assignment.
- Section-wise management.
- Class teacher dashboard.
- Class performance monitoring.
- Academic notices.
- Student academic records.

---

## 7. Syllabus & Academic Progress Tracking

Create a syllabus tracking system for all classes and subjects.

### Features
- Subject-wise syllabus upload.
- Chapter-wise syllabus.
- Topic-wise breakdown.
- Teacher assignment.
- Syllabus completion status.
- Planned completion dates.
- Actual completion dates.
- Progress percentage.
- Pending chapters.
- Delay alerts.
- Coordinator monitoring.
- Class-wise syllabus completion dashboard.
- Academic session comparison.

### Teacher Capabilities
- Mark topics completed.
- Record topics taught.
- Update progress.
- Add remarks.
- Upload assignments or teaching materials.

### Management Capabilities
- See syllabus progress across the school.
- Compare planned and actual progress.
- Identify delayed subjects.
- Monitor classes that are falling behind.
- Set syllabus completion deadlines.

> Includes a visual dashboard showing syllabus completion across Classes IX–XII and other classes.

---

## 8. Timetable Management

Create an interactive timetable system.

### Features
- Class-wise timetable.
- Teacher-wise timetable.
- Subject-wise timetable.
- Period allocation.
- Period duration configuration.
- Break configuration.
- Teacher availability.
- Room allocation.
- Timetable conflict detection.
- Teacher clash detection.
- Class clash detection.
- Timetable editing.
- Timetable export to PDF.
- Teacher timetable access.
- Student timetable access.
- Substitute teacher assignment.

> The system should prevent overlapping assignments wherever possible.

---

## 9. Homework, Assignments & Classwork

### Features
- Teacher assignment creation.
- Class-wise assignments.
- Subject-wise assignments.
- Submission deadlines.
- Assignment attachments.
- Parent visibility.
- Student visibility.
- Submission tracking.
- Homework completion status.
- Teacher remarks.
- Assignment reminders.

> Allow teachers to upload PDFs, documents, images, and other educational materials.

---

## 10. Examination & Result Management

Create a comprehensive examination management module.

### Features
- Examination creation.
- Unit tests.
- Periodic assessments.
- Half-yearly examinations.
- Annual examinations.
- Pre-board examinations.
- Practical examinations.
- Internal assessment.
- Subject-wise marks entry.
- Marks entry deadlines.
- Teacher-wise marks entry.
- Marks verification.
- Coordinator approval.
- Principal approval, if configured.
- Grade calculation.
- Percentage calculation.
- Subject-wise performance.
- Class-wise results.
- Student-wise results.
- Merit lists.
- Rank generation, if configured.
- Result analysis.
- Pass/fail analysis.
- Performance graphs.
- Report card generation.
- PDF report cards.
- Excel exports.
- Historical results.

### CBSE-Related Requirements
- Configurable grading systems.
- Configurable assessment components.
- Internal assessment records.
- Subject-specific marks structures.
- Practical marks.
- Periodic assessment records.
- Academic year records.
- Class X and XII examination records.

> The examination system must be flexible and not hard-coded to a single grading scheme.

---

## 11. Report Card Generation *(Summary Format)*

Create professionally designed report cards.

### Report Card Contents
- School logo.
- School name.
- Student name.
- Admission number.
- Class and section.
- Academic session.
- Photograph, if desired.
- Subject-wise marks.
- Maximum marks.
- Marks obtained.
- Grades.
- Percentage, where applicable.
- Attendance.
- Remarks.
- Class teacher remarks.
- Principal remarks.
- Co-scholastic activities, where configured.
- Signature fields.
- School stamp space.

> Report cards should be printable and downloadable as PDFs. Allow the management to customise report card formats.

---

## 12. Fee Management & Accounting

Create a complete fee management module.

### Fee Structure
- Admission fee.
- Tuition fee.
- Annual charges.
- Examination charges.
- Transport fee.
- Other charges.
- Optional fees.
- Class-specific fees.
- Student-specific fee adjustments.

### Fee Management
- Fee schedule creation.
- Monthly fee management.
- Quarterly fee management.
- Half-yearly fee management.
- Annual fee management.
- Fee instalments.
- Discounts.
- Scholarships.
- Fee concessions.
- Late fees.
- Fine calculation.
- Fee dues.
- Pending fee alerts.
- Fee receipt generation.
- Receipt cancellation with permission and audit trail.
- Fee refunds.
- Outstanding balance.
- Previous balances.
- Student ledger.
- Parent fee history.

### Reports
- Daily fee collection.
- Monthly collection.
- Class-wise collection.
- Student-wise ledger.
- Pending fee report.
- Defaulter list.
- Collection by payment mode.
- Discount report.
- Refund report.
- Receipt history.
- Financial summary.

### Important Constraints
- Every payment should generate a unique receipt number.
- Receipts should be printable.
- Financial transactions should not be permanently deleted without a trace.
- Cancelled receipts should remain in the audit trail.
- Financial reports should be exportable to Excel and PDF.

---

## 13. Accounting & Expense Management

Create a school-level accounting and expense tracking module.

### Features
- Income records.
- Expense records.
- Expense categories.
- Vendor records.
- Payment records.
- Expense approvals.
- Expense attachments.
- Bills and invoices upload.
- Cash transactions.
- Bank transactions.
- Monthly income and expenditure reports.
- Category-wise expenses.
- Budget tracking.
- Cash balance.
- Financial summary.

### Expense Entry Fields
- Date.
- Category.
- Description.
- Amount.
- Payment mode.
- Vendor.
- Bill attachment.
- Entered by.
- Approval status.
- Approver.
- Remarks.

> The system should allow management to review and approve expenses remotely.

---

## 14. Staff & HR Management

Create a complete employee database.

### Employee Profile
- Name.
- Photograph.
- Employee ID.
- Designation.
- Department.
- Subjects.
- Qualifications.
- Experience.
- Contact information.
- Address.
- Joining date.
- Salary details.
- Employment status.
- Documents.
- Emergency contact.
- Assigned classes.
- Assigned responsibilities.

### Features
- Employee registration.
- Document management.
- Staff directory.
- Teacher assignments.
- Employment history.
- Contract records.
- Salary records.
- Staff attendance.
- Leave management.
- Performance records.
- Employee status.
- Resignation records.
- Staff reports.

---

## 15. Staff Leave Management

### Features
- Leave application.
- Leave types.
- Leave balance, where applicable.
- Leave approval workflow.
- Principal approval.
- Coordinator approval.
- Management approval, if configured.
- Leave calendar.
- Staff leave history.
- Leave reports.
- Leave rejection remarks.
- Substitute teacher assignment.

> The system should allow configurable approval workflows.

---

## 16. Payroll Management

### Features
- Monthly salary records.
- Employee salary structure.
- Basic salary.
- Allowances.
- Deductions.
- Attendance-based adjustments.
- Leave-related adjustments.
- Advance salary.
- Loan deductions, if applicable.
- Salary calculation.
- Payslip generation.
- Payroll approval.
- Salary payment records.
- Payroll reports.
- PDF payslips.

> Payroll data must be restricted to authorised users.

---

## 17. Teacher Performance & Responsibility Tracking

Create a teacher performance and work monitoring system.

### Tracked Areas
- Attendance.
- Syllabus completion.
- Assignment distribution.
- Examination duties.
- Marks submission.
- Lesson planning.
- Academic responsibilities.
- Assigned tasks.
- Task completion.
- Coordinator remarks.
- Meeting records.
- Performance review records.

> The system should not automatically judge teachers solely on numerical metrics. It should provide objective records for management review.

---

## 18. Task & Management Control System *(try to add if feasible)*

Task management system to assign work and monitor whether it is completed.

### Features
- Task creation.
- Assign task to teacher.
- Assign task to coordinator.
- Assign task to department.
- Priority.
- Deadline.
- Description.
- Attachments.
- Task status.
- Completion proof.
- Remarks.
- Approval.
- Reminders.
- Overdue alerts.
- Task history.

### Task Statuses
- Pending.
- In Progress.
- Submitted.
- Under Review.
- Completed.
- Rejected.
- Overdue.

> Management should be able to assign tasks remotely and monitor completion.

---

## 19. Communication & Notification System

Create a central notification system.

### Notifications
- Student absence.
- Fee reminders.
- Examination notices.
- Result announcements.
- Homework.
- Assignment deadlines.
- School events.
- Holiday announcements.
- Staff notices.
- Teacher tasks.
- Leave approval.
- Important management alerts.

### Communication
- Notice board.
- Class-specific notices.
- Teacher-specific notices.
- Parent-specific notices.
- Student-specific notices.
- Staff announcements.
- Emergency announcements.

### Integrations
- WhatsApp Business API.
- SMS gateway.
- Email.
- Push notifications.

---

## 20. Parent Portal

Parents should have a dedicated portal.

### Parent Visibility
- Child profile.
- Attendance.
- Attendance percentage.
- Fee dues.
- Fee payment history.
- Fee receipts.
- Examination results.
- Report cards.
- Homework.
- Assignments.
- Timetable.
- Notices.
- Events.
- Teacher remarks.
- Transport information, if applicable.

### Features
- Multiple children under one parent account.
- Notifications.
- Online fee payment, if integrated.
- Parent contact details update request.
- School communication.

> Parents must not be able to access other students’ data.

---

## 21. Student Portal

Students should have a separate login.

### Student Visibility
- Timetable.
- Homework.
- Assignments.
- Examination schedules.
- Results.
- Attendance.
- Notices.
- Study materials.
- Academic progress.

> The student portal should be age-appropriate and particularly simple for younger classes.

---

## 22. Transport Management *(if possible)*

### Features
- Vehicle database.
- Vehicle registration details.
- Driver details.
- Helper details.
- Route management.
- Route stops.
- Student transport assignments.
- Transport fees.
- Transport reports.
- Vehicle maintenance records.
- Insurance and document expiry reminders.
- Driver attendance.
- Transport notices.

### Future Integration
- GPS tracking.
- Parent vehicle tracking.
- Bus arrival notifications.

> GPS tracking should be optional and quoted separately if additional hardware or services are required.

---

## 23. Inventory & Asset Management

Create an inventory management module.

### Inventory Categories
- Stationery.
- Books.
- Uniforms.
- Laboratory equipment.
- Furniture.
- Electronics.
- Sports equipment.
- Consumables.

### Features
- Item registration.
- Quantity.
- Purchase date.
- Supplier.
- Purchase price.
- Stock balance.
- Stock issuance.
- Stock return.
- Stock transfer.
- Low-stock alerts.
- Inventory reports.
- Purchase records.
- Asset allocation.

---

## 24. Library Management

### Features
- Book database.
- ISBN.
- Book title.
- Author.
- Publisher.
- Category.
- Book quantity.
- Book availability.
- Student borrowing.
- Staff borrowing.
- Return dates.
- Overdue books.
- Fine calculation, if applicable.
- Library reports.

---

## 25. School Event & Calendar Management

### Features
- Academic calendar.
- Holidays.
- Examinations.
- School events.
- Meetings.
- Competitions.
- Parent-teacher meetings.
- Staff meetings.
- Deadlines.
- Reminders.
- Event notices.

> The calendar should be visible to management, teachers, parents, and students according to permissions.

---

## 26. Document Management

Create a central document storage system.

### Document Types
- Student documents.
- Staff documents.
- Admission documents.
- Certificates.
- School policies.
- CBSE documents.
- Circulars.
- Notices.
- Financial bills.
- Examination records.
- Staff contracts.

### Features
- Upload.
- Categorise.
- Search.
- Download.
- Access permissions.
- Expiry reminders.
- Document history, where applicable.

---

## 27. CBSE Compliance & School Records

Create a dedicated compliance and school documentation module.

### Features
- CBSE affiliation records.
- Affiliation documents.
- Mandatory public disclosure records.
- School certificates.
- NOC records.
- Fire safety records.
- Building safety records.
- Sanitation certificates.
- Water safety records.
- Teacher qualification records.
- Staff records.
- OASIS-related data preparation.
- Academic records.
- Compliance expiry reminders.
- Inspection checklist.
- Compliance document storage.

> The system should allow management to maintain records and export data for inspections and reporting. Where automated CBSE portal integration is unavailable, the ERP should support document storage and exportable reports instead of promising direct integration.

---

## 28. Reports & Analytics

Create a central reporting module.

### Academic Reports
- Class-wise results.
- Subject-wise results.
- Student performance.
- Attendance.
- Syllabus progress.
- Examination analysis.
- Class comparisons.
- Student performance trends.

### Financial Reports
- Fee collection.
- Fee dues.
- Income.
- Expenses.
- Salary.
- Financial summaries.
- Monthly comparisons.

### Staff Reports
- Attendance.
- Leave.
- Payroll.
- Tasks.
- Syllabus progress.
- Assigned duties.

### Management Reports
- Student strength.
- Admissions.
- Attendance.
- Fee collection.
- Academic performance.
- School expenses.
- Staff performance records.
- Overall school statistics.

> All reports should support PDF and Excel export wherever practical.

---

## 29. Mobile-Friendly Design

The ERP must be responsive and work properly on:
- Desktop computers.
- Laptops.
- Tablets.
- Android phones.
- iPhones.

> The teacher interface should be especially easy to use on a mobile phone because teachers may use their phones to mark attendance, update syllabus, submit marks, and manage assignments.

---

## 30. School Website Integration

The ERP should be capable of integrating with the school’s existing website: `motherteresaacademybaraut.in`.

### Possible Integration
- Admission enquiry forms.
- Online admission applications.
- School notices.
- Events.
- Parent portal login.
- Student portal login.
- Online fee payment.
- Public information.

> The website and ERP should not necessarily be the same system, but they should be able to communicate through secure integration.

---

## 31. Security & Data Protection

This is mandatory because the ERP will contain children’s, parents’, and employees’ personal information.

### Security Requirements
- Secure login.
- Strong password policies.
- Role-based access control.
- Secure password storage.
- HTTPS.
- Secure database.
- Protection against common web vulnerabilities.
- Session management.
- Password reset.
- Account lockout or rate limiting.
- Audit logs.
- Data backup.
- Restricted financial access.
- Restricted HR access.
- Restricted student document access.
- Protection against unauthorised data downloads.
- Secure file storage.
- Data export controls.
- Account deactivation.
- Data retention and deletion procedures.

### Audit Logs
Record important actions, including:
- Fee receipt creation.
- Fee receipt cancellation.
- Student record modification.
- Marks modification.
- Attendance modification.
- Salary modification.
- Expense approval.
- User creation.
- Permission changes.
- Data exports where practical.

> The audit log should record the user, action, timestamp, and relevant record.

---

## 32. Backup & Disaster Recovery

The system must have automated backups.

### Requirements
- Automatic daily database backup.
- Backup of uploaded documents.
- Secure backup storage.
- Backup retention policy.
- Recovery process.
- Backup restoration testing.
- Protection against accidental deletion.
- Management access to backup information.

> The developer should explain exactly how data can be restored if the system fails.

---

## 34. Ownership & Handover *(Very Important)*

The following must be provided to the school upon project completion:
- Complete source code.
- Full database ownership.
- Admin credentials.
- Hosting account ownership or access.
- Domain integration access.
- Git repository access.
- Database schema/documentation.
- API documentation, if applicable.
- Deployment documentation.
- Backup documentation.
- User manuals.
- List of third-party integrations.
- Credentials transfer.
- Technical handover.

---

## 35. Maintenance & Support

The developer should provide:
- Bug fixing after deployment.
- Initial training.
- Technical support.
- Security updates.
- Backup monitoring.
- Hosting support.
- System updates.
- Additional module development options.
