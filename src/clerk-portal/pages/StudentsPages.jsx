import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  GraduationCap,
  IndianRupee,
  Plus,
  UserPlus,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
  StepIndicator,
  StudentAvatar,
  Tabs,
} from "../../shared/components/ui/index.jsx";
import { StudentPhotoManager } from "../../shared/components/StudentPhotoManager.jsx";
import { StudentCredentialsSuccessModal } from "../../shared/components/StudentCredentialsSuccessModal.jsx";
import { StudentAccountManagementPanel } from "../../shared/components/StudentAccountManagementPanel.jsx";
import { deriveStudentAccountState } from "../../shared/services/studentAccountService.js";
import {
  isValidStudentMobile,
  normalizeStudentMobile,
} from "../../shared/utils/studentId.js";
import {
  archiveOrWithdrawStudentViaClerk,
  createStudentViaClerk,
  importStudentsCsvViaClerk,
  promoteStudentsViaClerk,
  transferStudentViaClerk,
  updateGuardianViaClerk,
  updateStudentViaClerk,
} from "../../shared/services/clerkAdmissionsService.js";
import { computeStudentFeeAccount } from "../../shared/services/clerkFeeService.js";
import { saveStudentDocument, verifyStudentDocument } from "../../shared/services/clerkOperationsService.js";
import { exportToCsv } from "../../shared/utils/exportUtils.js";
import { formatINR } from "../../shared/utils/moneyUtils.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel, sessionLabel } from "../hooks/useClerkWorkspace.js";

export function StudentDirectoryPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const navigate = useNavigate();
  const { notify } = useToast();

  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("Active");
  const [accountStatusFilter, setAccountStatusFilter] = useState("");
  const [feeFilter, setFeeFilter] = useState("");
  const [page, setPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState([]);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [promoteTargetClass, setPromoteTargetClass] = useState("");
  const [promoteReason, setPromoteReason] = useState("Annual session promotion");
  const [csvText, setCsvText] = useState(
    "name,classId,guardianName,phone,gender\nAarav Mehta," +
      (db.classes?.[0]?.id || "class-0") +
      ",Rajesh Mehta,9810112233,Male",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canSeeFees = can("fees.view");

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (db.students || [])
      .map((s) => {
        const feeAccount = canSeeFees
          ? computeStudentFeeAccount(db, s.id, { sessionId })
          : null;
        const user = (db.users || []).find(
          (u) => u.profileId === s.id && u.role === "student",
        );
        const accountState = deriveStudentAccountState(s, user);
        return {
          student: s,
          className: classLabel(db, s.classId),
          feeAccount,
          accountState,
        };
      })
      .filter(({ student, feeAccount, accountState }) => {
        if (sessionId && student.sessionId && student.sessionId !== sessionId)
          return false;
        if (classFilter && student.classId !== classFilter) return false;
        if (statusFilter && student.status !== statusFilter) return false;
        if (accountStatusFilter && accountState.status !== accountStatusFilter)
          return false;
        if (
          feeFilter &&
          feeAccount &&
          feeAccount.accountStatus !== feeFilter
        )
          return false;
        if (q) {
          const hay = [
            student.name,
            student.studentId,
            student.admission,
            student.phone,
            student.guardianName,
            student.fatherName,
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [db, sessionId, classFilter, statusFilter, accountStatusFilter, feeFilter, search, canSeeFees]);

  const pageSize = 15;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = rows.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  async function handlePromote(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const targetCls = db.classes.find((c) => c.id === promoteTargetClass);
      const count = await promoteStudentsViaClerk(selectedIds, {
        targetClassId: promoteTargetClass,
        targetSessionId: targetCls?.sessionId || sessionId,
        reason: promoteReason,
      });
      notify(`Promoted ${count.length} student(s)`);
      setSelectedIds([]);
      setPromoteOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) throw Error("Enter header and at least one student row.");
      const headers = lines[0].split(",").map((h) => h.trim());
      const items = lines.slice(1).map((line) => {
        const cols = line.split(",").map((c) => c.trim());
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] ?? "";
        });
        return obj;
      });
      const created = await importStudentsCsvViaClerk(items);
      notify(`Imported ${created.length} student(s) cleanly`);
      setImportOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function exportDirectory() {
    exportToCsv(
      "students-directory",
      ["Student ID", "Admission No", "Name", "Class", "Roll", "Guardian", "Phone", "Account Status", "Status"],
      rows.map(({ student, className, accountState }) => [
        student.studentId || "",
        student.admission || "",
        student.name,
        className,
        student.roll || "",
        student.guardianName || student.fatherName || "",
        student.phone || "",
        accountState.status,
        student.status,
      ]),
    );
    notify("Student directory exported to CSV");
  }

  return (
    <>
      <PageHeader
        title="Student Directory"
        subtitle={`${rows.length} student record(s) matched`}
        action={
          <div className="actions">
            {can("reports.export") && (
              <Button icon={Download} onClick={exportDirectory}>
                Export CSV
              </Button>
            )}
            {can("students.create") && !isPreview && (
              <>
                <Button icon={FileUp} onClick={() => setImportOpen(true)}>
                  Import CSV
                </Button>
                <Link to="/clerk/students/register">
                  <Button kind="primary" icon={UserPlus}>
                    Register Student
                  </Button>
                </Link>
              </>
            )}
          </div>
        }
      />

      <Panel title="Search & Filter Students">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <SearchBar
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(0);
              }}
              placeholder="Name, Student ID, admission no, guardian or phone"
            />
            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All classes & sections</option>
              {(db.classes || [])
                .filter((c) => c.status !== "Archived")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
            </select>
            <select
              aria-label="Filter by account status"
              value={accountStatusFilter}
              onChange={(e) => {
                setAccountStatusFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All account statuses</option>
              <option value="Active">Active</option>
              <option value="Password Setup Pending">Password Setup Pending</option>
              <option value="Account Not Created">Account Not Created</option>
              <option value="Provisioning Failed">Provisioning Failed</option>
              <option value="Disabled">Disabled</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="">All statuses</option>
              <option value="Active">Active</option>
              <option value="Withdrawn">Withdrawn</option>
              <option value="Archived">Archived</option>
            </select>
            {canSeeFees && (
              <select
                aria-label="Filter by fee status"
                value={feeFilter}
                onChange={(e) => {
                  setFeeFilter(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All fee statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Due">Due</option>
                <option value="Overdue">Overdue</option>
              </select>
            )}
          </div>

          {selectedIds.length > 0 && can("students.promote") && !isPreview && (
            <div className="actions between" style={{ background: "var(--page)", padding: 10, borderRadius: 8 }}>
              <strong>{selectedIds.length} student(s) selected</strong>
              <div className="actions">
                <Button icon={GraduationCap} kind="primary" onClick={() => setPromoteOpen(true)}>
                  Promote Selected
                </Button>
                <Button onClick={() => setSelectedIds([])}>Clear</Button>
              </div>
            </div>
          )}

          {visible.length === 0 ? (
            <EmptyState
              title="No matching students"
              body="Adjust class, status, or search filters."
            />
          ) : (
            <div className="clerk-responsive-table">
              <div className="clerk-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      {can("students.promote") && <th className="nowrap"></th>}
                      <th>Student</th>
                      <th className="nowrap">Student ID</th>
                      <th className="nowrap">Adm No.</th>
                      <th className="nowrap">Class</th>
                      <th>Guardian & Phone</th>
                      {canSeeFees && <th className="nowrap">Fee Balance</th>}
                      <th className="nowrap">Portal Account</th>
                      <th className="nowrap">Status</th>
                      <th className="nowrap"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ student, className, feeAccount, accountState }) => (
                      <tr key={student.id}>
                        {can("students.promote") && (
                          <td className="nowrap">
                            <input
                              type="checkbox"
                              aria-label={`Select ${student.name}`}
                              checked={selectedIds.includes(student.id)}
                              onChange={() => toggleSelect(student.id)}
                            />
                          </td>
                        )}
                        <td className="student-cell">
                          <Link
                            to={`/clerk/students/${student.id}`}
                            style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}
                          >
                            <StudentAvatar
                              name={student.name}
                              index={student.roll || 0}
                              photo={student.photo}
                              photoId={student.photoId}
                            />
                            <span>{student.name}</span>
                          </Link>
                        </td>
                        <td className="nowrap" style={{ fontFamily: "monospace", fontWeight: 600 }}>
                          {student.studentId || "—"}
                        </td>
                        <td className="nowrap">{student.admission || "—"}</td>
                        <td className="class-cell">
                          {className} (Roll {student.roll || "—"})
                        </td>
                        <td>
                          <div>{student.guardianName || student.fatherName || "—"}</div>
                          <small className="muted">{student.phone || "No phone"}</small>
                        </td>
                        {canSeeFees && (
                          <td className="nowrap">
                            <strong>
                              {formatINR(feeAccount?.balancePaise || 0)}
                            </strong>{" "}
                            <StatusBadge status={feeAccount?.accountStatus || "Paid"} />
                          </td>
                        )}
                        <td className="nowrap">
                          <StatusBadge tone={accountState.tone}>
                            {accountState.status}
                          </StatusBadge>
                        </td>
                        <td className="nowrap">
                          <StatusBadge status={student.status} />
                        </td>
                        <td className="nowrap">
                          <div className="actions">
                            <Button onClick={() => navigate(`/clerk/students/${student.id}`)}>
                              Profile
                            </Button>
                            {can("fees.collect") && !isPreview && (
                              <Link to={`/clerk/fees/collect?student=${student.id}`}>
                                <Button icon={IndianRupee}>Pay</Button>
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="clerk-mobile-list">
                {visible.map(({ student, className, feeAccount, accountState }) => (
                  <div key={student.id} className="clerk-mobile-card">
                    <div className="clerk-mobile-card-head">
                      <div>
                        <strong>{student.name}</strong>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {student.studentId || "No ID"} · {student.admission} · {className}
                        </div>
                      </div>
                      <StatusBadge tone={accountState.tone}>{accountState.status}</StatusBadge>
                    </div>
                    <div style={{ fontSize: 13 }}>
                      Guardian: {student.guardianName || student.fatherName || "—"} ·{" "}
                      {student.phone || "No phone"}
                    </div>
                    {canSeeFees && (
                      <div style={{ fontSize: 13 }}>
                        Fee Balance:{" "}
                        <strong>{formatINR(feeAccount?.balancePaise || 0)}</strong> (
                        {feeAccount?.accountStatus})
                      </div>
                    )}
                    <div className="actions">
                      <Button onClick={() => navigate(`/clerk/students/${student.id}`)}>
                        Open Profile
                      </Button>
                      {can("fees.collect") && !isPreview && (
                        <Link to={`/clerk/fees/collect?student=${student.id}`}>
                          <Button kind="primary">Collect Fee</Button>
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pageCount > 1 && (
            <div className="actions between">
              <small className="muted">
                Page {safePage + 1} of {pageCount}
              </small>
              <div className="actions">
                <Button
                  icon={ChevronLeft}
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  disabled={safePage + 1 >= pageCount}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight size={15} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </Panel>

      {promoteOpen && (
        <Modal title="Promote Selected Students" onClose={() => setPromoteOpen(false)}>
          <form onSubmit={handlePromote} style={{ display: "grid", gap: 12 }}>
            <p className="muted">
              Promoting {selectedIds.length} active student(s) preserves their historical
              enrolments, marks, attendance and receipts.
            </p>
            <Field label="Target Class & Section">
              <select
                required
                value={promoteTargetClass}
                onChange={(e) => setPromoteTargetClass(e.target.value)}
              >
                <option value="">Choose destination class</option>
                {(db.classes || [])
                  .filter((c) => c.status !== "Archived")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(db, c.id)} ({sessionLabel(db, c.sessionId)})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Promotion Remarks">
              <input
                required
                value={promoteReason}
                onChange={(e) => setPromoteReason(e.target.value)}
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Confirm Promotion
            </Button>
          </form>
        </Modal>
      )}

      {importOpen && (
        <Modal title="Bulk Import Students (CSV)" onClose={() => setImportOpen(false)}>
          <form onSubmit={handleCsvImport} style={{ display: "grid", gap: 12 }}>
            <p className="muted">
              Provide CSV headers <code>name,classId,guardianName,phone,gender</code>.
            </p>
            <Field label="CSV Content">
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                required
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Import Students
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function RegisterStudentPage({ workspace }) {
  const { db, sessionId } = workspace;
  const navigate = useNavigate();
  const { notify } = useToast();

  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdCredentials, setCreatedCredentials] = useState(null);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `clerk-reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  const [form, setForm] = useState({
    name: "",
    gender: "Female",
    dob: "",
    bloodGroup: "",
    admission: "",
    admissionDate: today(),
    previousSchool: "",
    fatherName: "",
    motherName: "",
    guardianName: "",
    relationship: "Father",
    phone: "",
    email: "",
    address: "",
    emergencyNotes: "",
    classId: db.classes?.[0]?.id || "",
    roll: "",
    feeCategory: "Regular",
    transport: "",
    assignFeeStructure: true,
    accountStatus: "Active",
  });

  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const created = await createStudentViaClerk({
        ...form,
        sessionId,
        idempotencyKey,
        requireMobile: true,
      });
      notify(`Registered ${created.name} (${created.studentId || created.admission})`);
      if (created._credentials) {
        setCreatedCredentials(created._credentials);
      } else {
        navigate(`/clerk/students/${created.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const steps = ["Student Info", "Parents & Contact", "Academic & Fees", "Review & Submit"];

  return (
    <>
      <PageHeader
        title="Register New Student"
        subtitle="Multi-step admission registration synced across Admin, Clerk and Teacher portals."
        action={
          <Link to="/clerk/students">
            <Button>Back to Directory</Button>
          </Link>
        }
      />

      <Panel title="Student Registration Form">
        <div className="padded" style={{ display: "grid", gap: 16 }}>
          <StepIndicator steps={steps} current={step} />

          {step === 0 && (
            <div className="clerk-form-grid">
              <Field label="Student Full Name *">
                <input
                  required
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  placeholder="Enter full name"
                />
              </Field>
              <Field label="Admission Number (auto if blank)">
                <input
                  value={form.admission}
                  onChange={(e) => set("admission", e.target.value)}
                  placeholder="e.g. ADM-2026-105"
                />
              </Field>
              <Field label="Gender">
                <select value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </Field>
              <Field label="Date of Birth">
                <input type="date" value={form.dob} onChange={(e) => set("dob", e.target.value)} />
              </Field>
              <Field label="Blood Group">
                <input
                  value={form.bloodGroup}
                  onChange={(e) => set("bloodGroup", e.target.value)}
                  placeholder="e.g. O+"
                />
              </Field>
              <Field label="Admission Date">
                <input
                  type="date"
                  value={form.admissionDate}
                  onChange={(e) => set("admissionDate", e.target.value)}
                />
              </Field>
              <Field label="Previous School" wide>
                <input
                  value={form.previousSchool}
                  onChange={(e) => set("previousSchool", e.target.value)}
                />
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="clerk-form-grid">
              <Field label="Father's Name">
                <input value={form.fatherName} onChange={(e) => set("fatherName", e.target.value)} />
              </Field>
              <Field label="Mother's Name">
                <input value={form.motherName} onChange={(e) => set("motherName", e.target.value)} />
              </Field>
              <Field label="Primary Guardian Name *">
                <input
                  required
                  value={form.guardianName}
                  onChange={(e) => set("guardianName", e.target.value)}
                  placeholder="Defaults to Father/Mother if set"
                />
              </Field>
              <Field label="Relationship">
                <select
                  value={form.relationship}
                  onChange={(e) => set("relationship", e.target.value)}
                >
                  <option value="Father">Father</option>
                  <option value="Mother">Mother</option>
                  <option value="Guardian">Guardian</option>
                </select>
              </Field>
              <Field label="Student Mobile Number (Unique Student ID) *">
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="10-digit mobile e.g. 9810112233"
                />
              </Field>
              <Field label="Email Address">
                <input
                  type="email" required
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                />
              </Field>
              <Field label="Residential Address" wide>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="clerk-form-grid">
              <Field label="Class & Section *">
                <select
                  required
                  value={form.classId}
                  onChange={(e) => set("classId", e.target.value)}
                >
                  <option value="">Select class</option>
                  {(db.classes || [])
                    .filter((c) => c.status !== "Archived")
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {classLabel(db, c.id)}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Roll Number (auto if blank)">
                <input
                  type="number"
                  min={1}
                  value={form.roll}
                  onChange={(e) => set("roll", e.target.value)}
                />
              </Field>
              <Field label="Fee Category">
                <input
                  value={form.feeCategory}
                  onChange={(e) => set("feeCategory", e.target.value)}
                />
              </Field>
              <Field label="Transport / Bus Route">
                <input
                  value={form.transport}
                  onChange={(e) => set("transport", e.target.value)}
                />
              </Field>
              <label className="check-label span2">
                <input
                  type="checkbox"
                  checked={form.assignFeeStructure}
                  onChange={(e) => set("assignFeeStructure", e.target.checked)}
                />
                Automatically generate session fee assessments & instalments from active class fee structure
              </label>
            </div>
          )}

          {step === 3 && (
            <dl className="admin-details">
              <div><dt>Full Name</dt><dd>{form.name || "—"}</dd></div>
              <div><dt>Class & Section</dt><dd>{classLabel(db, form.classId)}</dd></div>
              <div><dt>Admission No</dt><dd>{form.admission || "Auto-generated"}</dd></div>
              <div><dt>Primary Guardian</dt><dd>{form.guardianName || form.fatherName || "—"}</dd></div>
              <div><dt>Student ID (Mobile No.)</dt><dd>{normalizeStudentMobile(form.phone) || form.phone || "—"}</dd></div>
              <div><dt>Fee Structure</dt><dd>{form.assignFeeStructure ? "Auto-assign class plan" : "Manual later"}</dd></div>
            </dl>
          )}

          {error && <p className="error" role="alert">{error}</p>}

          <div className="actions between">
            <Button
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Previous
            </Button>
            {step < steps.length - 1 ? (
              <Button
                kind="primary"
                onClick={() => {
                  if (step === 0 && !form.name.trim()) {
                    setError("Enter the student's full name.");
                    return;
                  }
                  if (step === 1 && !isValidStudentMobile(form.phone)) {
                    setError(
                      "Enter a valid student mobile number (this is used as their unique Student ID).",
                    );
                    return;
                  }
                  setError("");
                  setStep((s) => s + 1);
                }}
              >
                Continue
              </Button>
            ) : (
              <Button kind="primary" icon={Plus} disabled={busy} onClick={submit}>
                Complete Registration
              </Button>
            )}
          </div>
        </div>
      </Panel>

      {createdCredentials && (
        <StudentCredentialsSuccessModal
          data={createdCredentials}
          title="Student Registered & Account Created"
          onClose={() => {
            const targetId = createdCredentials.profileId;
            setCreatedCredentials(null);
            navigate(`/clerk/students/${targetId}`);
          }}
          onViewProfile={() => {
            const targetId = createdCredentials.profileId;
            setCreatedCredentials(null);
            navigate(`/clerk/students/${targetId}`);
          }}
          onRegisterAnother={() => {
            setCreatedCredentials(null);
            setStep(0);
            setError("");
            setIdempotencyKey(
              `clerk-reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            );
            setForm((prev) => ({
              ...prev,
              name: "",
              dob: "",
              bloodGroup: "",
              admission: "",
              previousSchool: "",
              fatherName: "",
              motherName: "",
              guardianName: "",
              phone: "",
              email: "",
              address: "",
              roll: "",
            }));
          }}
        />
      )}
    </>
  );
}

export function StudentProfilePage({ workspace }) {
  const { studentId } = useParams();
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const student = (db.students || []).find((s) => s.id === studentId);
  const [tab, setTab] = useState("Overview");
  const [editing, setEditing] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState("");
  const [guardianOpen, setGuardianOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);

  const [editForm, setEditForm] = useState({});
  const [transferForm, setTransferForm] = useState({ toClassId: "", roll: "", reason: "" });
  const [archiveReason, setArchiveReason] = useState("");
  const [gForm, setGForm] = useState({ guardianName: "", relationship: "Father", phone: "", email: "" });
  const [docForm, setDocForm] = useState({ documentType: "Birth Certificate", fileName: "", status: "Pending" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!student) {
    return (
      <EmptyState
        title="Student not found"
        body="This student record does not exist."
        action={<Link to="/clerk/students"><Button kind="primary">Back to Directory</Button></Link>}
      />
    );
  }

  const feeAccount = can("fees.view")
    ? computeStudentFeeAccount(db, student.id, { sessionId })
    : null;
  const enrolments = (db.studentEnrollments || []).filter(
    (e) => e.studentId === student.id,
  );
  const guardians = (db.guardianRelationships || []).filter(
    (g) => g.studentId === student.id,
  );
  const documents = (db.studentDocuments || []).filter(
    (d) => d.studentId === student.id,
  );
  const marks = can("marks.view")
    ? (db.studentMarks || []).filter((m) => m.studentId === student.id)
    : [];

  const tabs = [
    "Overview",
    "Portal Account",
    "Guardians",
    "Enrolment & Actions",
    ...(can("documents.manage") ? ["Documents"] : []),
    ...(can("fees.view") ? ["Fee Ledger"] : []),
    ...(can("marks.view") ? ["Academics"] : []),
  ];

  async function saveProfileEdit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await updateStudentViaClerk(student.id, editForm);
      notify("Student profile updated");
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link className="text-btn" to="/clerk/students">
        ← Back to Student Directory
      </Link>
      <PageHeader
        title={`${student.name} (${student.studentId || student.admission || "—"})`}
        subtitle={`${classLabel(db, student.classId)} · Adm ${student.admission || "—"} · Roll ${student.roll || "—"}`}
        action={
          <div className="actions">
            <StatusBadge status={student.status} />
            {can("fees.collect") && !isPreview && (
              <Link to={`/clerk/fees/collect?student=${student.id}`}>
                <Button kind="primary" icon={IndianRupee}>
                  Collect Fee
                </Button>
              </Link>
            )}
          </div>
        }
      />

      <Tabs items={tabs} value={tab} onChange={setTab} />

      {tab === "Overview" && (
        <Panel
          title="Student Profile Details"
          action={
            can("students.edit") &&
            !isPreview && (
              <Button
                onClick={() => {
                  setEditForm({ ...student });
                  setEditing(true);
                }}
              >
                Edit Profile
              </Button>
            )
          }
        >
          <div className="padded" style={{ display: "grid", gap: 16 }}>
            <StudentPhotoManager
              student={student}
              readOnly={!can("students.edit") || isPreview}
            />
            <dl className="admin-details">
              <div><dt>Full Name</dt><dd>{student.name}</dd></div>
              <div><dt>Student ID (Mobile No.)</dt><dd style={{ fontFamily: "monospace", fontWeight: 700 }}>{student.studentId || student.phone || "—"}</dd></div>
              <div><dt>Admission No</dt><dd>{student.admission}</dd></div>
              <div><dt>Class & Section</dt><dd>{classLabel(db, student.classId)}</dd></div>
              <div><dt>Roll Number</dt><dd>{student.roll || "—"}</dd></div>
              <div><dt>Date of Birth</dt><dd>{student.dob ? displayDate(student.dob) : "—"}</dd></div>
              <div><dt>Gender</dt><dd>{student.gender || "—"}</dd></div>
              <div><dt>Father&apos;s Name</dt><dd>{student.fatherName || "—"}</dd></div>
              <div><dt>Mother&apos;s Name</dt><dd>{student.motherName || "—"}</dd></div>
              <div><dt>Phone</dt><dd>{student.phone || "—"}</dd></div>
              <div><dt>Address</dt><dd>{student.address || "—"}</dd></div>
            </dl>
          </div>
        </Panel>
      )}

      {tab === "Portal Account" && (
        <StudentAccountManagementPanel
          db={db}
          student={student}
          isAdmin={false}
          canManageAccounts={can("students.manageAccounts") && !isPreview}
          canResetPassword={can("students.resetPassword") && !isPreview}
          canCreate={can("students.create") && !isPreview}
        />
      )}

      {tab === "Guardians" && (
        <Panel
          title="Parent & Guardian Records"
          action={
            can("guardians.edit") &&
            !isPreview && (
              <Button
                icon={Plus}
                onClick={() => {
                  const primary = guardians[0];
                  setGForm({
                    guardianId: primary?.id || "",
                    guardianName: primary?.guardianName || student.guardianName || "",
                    relationship: primary?.relationship || "Father",
                    phone: primary?.phone || student.phone || "",
                    email: primary?.email || student.email || "",
                  });
                  setGuardianOpen(true);
                }}
              >
                Update Primary Guardian
              </Button>
            )
          }
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {guardians.map((g) => (
              <div
                key={g.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong>{g.guardianName}</strong> ({g.relationship})
                  <div className="muted" style={{ fontSize: 13 }}>
                    {g.phone || "No phone"} · {g.email || "No email"}
                  </div>
                </div>
                {g.isPrimary && <StatusBadge status="Active" />}
              </div>
            ))}
            {!guardians.length && (
              <p className="muted">No guardian contact record stored yet.</p>
            )}
          </div>
        </Panel>
      )}

      {tab === "Enrolment & Actions" && (
        <Panel title="Enrolment History & Transfers">
          <div className="padded" style={{ display: "grid", gap: 14 }}>
            <div className="actions">
              {can("students.transfer") && !isPreview && student.status === "Active" && (
                <Button icon={ArrowLeftRight} onClick={() => setTransferOpen(true)}>
                  Transfer Class / Section
                </Button>
              )}
              {can("students.archive") && !isPreview && student.status === "Active" && (
                <>
                  <Button onClick={() => setArchiveTarget("Withdrawn")}>Mark Withdrawn</Button>
                  <Button icon={Archive} onClick={() => setArchiveTarget("Archived")}>
                    Archive Student
                  </Button>
                </>
              )}
            </div>
            {enrolments.map((en) => (
              <div
                key={en.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>
                  {classLabel(db, en.classId)} ({sessionLabel(db, en.sessionId)}) · Roll {en.roll || "—"}
                </span>
                <StatusBadge status={en.status} />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === "Documents" && (
        <Panel
          title="Verification Documents"
          action={
            !isPreview && (
              <Button icon={Plus} onClick={() => setDocOpen(true)}>
                Add Document
              </Button>
            )
          }
        >
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {documents.map((d) => (
              <div
                key={d.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{d.documentType}</strong> · {d.fileName}
                  <div className="muted" style={{ fontSize: 12 }}>
                    {d.notes || "No remarks"}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={d.status} />
                  {!isPreview && d.status !== "Verified" && (
                    <Button
                      onClick={async () => {
                        await verifyStudentDocument(d.id, "Verified", "Verified on student profile");
                        notify("Document marked Verified");
                      }}
                    >
                      Verify
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {!documents.length && (
              <p className="muted">No document entries recorded for this student.</p>
            )}
          </div>
        </Panel>
      )}

      {tab === "Fee Ledger" && feeAccount && (
        <Panel
          title="Session Fee Ledger Summary"
          action={
            <Link to={`/clerk/fees/accounts?student=${student.id}`}>
              <Button>Open Full Fee Ledger</Button>
            </Link>
          }
        >
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            <div className="clerk-stats-grid">
              <div className="clerk-stat-card">
                <small>Assessed Fees</small>
                <strong>{formatINR(feeAccount.totalAssessedPaise)}</strong>
              </div>
              <div className="clerk-stat-card">
                <small>Concessions</small>
                <strong>{formatINR(feeAccount.approvedConcessionPaise)}</strong>
              </div>
              <div className="clerk-stat-card">
                <small>Net Collected</small>
                <strong>{formatINR(feeAccount.netCollectedPaise)}</strong>
              </div>
              <div className="clerk-stat-card">
                <small>Net Balance</small>
                <strong>{formatINR(feeAccount.balancePaise)}</strong>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {tab === "Academics" && (
        <Panel title="Examination Marks Recorded">
          <div className="padded" style={{ display: "grid", gap: 8 }}>
            {marks.map((m) => {
              const ex = db.examinations.find((e) => e.id === m.examId);
              const sub = db.subjects.find((s) => s.id === m.subjectId);
              return (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    borderBottom: "1px solid var(--border)",
                    paddingBottom: 6,
                  }}
                >
                  <span>
                    {ex?.name || "Exam"} · {sub?.name || "Subject"}
                  </span>
                  <strong>
                    {m.absent ? "Absent" : `${m.totalMarks ?? "—"} / ${m.maxMarks ?? "—"}`}
                  </strong>
                </div>
              );
            })}
            {!marks.length && <p className="muted">No marks entered yet.</p>}
          </div>
        </Panel>
      )}

      {editing && (
        <Modal title="Edit Student Profile" onClose={() => setEditing(false)}>
          <form onSubmit={saveProfileEdit} style={{ display: "grid", gap: 10 }}>
            <Field label="Student Name">
              <input
                required
                value={editForm.name || ""}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              />
            </Field>
            <Field label="Roll Number">
              <input
                type="number"
                value={editForm.roll || ""}
                onChange={(e) => setEditForm({ ...editForm, roll: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <input
                value={editForm.phone || ""}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <textarea
                rows={2}
                value={editForm.address || ""}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Save Profile
            </Button>
          </form>
        </Modal>
      )}

      {guardianOpen && (
        <Modal title="Update Primary Guardian" onClose={() => setGuardianOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await updateGuardianViaClerk(student.id, gForm);
                notify("Guardian details synced across portals");
                setGuardianOpen(false);
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Guardian Name">
              <input
                required
                value={gForm.guardianName}
                onChange={(e) => setGForm({ ...gForm, guardianName: e.target.value })}
              />
            </Field>
            <Field label="Relationship">
              <select
                value={gForm.relationship}
                onChange={(e) => setGForm({ ...gForm, relationship: e.target.value })}
              >
                <option>Father</option>
                <option>Mother</option>
                <option>Guardian</option>
              </select>
            </Field>
            <Field label="Phone">
              <input
                required
                value={gForm.phone}
                onChange={(e) => setGForm({ ...gForm, phone: e.target.value })}
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Save Guardian Contact
            </Button>
          </form>
        </Modal>
      )}

      {transferOpen && (
        <Modal title="Transfer Student to Class / Section" onClose={() => setTransferOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await transferStudentViaClerk(student.id, transferForm);
                notify("Student transferred");
                setTransferOpen(false);
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Destination Class & Section">
              <select
                required
                value={transferForm.toClassId}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, toClassId: e.target.value })
                }
              >
                <option value="">Select class</option>
                {(db.classes || [])
                  .filter((c) => c.status !== "Archived" && c.id !== student.classId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(db, c.id)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Reason for Transfer">
              <input
                required
                value={transferForm.reason}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, reason: e.target.value })
                }
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Confirm Transfer
            </Button>
          </form>
        </Modal>
      )}

      {docOpen && (
        <Modal title="Add Verification Document" onClose={() => setDocOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await saveStudentDocument(student.id, docForm);
              notify("Document metadata added");
              setDocOpen(false);
            }}
          >
            <Field label="Document Type">
              <input
                required
                value={docForm.documentType}
                onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}
              />
            </Field>
            <Field label="File Name / Reference">
              <input
                required
                value={docForm.fileName}
                onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })}
                placeholder="e.g. birth_certificate.pdf"
              />
            </Field>
            <Field label="Status">
              <select
                value={docForm.status}
                onChange={(e) => setDocForm({ ...docForm, status: e.target.value })}
              >
                <option>Pending</option>
                <option>Verified</option>
                <option>Incomplete</option>
              </select>
            </Field>
            <Button type="submit" kind="primary">Save Document Record</Button>
          </form>
        </Modal>
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={`Confirm ${archiveTarget} Status`}
          label={`Confirm ${archiveTarget}`}
          onClose={() => setArchiveTarget("")}
          onConfirm={async () => {
            try {
              await archiveOrWithdrawStudentViaClerk(student.id, archiveTarget, archiveReason || `Marked ${archiveTarget}`);
              notify(`Student marked ${archiveTarget}`);
              setArchiveTarget("");
            } catch (err) {
              notify(err.message, true);
            }
          }}
        >
          <div style={{ display: "grid", gap: 8 }}>
            <p>
              Marking {student.name} as <strong>{archiveTarget}</strong> deactivates
              portal login while preserving all marks, attendance and receipts.
            </p>
            <Field label="Reason *">
              <input
                required
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
              />
            </Field>
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}
