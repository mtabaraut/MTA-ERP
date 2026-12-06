import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  Download,
  FilePlus2,
  Printer,
  RotateCw,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
  StudentAvatar,
  Tabs,
  ThemeToggle,
} from "../../shared/components/ui/index.jsx";
import { StudentPasswordForm } from "./ChangePasswordPage.jsx";
import { updateStudentRecoveryEmail } from "../../shared/services/studentAccountService.js";
import {
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
  submitStudentDocumentRequest,
  updateStudentPreferences,
} from "../../shared/services/studentPortalService.js";
import {
  generateCertificatePdf,
  generateFeeReceiptPdf,
  generateFeeStatementPdf,
  generateIdCardsPdf,
} from "../../shared/utils/clerkPdfExport.js";
import { formatINR } from "../../shared/utils/moneyUtils.js";
import { displayDate } from "../../shared/utils/dates.js";
import { useTheme } from "../../shared/context/ThemeContext.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { authService } from "../../shared/services/authService.js";

export function StudentFeesPage({ workspace, initialTab = "Overview" }) {
  const {
    student,
    studentClass,
    studentSection,
    activeSession,
    feeAccount,
    settings,
    classes,
    sections,
    academicSessions,
  } = workspace;
  const { notify } = useToast();
  const [tab, setTab] = useState(initialTab);

  if (!feeAccount) {
    return (
      <EmptyState
        title="No fee ledger assigned yet"
        detail="Fee structures will appear here once configured by School Accounts."
      />
    );
  }

  const classText = `${studentClass?.name || ""}${studentSection?.name ? " · " + studentSection.name : ""}`;

  async function downloadReceipt(rec) {
    const dbStub = {
      settings,
      students: [student],
      classes,
      sections,
      academicSessions,
      feeReceipts: feeAccount.receipts,
      feePayments: feeAccount.payments,
      paymentAllocations: [],
      feeInstalments: feeAccount.instalments,
      studentFeeAssessments: feeAccount.assessments,
      feeConcessions: feeAccount.concessions,
      feeAdjustments: feeAccount.adjustments,
    };
    await generateFeeReceiptPdf({
      db: dbStub,
      receiptId: rec.id,
      copyType: rec.status === "Cancelled" ? "Cancelled Copy" : "Student Copy",
    });
    notify(`Downloaded ${rec.receiptNumber}`);
  }

  return (
    <>
      <PageHeader
        title="My Fees & Receipts"
        subtitle="Verified fee ledger and official sample receipts."
        action={
          <Button
            icon={Download}
            onClick={async () => {
              await generateFeeStatementPdf({
                db: { settings },
                account: feeAccount,
                classLabelText: classText,
                sessionName: activeSession?.name || "",
              });
              notify("Fee statement PDF downloaded");
            }}
          >
            Fee Statement PDF
          </Button>
        }
      />

      <section className="student-stats-grid">
        <div className="student-stat-card">
          <small>Total Applicable Fees</small>
          <strong>{formatINR(feeAccount.totalAssessedPaise)}</strong>
        </div>
        <div className="student-stat-card">
          <small>Concessions Approved</small>
          <strong>{formatINR(feeAccount.approvedConcessionPaise)}</strong>
        </div>
        <div className="student-stat-card">
          <small>Total Paid</small>
          <strong>{formatINR(feeAccount.netCollectedPaise)}</strong>
        </div>
        <div className="student-stat-card">
          <small>Outstanding Balance</small>
          <strong>{formatINR(feeAccount.balancePaise)}</strong>
          <small>
            Overdue: {formatINR(feeAccount.overduePaise)} ·{" "}
            {feeAccount.accountStatus}
          </small>
        </div>
      </section>

      <div
        style={{
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: 12,
          background: "var(--card)",
          fontSize: 13,
        }}
      >
        Online payment gateway is currently disabled in this prototype. Please pay
        dues at the school accounts office; your receipt and updated balance will
        appear here immediately once recorded by the office clerk.
      </div>

      <Tabs
        items={["Overview", "Payment History", "Fee Receipts"]}
        value={tab}
        onChange={setTab}
      />

      {tab === "Overview" && (
        <Panel title="Fee Heads & Instalments">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            {feeAccount.assessments.flatMap((a) => a.items || []).map((item, idx) => (
              <div
                key={`${item.categoryId}-${idx}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderBottom: "1px solid var(--border)",
                  paddingBottom: 6,
                }}
              >
                <span>{item.name}</span>
                <strong>{formatINR(item.amountPaise)}</strong>
              </div>
            ))}
            <strong style={{ marginTop: 6 }}>Instalment Schedule</strong>
            {feeAccount.instalments.map((inst) => (
              <div
                key={inst.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{inst.label}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Due {displayDate(inst.dueDate)} · Paid{" "}
                    {formatINR(inst.paidPaise)} · Remaining{" "}
                    {formatINR(inst.remainingPaise)}
                  </div>
                </div>
                <StatusBadge status={inst.status} />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === "Payment History" && (
        <Panel title="Payment History">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {feeAccount.payments.map((p) => (
              <div
                key={p.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{p.receiptNumber}</strong> · {p.mode}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {displayDate(p.paymentDate)} · Ref {p.referenceNumber || "—"}
                  </div>
                </div>
                <div className="actions">
                  <strong>{formatINR(p.amountPaise)}</strong>
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
            {!feeAccount.payments.length && (
              <EmptyState title="No payments recorded" detail="Payments collected by the office appear here." />
            )}
          </div>
        </Panel>
      )}

      {tab === "Fee Receipts" && (
        <Panel title="Official Fee Receipts">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {feeAccount.receipts.map((rec) => (
              <div
                key={rec.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{rec.receiptNumber}</strong> · {formatINR(rec.amountPaise)}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {displayDate(rec.issuedAt)} · {rec.mode}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={rec.status} />
                  <Button icon={Download} onClick={() => downloadReceipt(rec)}>
                    Receipt PDF
                  </Button>
                </div>
              </div>
            ))}
            {!feeAccount.receipts.length && (
              <EmptyState title="No receipts issued yet" detail="Receipts appear immediately after fee collection." />
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

export function StudentNoticesPage({ workspace }) {
  const { notices } = workspace;
  const [category, setCategory] = useState("");
  const categories = [...new Set(notices.map((n) => n.category).filter(Boolean))];
  const filtered = notices.filter((n) => !category || n.category === category);

  return (
    <>
      <PageHeader
        title="School Notices & Announcements"
        subtitle="Official circulars applicable to your class and student group."
      />
      <Panel title="Announcements">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <Button
              kind={!category ? "primary" : undefined}
              onClick={() => setCategory("")}
            >
              All
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat}
                kind={category === cat ? "primary" : undefined}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </Button>
            ))}
          </div>

          {filtered.map((n) => (
            <div
              key={n.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: 14,
                display: "grid",
                gap: 6,
              }}
            >
              <div className="actions between">
                <strong>{n.title}</strong>
                <StatusBadge status={n.priority || "Normal"} />
              </div>
              <p style={{ margin: 0, fontSize: 13 }}>{n.body || n.description}</p>
              <small className="muted">
                {n.category} · {displayDate(n.date || n.publishedAt)} ·{" "}
                {n.sender || "Mother Teresa Academy"}
              </small>
            </div>
          ))}
          {!filtered.length && (
            <EmptyState title="No student notices" detail="Published circulars appear here." />
          )}
        </div>
      </Panel>
    </>
  );
}

export function StudentCalendarPage({ workspace }) {
  const { calendarEvents } = workspace;
  const [category, setCategory] = useState("");
  const categories = [
    ...new Set(calendarEvents.map((e) => e.category).filter(Boolean)),
  ];
  const filtered = calendarEvents.filter(
    (e) => !category || e.category === category,
  );

  return (
    <>
      <PageHeader
        title="Academic Calendar"
        subtitle="Combined view of holidays, examinations, assignment deadlines and fee due dates."
      />
      <Panel title="Upcoming School Events & Deadlines">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <Button
              kind={!category ? "primary" : undefined}
              onClick={() => setCategory("")}
            >
              All Events
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat}
                kind={category === cat ? "primary" : undefined}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </Button>
            ))}
          </div>

          {filtered.map((ev) => (
            <div
              key={ev.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <strong>{ev.title}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  {displayDate(ev.date, { weekday: "short", day: "numeric", month: "short" })}
                  {ev.startTime ? ` · ${ev.startTime}–${ev.endTime}` : ""} ·{" "}
                  {ev.location || "Campus"}
                </div>
              </div>
              <StatusBadge status={ev.category} />
            </div>
          ))}
          {!filtered.length && (
            <EmptyState title="No calendar events" detail="Select another category." />
          )}
        </div>
      </Panel>
    </>
  );
}

export function DigitalIdCardPage({ workspace }) {
  const {
    student,
    studentClass,
    studentSection,
    activeSession,
    settings,
    classes,
    sections,
  } = workspace;
  const { notify } = useToast();
  const [backView, setBackView] = useState(false);

  return (
    <>
      <PageHeader
        title="Digital Student ID Card"
        subtitle="Official identity card generated live from verified school student records."
        action={
          <div className="actions">
            <Button
              icon={RotateCw}
              onClick={() => setBackView((v) => !v)}
            >
              {backView ? "Show Front" : "Show Back"}
            </Button>
            <Button icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
            <Button
              kind="primary"
              icon={Download}
              onClick={async () => {
                await generateIdCardsPdf({
                  db: { settings, classes, sections },
                  entities: [student],
                  kind: "Student",
                  sessionName: activeSession?.name || "",
                });
                notify("Student ID card PDF downloaded");
              }}
            >
              Download ID Card PDF
            </Button>
          </div>
        }
      />

      <div style={{ display: "grid", placeItems: "center", padding: "12px 0" }}>
        <article className="student-id-card">
          <div className="student-id-card-head">
            <div>
              <strong>{settings?.schoolName || "Mother Teresa Academy"}</strong>
              <div style={{ fontSize: 11, opacity: 0.85 }}>
                STUDENT IDENTITY CARD · {activeSession?.name || ""}
              </div>
            </div>
            <StatusBadge status={student.status} />
          </div>

          {!backView ? (
            <div className="student-id-card-body">
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <StudentAvatar
                  name={student.name}
                  index={student.roll || 0}
                  photo={student.photo}
                  photoId={student.photoId}
                />
                <div>
                  <strong style={{ fontSize: 18 }}>{student.name}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    Admission No: <strong>{student.admission}</strong>
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {studentClass?.name || "Class"}
                    {studentSection?.name ? ` · ${studentSection.name}` : ""} ·
                    Roll {student.roll || "—"}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 12, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                <div>Guardian: {student.guardianName || student.fatherName || "—"}</div>
                <div>School Office Verification ID: MTA-STU-{student.admission}</div>
              </div>
            </div>
          ) : (
            <div className="student-id-card-body" style={{ fontSize: 13 }}>
              <strong>School Contact & Emergency Info</strong>
              <div>Campus: Mother Teresa Academy, Baraut</div>
              <div>Working Week: {settings?.workingDays || "Monday–Saturday"}</div>
              <div>Emergency Guardian Phone: {student.phone || "On school register"}</div>
              <small className="muted">
                If found, kindly return this ID card to the Mother Teresa Academy school office.
              </small>
            </div>
          )}
        </article>
      </div>
    </>
  );
}

export function StudentDocumentsPage({ workspace }) {
  const {
    student,
    studentClass,
    studentSection,
    activeSession,
    certificates,
    documentRequests,
    settings,
    isPreview,
  } = workspace;
  const { notify } = useToast();
  const [reqOpen, setReqOpen] = useState(false);
  const [form, setForm] = useState({
    type: "Bonafide Certificate",
    purpose: "",
  });
  const classText = `${studentClass?.name || ""}${studentSection?.name ? " · " + studentSection.name : ""}`;

  return (
    <>
      <PageHeader
        title="My Documents & Certificates"
        subtitle="Download official certificates released to your account or submit a new document request."
        action={
          !isPreview && (
            <Button
              kind="primary"
              icon={FilePlus2}
              onClick={() => setReqOpen(true)}
            >
              Request Certificate
            </Button>
          )
        }
      />

      <Panel title="Released Certificates">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {certificates.map((cert) => (
            <div
              key={cert.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <strong>
                  {cert.type} ({cert.certificateNumber})
                </strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Issued {displayDate(cert.issuedDate)} · {cert.purpose}
                </div>
              </div>
              <div className="actions">
                <StatusBadge status={cert.status} />
                <Button
                  icon={Download}
                  onClick={async () => {
                    await generateCertificatePdf({
                      db: { settings },
                      certificate: cert,
                      student,
                      classLabelText: classText,
                      sessionName: activeSession?.name || "",
                    });
                    notify(`Downloaded ${cert.certificateNumber}`);
                  }}
                >
                  Certificate PDF
                </Button>
              </div>
            </div>
          ))}
          {!certificates.length && (
            <EmptyState
              title="No certificates issued yet"
              detail="Issued certificates from Admin or Clerk appear here."
            />
          )}
        </div>
      </Panel>

      <Panel title="My Certificate Requests">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {documentRequests.map((req) => (
            <div
              key={req.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <strong>{req.type}</strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Requested {displayDate(req.submittedAt)} · {req.purpose}
                </div>
              </div>
              <StatusBadge status={req.status} />
            </div>
          ))}
          {!documentRequests.length && (
            <p className="muted">No pending document requests.</p>
          )}
        </div>
      </Panel>

      {reqOpen && (
        <Modal title="Request Official Document" onClose={() => setReqOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await submitStudentDocumentRequest(form);
              notify("Document request submitted to School Office");
              setReqOpen(false);
            }}
          >
            <Field label="Certificate Type">
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option>Bonafide Certificate</option>
                <option>Student Enrolment Certificate</option>
                <option>Character Certificate</option>
                <option>Fee Payment Certificate</option>
                <option>Transfer Certificate</option>
              </select>
            </Field>
            <Field label="Purpose *">
              <input
                required
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="e.g. Scholarship / Passport application"
              />
            </Field>
            <Button type="submit" kind="primary">Submit Request</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function NotificationsPage({ workspace }) {
  const { notifications, isPreview } = workspace;
  const { notify } = useToast();
  const [filter, setFilter] = useState("All");
  const categories = ["All", "Unread", "Assignments", "Results", "Examinations", "Fees", "Documents", "Notices"];

  const items = useMemo(
    () =>
      notifications.filter((n) => {
        if (filter === "All") return true;
        if (filter === "Unread") return !n.read;
        return n.category === filter;
      }),
    [notifications, filter],
  );

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={`${notifications.filter((n) => !n.read).length} unread alert(s)`}
        action={
          !isPreview && (
            <Button
              icon={CheckCheck}
              onClick={async () => {
                await markAllStudentNotificationsRead(notifications.map((n) => n.id));
                notify("All notifications marked as read");
              }}
            >
              Mark all read
            </Button>
          )
        }
      />

      <Panel title="Inbox">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            {categories.map((c) => (
              <Button
                key={c}
                kind={filter === c ? "primary" : undefined}
                onClick={() => setFilter(c)}
              >
                {c}
              </Button>
            ))}
          </div>

          {items.map((n) => (
            <div
              key={n.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                opacity: n.read ? 0.72 : 1,
              }}
            >
              <div>
                <Link to={n.link || "/student/dashboard"}>
                  <strong>{n.title}</strong>
                </Link>
                <div className="muted" style={{ fontSize: 12 }}>
                  {n.category} · {displayDate(n.date)} · {n.body}
                </div>
              </div>
              <div className="actions">
                <StatusBadge status={n.read ? "Read" : "Unread"} />
                {!n.read && !isPreview && (
                  <Button
                    icon={Bell}
                    onClick={() => markStudentNotificationRead(n.id)}
                  >
                    Mark read
                  </Button>
                )}
              </div>
            </div>
          ))}
          {!items.length && (
            <EmptyState title="No notifications here" detail="You are all caught up." />
          )}
        </div>
      </Panel>
    </>
  );
}

export function StudentSettingsPage({ workspace }) {
  const { student, preferences, isPreview } = workspace;
  const { setTheme } = useTheme();
  const { notify } = useToast();
  const [recoveryEmail, setRecoveryEmail] = useState(student?.recoveryEmail || "");
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  async function togglePref(key) {
    if (isPreview) return;
    await updateStudentPreferences({ [key]: !preferences[key] });
    notify("Preferences saved");
  }

  async function saveRecovery(e) {
    e.preventDefault();
    if (isPreview) return;
    setRecoveryBusy(true);
    try {
      await updateStudentRecoveryEmail(recoveryEmail, Boolean(recoveryEmail.trim()));
      notify("Check your inbox for the verification link.");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings & Account Support"
        subtitle="Manage appearance, alerts and password security."
      />
      <div className="student-two-col">
        <Panel title="Appearance & Notifications">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            <div className="actions between">
              <span>Theme Mode</span>
              <div className="actions">
                <Button onClick={() => setTheme("light")}>Light</Button>
                <Button onClick={() => setTheme("dark")}>Dark</Button>
                <Button onClick={() => setTheme("system")}>System</Button>
                <ThemeToggle />
              </div>
            </div>

            {[
              ["assignmentReminders", "Assignment due date reminders"],
              ["examNotifications", "Examination schedule & result alerts"],
              ["feeDueReminders", "Fee due & receipt updates"],
              ["noticeAlerts", "School announcements"],
            ].map(([k, label]) => (
              <label key={k} className="check-label">
                <input
                  type="checkbox"
                  disabled={isPreview}
                  checked={Boolean(preferences[k])}
                  onChange={() => togglePref(k)}
                />
                {label}
              </label>
            ))}
          </div>
        </Panel>

        <Panel title="Security, Recovery Email & School Help">
          <div className="padded" style={{ display: "grid", gap: 16 }}>
            {!isPreview ? (
              <>
                <StudentPasswordForm studentId={student?.studentId || ""} />
                <form
                  onSubmit={saveRecovery}
                  style={{
                    borderTop: "1px solid var(--border)",
                    paddingTop: 12,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <Field label="Verified Parent / Student Recovery Email (optional)">
                    <input
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="parent@example.com"
                    />
                  </Field>
                  <small className="muted">
                    Only a verified personal/guardian email is used for Forgot
                    Password recovery emails.
                  </small>
                  <div>
                    <Button type="submit" disabled={recoveryBusy}>
                      {recoveryBusy ? "Saving…" : "Save Recovery Email"}
                    </Button>
                  </div>
                </form>
              </>
            ) : (
              <p className="muted">
                Password and recovery email changes are disabled in Preview Mode.
              </p>
            )}
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10 }}>
              <strong>Need Help?</strong>
              <p className="muted" style={{ fontSize: 13 }}>
                To update official records or report a technical problem, use Profile Correction
                Requests or visit the school administrative office.
              </p>
              <div className="actions">
                <Link to="/student/profile" className="btn">
                  Request Profile Correction
                </Link>
                {!isPreview && (
                  <Button
                    onClick={() => {
                      authService.logout();
                      window.location.replace("/student/login");
                    }}
                  >
                    Sign Out
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}
