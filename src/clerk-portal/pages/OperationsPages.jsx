import { useMemo, useState } from "react";
import { Award, Download, IdCard, Plus } from "lucide-react";
import {
  Button,
  Field,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
  ThemeToggle,
} from "../../shared/components/ui/index.jsx";
import { PasswordForm } from "../../shared/components/PasswordForm.jsx";
import {
  generateCertificateViaClerk,
  publishNoticeViaClerk,
  recordClerkExport,
  recordIdCardGeneration,
  saveEventViaClerk,
} from "../../shared/services/clerkOperationsService.js";
import { computeOutstandingSummary } from "../../shared/services/clerkFeeService.js";
import {
  generateCertificatePdf,
  generateFeeReportPdf,
  generateIdCardsPdf,
} from "../../shared/utils/clerkPdfExport.js";
import { permissionLabel } from "../../shared/utils/clerkPermissions.js";
import { exportToCsv } from "../../shared/utils/exportUtils.js";
import { formatINRAscii, paiseToRupeesNumber } from "../../shared/utils/moneyUtils.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel, sessionLabel } from "../hooks/useClerkWorkspace.js";

export function CertificatesPage({ workspace }) {
  const { db, sessionId, isPreview } = workspace;
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    studentId: db.students?.[0]?.id || "",
    templateId: db.certificateTemplates?.[0]?.id || "",
    purpose: "",
  });

  return (
    <>
      <PageHeader
        title="School Certificates"
        subtitle="Generate Bonafide, Character and Fee certificates; Transfer Certificates route to Admin approval."
        action={
          !isPreview && (
            <Button kind="primary" icon={Award} onClick={() => setModalOpen(true)}>
              Generate Certificate
            </Button>
          )
        }
      />

      <Panel title="Issued & Pending Certificates">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {(db.certificateRecords || []).map((cert) => {
            const stu = db.students.find((s) => s.id === cert.studentId);
            const tpl = (db.certificateTemplates || []).find(
              (t) => t.id === cert.templateId,
            );
            return (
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
                  gap: 10,
                }}
              >
                <div>
                  <strong>
                    {cert.type} · {stu?.name || "Student"} ({cert.certificateNumber || "Awaiting Approval"})
                  </strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Purpose: {cert.purpose} · {cert.issuedDate ? displayDate(cert.issuedDate) : "Pending Admin Review"}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={cert.status} />
                  {cert.status === "Issued" && stu && (
                    <Button
                      icon={Download}
                      onClick={async () => {
                        await generateCertificatePdf({
                          db,
                          certificate: cert,
                          student: stu,
                          template: tpl,
                          classLabelText: classLabel(db, stu.classId),
                          sessionName: sessionLabel(db, cert.sessionId || sessionId),
                        });
                        notify("Certificate PDF downloaded");
                      }}
                    >
                      Download PDF
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {modalOpen && (
        <Modal title="Generate Certificate" onClose={() => setModalOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const rec = await generateCertificateViaClerk(form.studentId, form);
                notify(
                  rec.status === "Pending"
                    ? "Transfer Certificate queued for Super Admin approval"
                    : `Certificate issued (${rec.certificateNumber})`,
                );
                setModalOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Student">
              <select
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              >
                {(db.students || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admission}) · {classLabel(db, s.classId)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Certificate Type">
              <select
                value={form.templateId}
                onChange={(e) => setForm({ ...form, templateId: e.target.value })}
              >
                {(db.certificateTemplates || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.type} {t.requiresApproval ? "(Requires Admin Approval)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Purpose / Remarks *">
              <input
                required
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="e.g. Scholarship / Passport application"
              />
            </Field>
            <Button type="submit" kind="primary">Issue Certificate</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function IdCardsPage({ workspace }) {
  const { db, sessionId, isPreview } = workspace;
  const { notify } = useToast();
  const [kind, setKind] = useState("Student");
  const [classId, setClassId] = useState(db.classes?.[0]?.id || "");
  const [selectedIds, setSelectedIds] = useState([]);

  const candidates = useMemo(() => {
    if (kind === "Student") {
      return (db.students || []).filter(
        (s) => s.status === "Active" && (!classId || s.classId === classId),
      );
    }
    return [...(db.teachers || []), ...(db.clerks || [])].filter(
      (st) => st.status !== "Archived",
    );
  }, [db, kind, classId]);

  const targetList = selectedIds.length
    ? candidates.filter((c) => selectedIds.includes(c.id))
    : candidates;

  return (
    <>
      <PageHeader
        title="Printable ID Cards"
        subtitle="Generate single or class-wide multi-card A4 PDFs (8 cards per sheet)."
        action={
          <Button
            kind="primary"
            icon={IdCard}
            disabled={!targetList.length}
            onClick={async () => {
              if (!isPreview) {
                await recordIdCardGeneration({
                  kind,
                  classId,
                  count: targetList.length,
                });
              }
              await generateIdCardsPdf({
                db,
                entities: targetList,
                kind,
                sessionName: sessionLabel(db, sessionId),
              });
              notify(`Generated ${targetList.length} ${kind} ID card(s) PDF`);
            }}
          >
            Download ID Cards PDF ({targetList.length})
          </Button>
        }
      />

      <Panel title="Select Students or Staff">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <Field label="Card Type">
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setSelectedIds([]);
                }}
              >
                <option value="Student">Student ID Cards</option>
                <option value="Staff">Teacher & Staff ID Cards</option>
              </select>
            </Field>
            {kind === "Student" && (
              <Field label="Class Filter">
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSelectedIds([]);
                  }}
                >
                  <option value="">All classes</option>
                  {(db.classes || []).map((c) => (
                    <option key={c.id} value={c.id}>{classLabel(db, c.id)}</option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          <div className="permission-grid">
            {candidates.map((c) => (
              <label key={c.id} className="check-label">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(c.id)}
                  onChange={(e) =>
                    setSelectedIds((prev) =>
                      e.target.checked
                        ? [...prev, c.id]
                        : prev.filter((x) => x !== c.id),
                    )
                  }
                />
                {c.name} ({c.admission || c.employeeId})
              </label>
            ))}
          </div>
          <small className="muted">
            Leave checkboxes unchecked to export all {candidates.length} listed profiles, or select specific individuals.
          </small>
        </div>
      </Panel>
    </>
  );
}

export function NoticesPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Administrative Notice",
    audience: "All Staff & Students",
    priority: "Normal",
    body: "",
  });

  return (
    <>
      <PageHeader
        title="School Notices & Circulars"
        subtitle="Publish office notices synchronized immediately to Admin and Teacher dashboards."
        action={
          can("notices.publish") &&
          !isPreview && (
            <Button kind="primary" icon={Plus} onClick={() => setModalOpen(true)}>
              Publish Notice
            </Button>
          )
        }
      />

      <Panel title="Published Notices">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {(db.notices || []).map((n) => (
            <div
              key={n.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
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
                {n.category} · {displayDate(n.date)} · {n.sender || "School Office"}
              </small>
            </div>
          ))}
        </div>
      </Panel>

      {modalOpen && (
        <Modal title="Publish School Notice" onClose={() => setModalOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await publishNoticeViaClerk({ ...form, sessionId });
              notify("Notice published across school portals");
              setModalOpen(false);
            }}
          >
            <Field label="Notice Title *">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </Field>
            <Field label="Audience">
              <select
                value={form.audience}
                onChange={(e) => setForm({ ...form, audience: e.target.value })}
              >
                <option>All Staff & Students</option>
                <option>Teachers & Staff</option>
                <option>Parents & Guardians</option>
              </select>
            </Field>
            <Field label="Priority">
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option>Normal</option>
                <option>High</option>
                <option>Urgent</option>
              </select>
            </Field>
            <Field label="Notice Content *">
              <textarea
                required
                rows={4}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Publish Now</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function CalendarPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "School events",
    date: today(),
    startTime: "09:00",
    endTime: "12:00",
    location: "Mother Teresa Academy",
    description: "",
  });

  const events = useMemo(
    () =>
      [...(db.academicEvents || [])]
        .filter((e) => e.status !== "Archived")
        .sort((a, b) => String(a.date).localeCompare(String(b.date))),
    [db.academicEvents],
  );

  return (
    <>
      <PageHeader
        title="Academic Calendar & Events"
        subtitle="Manage school holidays, PTM dates, examinations and administrative events."
        action={
          can("notices.publish") &&
          !isPreview && (
            <Button kind="primary" icon={Plus} onClick={() => setModalOpen(true)}>
              Schedule Event
            </Button>
          )
        }
      />

      <Panel title="Scheduled Academic Events">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {events.map((ev) => (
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
                <strong>{ev.title}</strong> ({ev.category})
                <div className="muted" style={{ fontSize: 12 }}>
                  {displayDate(ev.date)} · {ev.startTime || "—"}–{ev.endTime || "—"} ·{" "}
                  {ev.location || "Campus"}
                </div>
              </div>
              <StatusBadge status={ev.status || "Published"} />
            </div>
          ))}
        </div>
      </Panel>

      {modalOpen && (
        <Modal title="Schedule Academic Event" onClose={() => setModalOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await saveEventViaClerk({ ...form, sessionId });
              notify("Academic event saved");
              setModalOpen(false);
            }}
          >
            <Field label="Event Title *">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option>School events</option>
                <option>Holidays</option>
                <option>Examinations</option>
                <option>Parent-teacher meetings</option>
                <option>Academic activities</option>
              </select>
            </Field>
            <Field label="Event Date *">
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </Field>
            <Field label="Location">
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Save Event</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ReportsPage({ workspace }) {
  const { db, sessionId } = workspace;
  const { notify } = useToast();
  const feeSummary = useMemo(
    () => computeOutstandingSummary(db, { sessionId }),
    [db, sessionId],
  );

  async function runExport(name, fmt) {
    await recordClerkExport(name, fmt);
    if (name === "Students") {
      const headers = ["Adm No", "Name", "Class", "Gender", "Guardian", "Phone", "Status"];
      const rows = (db.students || []).map((s) => [
        s.admission,
        s.name,
        classLabel(db, s.classId),
        s.gender || "—",
        s.guardianName || s.fatherName || "—",
        s.phone || "—",
        s.status,
      ]);
      if (fmt === "CSV") exportToCsv("students-strength-report", headers, rows);
      else await generateFeeReportPdf({ db, title: "STUDENT ENROLMENT REGISTER", headers, rows });
    } else if (name === "Fees") {
      const headers = ["Adm No", "Student", "Class", "Assessed INR", "Collected INR", "Balance INR"];
      const rows = feeSummary.rows.map((r) => [
        r.student.admission,
        r.student.name,
        classLabel(db, r.student.classId),
        paiseToRupeesNumber(r.totalAssessedPaise),
        paiseToRupeesNumber(r.netCollectedPaise),
        paiseToRupeesNumber(r.balancePaise),
      ]);
      if (fmt === "CSV") exportToCsv("fee-collection-summary", headers, rows);
      else
        await generateFeeReportPdf({
          db,
          title: "CONSOLIDATED FEE COLLECTION REPORT",
          subtitle: `Net Collected: ${formatINRAscii(feeSummary.totalCollectedPaise)}`,
          headers,
          rows: feeSummary.rows.map((r) => [
            r.student.admission,
            r.student.name,
            classLabel(db, r.student.classId),
            formatINRAscii(r.totalAssessedPaise),
            formatINRAscii(r.netCollectedPaise),
            formatINRAscii(r.balancePaise),
          ]),
        });
    } else if (name === "Admissions") {
      const headers = ["App No", "Applicant", "Target Class", "Guardian", "Phone", "Status"];
      const rows = (db.admissionApplications || []).map((a) => [
        a.applicationNo,
        a.applicantName,
        classLabel(db, a.targetClassId),
        a.guardianName,
        a.phone || "—",
        a.status,
      ]);
      if (fmt === "CSV") exportToCsv("admissions-report", headers, rows);
      else await generateFeeReportPdf({ db, title: "ADMISSIONS FUNNEL REPORT", headers, rows });
    } else if (name === "Certificates") {
      const headers = ["Cert No", "Type", "Student", "Purpose", "Issued Date", "Status"];
      const rows = (db.certificateRecords || []).map((c) => {
        const s = db.students.find((x) => x.id === c.studentId);
        return [
          c.certificateNumber || "Pending",
          c.type,
          s?.name || "—",
          c.purpose,
          c.issuedDate || "—",
          c.status,
        ];
      });
      if (fmt === "CSV") exportToCsv("certificates-register", headers, rows);
      else await generateFeeReportPdf({ db, title: "CERTIFICATE ISSUANCE REGISTER", headers, rows });
    }
    notify(`Exported ${name} (${fmt})`);
  }

  return (
    <>
      <PageHeader
        title="Administrative Reports Hub"
        subtitle="Export live student, admission, fee, and certificate reports in CSV or PDF format."
      />
      <div className="clerk-two-col">
        {[
          ["Students", "Student Strength & Enrolment Register", `${(db.students || []).length} record(s)`],
          ["Fees", "Fee Collection & Outstanding Balances", `${formatINRAscii(feeSummary.totalCollectedPaise)} collected`],
          ["Admissions", "Admissions Funnel & Applications", `${(db.admissionApplications || []).length} application(s)`],
          ["Certificates", "Issued & Pending Certificates Register", `${(db.certificateRecords || []).length} record(s)`],
        ].map(([key, title, meta]) => (
          <Panel key={key} title={title}>
            <div className="padded" style={{ display: "grid", gap: 10 }}>
              <span className="muted">{meta}</span>
              <div className="actions">
                <Button icon={Download} onClick={() => runExport(key, "CSV")}>
                  Export CSV
                </Button>
                <Button kind="primary" icon={Download} onClick={() => runExport(key, "PDF")}>
                  Download PDF
                </Button>
              </div>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}

export function MyRequestsPage({ workspace }) {
  const { db } = workspace;
  const rows = useMemo(() => {
    const mapList = (arr, category) =>
      (arr || []).map((r) => ({
        id: `${category}-${r.id}`,
        category,
        title: r.name || r.receiptNumber || r.type || r.applicantName || r.id,
        date: r.submittedAt || r.submittedDate || r.createdAt?.slice(0, 10) || "—",
        reason: r.reason || r.purpose || r.remarks || "—",
        status: r.status || "Pending",
        reviewRemarks: r.reviewRemarks || "",
      }));

    return [
      ...mapList(db.feeConcessionRequests, "Fee Concession"),
      ...mapList(db.feeReceiptCancellationRequests, "Receipt Cancellation"),
      ...mapList(db.feeRefundRequests, "Fee Refund"),
      ...mapList(
        (db.certificateRecords || []).filter(
          (c) => c.type === "Transfer Certificate" || c.status === "Pending",
        ),
        "Certificate Approval",
      ),
      ...mapList(db.admissionApplications, "Admission Application"),
    ];
  }, [db]);

  return (
    <>
      <PageHeader
        title="My Requests & Admin Decisions"
        subtitle="Track financial concessions, receipt cancellations, refunds, certificates and admissions reviewed by Super Admin."
      />
      <Panel title="Submitted Approval Queue">
        <div className="padded" style={{ display: "grid", gap: 10 }}>
          {rows.map((r) => (
            <div
              key={r.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <strong>
                  [{r.category}] {r.title}
                </strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Submitted: {r.date} · {r.reason}
                </div>
                {r.reviewRemarks && (
                  <div style={{ fontSize: 12, marginTop: 3 }}>
                    <strong>Admin Note:</strong> {r.reviewRemarks}
                  </div>
                )}
              </div>
              <StatusBadge status={r.status} />
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

export function MyActivityPage({ workspace }) {
  const { db, clerkProfile, session } = workspace;
  const logs = useMemo(
    () =>
      (db.auditLogs || [])
        .filter(
          (a) =>
            a.actorId === session?.userId ||
            a.actingProfileId === clerkProfile?.id ||
            String(a.action || "").toLowerCase().includes("clerk") ||
            a.entityType?.startsWith("fee") ||
            a.entityType === "certificateRecords",
        )
        .slice(0, 60),
    [db.auditLogs, session?.userId, clerkProfile?.id],
  );

  return (
    <>
      <PageHeader
        title="My Activity & Immutable Audit Trail"
        subtitle="Read-only record of transactions, student edits, fees and operational updates."
      />
      <Panel title="Audit Trail">
        <div className="padded" style={{ display: "grid", gap: 8 }}>
          {logs.map((l) => (
            <div
              key={l.id}
              style={{
                borderBottom: "1px solid var(--border)",
                paddingBottom: 8,
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div>
                <strong>{l.action}</strong> ({l.entityType})
                <div className="muted" style={{ fontSize: 12 }}>
                  {l.reason || l.entityId}
                </div>
              </div>
              <small className="muted">
                {new Date(l.timestamp).toLocaleString("en-IN")}
              </small>
            </div>
          ))}
          {!logs.length && <p className="muted">No recorded audit events yet.</p>}
        </div>
      </Panel>
    </>
  );
}

export function ClerkProfilePage({ workspace }) {
  const { clerkProfile, permissions } = workspace;
  return (
    <>
      <PageHeader
        title="Clerk Profile & Granted Permissions"
        subtitle="Permissions below are centrally managed by the Super Admin."
      />
      <div className="clerk-two-col">
        <Panel title="Profile Information">
          <div className="padded">
            <dl className="admin-details">
              <div><dt>Full Name</dt><dd>{clerkProfile?.name || "—"}</dd></div>
              <div><dt>Employee ID</dt><dd>{clerkProfile?.employeeId || "—"}</dd></div>
              <div><dt>Designation</dt><dd>{clerkProfile?.designation || "Office Clerk"}</dd></div>
              <div><dt>Department</dt><dd>{clerkProfile?.department || "Administration"}</dd></div>
              <div><dt>Email</dt><dd>{clerkProfile?.email || "—"}</dd></div>
              <div><dt>Phone</dt><dd>{clerkProfile?.phone || "—"}</dd></div>
              <div><dt>Joined</dt><dd>{clerkProfile?.joined ? displayDate(clerkProfile.joined) : "—"}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={clerkProfile?.status || "Active"} /></dd></div>
            </dl>
          </div>
        </Panel>

        <Panel title={`Granted Permissions (${permissions.length})`}>
          <div className="padded" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {permissions.map((p) => (
              <span
                key={p}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 99,
                  padding: "5px 10px",
                  fontSize: 12,
                }}
                title={p}
              >
                {permissionLabel(p)}
              </span>
            ))}
            {!permissions.length && (
              <p className="muted">No specific permissions assigned yet.</p>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}

export function ClerkSettingsPage() {
  return (
    <>
      <PageHeader
        title="Account Preferences & Security"
        subtitle="Customize theme or change your prototype account password."
      />
      <div className="clerk-two-col">
        <Panel title="Appearance">
          <div className="padded actions between">
            <span>Switch light / dark theme</span>
            <ThemeToggle />
          </div>
        </Panel>
        <Panel title="Change Demo Password">
          <div className="padded">
            <PasswordForm />
          </div>
        </Panel>
      </div>
    </>
  );
}
