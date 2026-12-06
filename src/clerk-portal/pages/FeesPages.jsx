import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Download,
  IndianRupee,
  MessageSquare,
  Plus,
  Printer,
  RotateCcw,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import {
  applyLateFeeToInstalment,
  assignStructureToClass,
  collectStudentFee,
  computeDailyFeeSummary,
  computeOutstandingSummary,
  computeStudentFeeAccount,
  logReceiptReprint,
  requestConcession,
  requestFeeRefund,
  requestReceiptCancellation,
  saveFeeCategory,
  saveFeeStructure,
} from "../../shared/services/clerkFeeService.js";
import { recordClerkExport } from "../../shared/services/clerkOperationsService.js";
import {
  generateFeeReceiptPdf,
  generateFeeReportPdf,
  generateFeeStatementPdf,
} from "../../shared/utils/clerkPdfExport.js";
import { exportToCsv } from "../../shared/utils/exportUtils.js";
import {
  formatINR,
  formatINRAscii,
  paiseToRupeesNumber,
  rupeesToPaise,
} from "../../shared/utils/moneyUtils.js";
import { normalizeParentPhone } from "../../shared/utils/phoneUtils.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel, sessionLabel } from "../hooks/useClerkWorkspace.js";

export function FeeDashboardPage({ workspace }) {
  const { db, sessionId, can } = workspace;
  const summary = useMemo(
    () => computeOutstandingSummary(db, { sessionId }),
    [db, sessionId],
  );
  const daily = useMemo(() => computeDailyFeeSummary(db, today()), [db]);

  const classChartData = useMemo(() => {
    const map = new Map();
    for (const acc of summary.rows) {
      const label = classLabel(db, acc.student.classId);
      const entry = map.get(label) || {
        name: label,
        collected: 0,
        outstanding: 0,
      };
      entry.collected += paiseToRupeesNumber(acc.netCollectedPaise);
      entry.outstanding += paiseToRupeesNumber(Math.max(0, acc.balancePaise));
      map.set(label, entry);
    }
    return [...map.values()];
  }, [db, summary]);

  return (
    <>
      <PageHeader
        title="Fee Management Dashboard"
        subtitle="Real-time ledger totals computed from immutable assessments, concessions and receipts."
        action={
          can("fees.collect") && (
            <Link to="/clerk/fees/collect">
              <Button kind="primary" icon={IndianRupee}>
                Collect Fee
              </Button>
            </Link>
          )
        }
      />

      <section className="clerk-stats-grid">
        <div className="clerk-stat-card">
          <small>Today&apos;s Collection</small>
          <strong>{formatINR(daily.totalPaise)}</strong>
          <small>{daily.transactionCount} transaction(s)</small>
        </div>
        <div className="clerk-stat-card">
          <small>Total Billed (Session)</small>
          <strong>{formatINR(summary.totalBilledPaise)}</strong>
          <small>{summary.rows.length} student ledger(s)</small>
        </div>
        <div className="clerk-stat-card">
          <small>Net Collected</small>
          <strong>{formatINR(summary.totalCollectedPaise)}</strong>
          <small>{summary.paidCount} fully settled account(s)</small>
        </div>
        <div className="clerk-stat-card">
          <small>Total Outstanding</small>
          <strong>{formatINR(summary.totalOutstandingPaise)}</strong>
          <small>{summary.defaulterCount} overdue account(s)</small>
        </div>
        <div className="clerk-stat-card">
          <small>Approved Concessions</small>
          <strong>{formatINR(summary.totalConcessionsPaise)}</strong>
          <small>Approved via Super Admin</small>
        </div>
      </section>

      <div className="clerk-two-col">
        <Panel title="Class-wise Collected vs Outstanding (INR)">
          <div className="padded" style={{ height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="collected" name="Collected (INR)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="outstanding" name="Outstanding (INR)" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Recent Receipts & Mode Split">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {daily.modeBreakdown.length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {daily.modeBreakdown.map((m) => (
                  <span
                    key={m.mode}
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: "6px 10px",
                      fontSize: 12,
                    }}
                  >
                    {m.mode}: <strong>{formatINR(m.amountPaise)}</strong>
                  </span>
                ))}
              </div>
            )}
            {(db.feeReceipts || []).slice(0, 5).map((r) => {
              const stu = db.students.find((s) => s.id === r.studentId);
              return (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    borderBottom: "1px solid var(--border)",
                    paddingBottom: 8,
                  }}
                >
                  <div>
                    <strong>{r.receiptNumber}</strong> · {stu?.name || "Student"}
                    <div className="muted" style={{ fontSize: 12 }}>
                      {r.mode} · {displayDate(r.issuedAt)}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong>{formatINR(r.amountPaise)}</strong>
                    <div>
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </>
  );
}

export function CollectFeesPage({ workspace }) {
  const { db, sessionId, isPreview } = workspace;
  const [params] = useSearchParams();
  const { notify } = useToast();

  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState(
    params.get("student") || db.students?.[0]?.id || "",
  );
  const [selectedInstIds, setSelectedInstIds] = useState([]);
  const [amountRupees, setAmountRupees] = useState("");
  const [mode, setMode] = useState("UPI");
  const [paymentDate, setPaymentDate] = useState(today());
  const [referenceNumber, setReferenceNumber] = useState("");
  const [remarks, setRemarks] = useState("");
  const [allowAdvance, setAllowAdvance] = useState(false);
  const [paymentKey, setPaymentKey] = useState(() => crypto.randomUUID());
  const [lastReceipt, setLastReceipt] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const matchingStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (db.students || [])
      .filter((s) => s.status !== "Archived")
      .filter(
        (s) =>
          !q ||
          [s.name, s.admission, s.phone, s.guardianName]
            .join(" ")
            .toLowerCase()
            .includes(q),
      );
  }, [db.students, query]);

  const account = useMemo(
    () =>
      studentId
        ? computeStudentFeeAccount(db, studentId, { sessionId })
        : null,
    [db, studentId, sessionId],
  );

  function selectStudent(id) {
    setStudentId(id);
    setSelectedInstIds([]);
    setLastReceipt(null);
    setError("");
    const acc = computeStudentFeeAccount(db, id, { sessionId });
    if (acc && acc.balancePaise > 0) {
      setAmountRupees(String(paiseToRupeesNumber(acc.balancePaise)));
    } else {
      setAmountRupees("");
    }
  }

  function toggleInstalment(inst) {
    setSelectedInstIds((prev) => {
      const next = prev.includes(inst.id)
        ? prev.filter((x) => x !== inst.id)
        : [...prev, inst.id];
      const totalSelected = (account?.instalments || [])
        .filter((i) => next.includes(i.id))
        .reduce((s, i) => s + i.remainingPaise, 0);
      if (totalSelected > 0) {
        setAmountRupees(String(paiseToRupeesNumber(totalSelected)));
      }
      return next;
    });
  }

  async function handleCollect(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const amountPaise = rupeesToPaise(amountRupees);
      const res = await collectStudentFee(studentId, {
        idempotencyKey: paymentKey,
        sessionId,
        amountPaise,
        mode,
        paymentDate,
        referenceNumber,
        remarks,
        allowAdvance,
        instalmentIds: selectedInstIds,
      });
      setLastReceipt(res.receipt);
      setPaymentKey(crypto.randomUUID());
      setAmountRupees("");
      setReferenceNumber("");
      setRemarks("");
      setSelectedInstIds([]);
      notify(`Fee collected · Receipt ${res.receipt.receiptNumber}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Collect Fees & Generate Receipt"
        subtitle="Record partial or full payments in INR (exact integer-paise ledger) and issue sample PDF receipts."
      />

      <div className="clerk-two-col">
        <Panel title="1. Select Student & Fee Instalments">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            <SearchBar
              value={query}
              onChange={setQuery}
              placeholder="Search student name or admission no"
            />
            <Field label="Student">
              <select
                value={studentId}
                onChange={(e) => selectStudent(e.target.value)}
              >
                {matchingStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admission}) · {classLabel(db, s.classId)}
                  </option>
                ))}
              </select>
            </Field>

            {account && (
              <>
                <div className="clerk-stats-grid">
                  <div className="clerk-stat-card">
                    <small>Total Billed</small>
                    <strong>{formatINR(account.totalAssessedPaise)}</strong>
                  </div>
                  <div className="clerk-stat-card">
                    <small>Collected + Concessions</small>
                    <strong>
                      {formatINR(
                        account.netCollectedPaise +
                          account.approvedConcessionPaise -
                          account.approvedRefundPaise,
                      )}
                    </strong>
                  </div>
                  <div className="clerk-stat-card">
                    <small>Balance Due</small>
                    <strong>{formatINR(account.balancePaise)}</strong>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 8 }}>
                  <strong>Instalment Breakdown</strong>
                  {account.instalments.map((inst) => (
                    <label
                      key={inst.id}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: 10,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {inst.remainingPaise > 0 && (
                          <input
                            type="checkbox"
                            checked={selectedInstIds.includes(inst.id)}
                            onChange={() => toggleInstalment(inst)}
                          />
                        )}
                        <span>
                          <strong>{inst.label}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            Due {displayDate(inst.dueDate)} · Total{" "}
                            {formatINR(inst.totalWithLatePaise)}
                          </div>
                        </span>
                      </span>
                      <div style={{ textAlign: "right" }}>
                        <strong>{formatINR(inst.remainingPaise)}</strong>
                        <div>
                          <StatusBadge status={inst.status} />
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        </Panel>

        <Panel title="2. Record Fee Payment">
          <form
            className="padded"
            onSubmit={handleCollect}
            style={{ display: "grid", gap: 12 }}
          >
            <Field label="Amount Received (INR) *">
              <input
                required
                type="number"
                step="0.01"
                min="1"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="e.g. 4200"
              />
            </Field>
            <Field label="Payment Mode *">
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
                <option value="Cheque">Cheque</option>
              </select>
            </Field>
            <Field label="Payment Date">
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </Field>
            <Field
              label={
                mode === "Cash"
                  ? "Counter Slip Reference (optional)"
                  : `Transaction / UTR / Cheque Ref (${mode}) *`
              }
            >
              <input
                required={mode !== "Cash"}
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder={mode === "Cash" ? "Optional cash ref" : "Enter reference ID"}
              />
            </Field>
            <Field label="Remarks">
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Q2 tuition fee paid"
              />
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={allowAdvance}
                onChange={(e) => setAllowAdvance(e.target.checked)}
              />
              Allow advance / excess credit payment
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <Button
              type="submit"
              kind="primary"
              icon={IndianRupee}
              disabled={busy || isPreview || !studentId}
            >
              {busy ? "Recording…" : "Confirm Payment & Issue Receipt"}
            </Button>

            {lastReceipt && (
              <div className="clerk-receipt-box">
                <strong>Receipt Generated: {lastReceipt.receiptNumber}</strong>
                <span>
                  Amount: {formatINR(lastReceipt.amountPaise)} · Mode:{" "}
                  {lastReceipt.mode}
                </span>
                <div className="actions">
                  <Button
                    icon={Download}
                    onClick={() =>
                      generateFeeReceiptPdf({
                        db,
                        receiptId: lastReceipt.id,
                        layout: "a4",
                      })
                    }
                  >
                    Download Receipt (A4)
                  </Button>
                  <Button
                    icon={Printer}
                    onClick={() =>
                      generateFeeReceiptPdf({
                        db,
                        receiptId: lastReceipt.id,
                        layout: "compact",
                      })
                    }
                  >
                    Compact Slip PDF
                  </Button>
                </div>
              </div>
            )}
          </form>
        </Panel>
      </div>
    </>
  );
}

export function FeeAccountsPage({ workspace }) {
  const { db, sessionId } = workspace;
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(
    params.get("student") || db.students?.[0]?.id || "",
  );
  const summary = useMemo(
    () => computeOutstandingSummary(db, { sessionId }),
    [db, sessionId],
  );
  const selected = useMemo(
    () =>
      selectedId
        ? computeStudentFeeAccount(db, selectedId, { sessionId })
        : null,
    [db, selectedId, sessionId],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.rows.filter(
      (r) =>
        !q ||
        [r.student.name, r.student.admission].join(" ").toLowerCase().includes(q),
    );
  }, [summary.rows, search]);

  return (
    <>
      <PageHeader
        title="Student Fee Accounts & Ledgers"
        subtitle="Inspect per-student assessments, approved concessions, payments and net balance."
      />
      <div className="clerk-two-col">
        <Panel title="Student Fee Accounts">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search student"
            />
            {filtered.map((acc) => (
              <button
                key={acc.student.id}
                type="button"
                onClick={() => setSelectedId(acc.student.id)}
                style={{
                  border:
                    selectedId === acc.student.id
                      ? "2px solid var(--accent)"
                      : "1px solid var(--border)",
                  background: "var(--card)",
                  borderRadius: 8,
                  padding: 10,
                  textAlign: "left",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <strong>{acc.student.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {acc.student.admission} · {classLabel(db, acc.student.classId)}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <strong>{formatINR(acc.balancePaise)}</strong>
                  <div>
                    <StatusBadge status={acc.accountStatus} />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          title={
            selected ? `Ledger · ${selected.student.name}` : "Select a student"
          }
          action={
            selected && (
              <Button
                icon={Download}
                onClick={() =>
                  generateFeeStatementPdf({
                    db,
                    account: selected,
                    classLabelText: classLabel(db, selected.student.classId),
                    sessionName: sessionLabel(db, selected.sessionId),
                  })
                }
              >
                Statement PDF
              </Button>
            )
          }
        >
          {selected ? (
            <div className="padded" style={{ display: "grid", gap: 12 }}>
              <dl className="admin-details">
                <div><dt>Assessed</dt><dd>{formatINR(selected.totalAssessedPaise)}</dd></div>
                <div><dt>Concessions</dt><dd>{formatINR(selected.approvedConcessionPaise)}</dd></div>
                <div><dt>Collected</dt><dd>{formatINR(selected.netCollectedPaise)}</dd></div>
                <div><dt>Refunds</dt><dd>{formatINR(selected.approvedRefundPaise)}</dd></div>
                <div><dt>Balance Due</dt><dd><strong>{formatINR(selected.balancePaise)}</strong></dd></div>
                <div><dt>Status</dt><dd><StatusBadge status={selected.accountStatus} /></dd></div>
              </dl>
              <strong>Transactions</strong>
              {selected.payments.map((p) => (
                <div
                  key={p.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 10,
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <div>
                    <strong>{p.receiptNumber}</strong> · {p.mode}
                    <div className="muted" style={{ fontSize: 12 }}>
                      {displayDate(p.paymentDate)} · {p.referenceNumber || "—"}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong>{formatINR(p.amountPaise)}</strong>
                    <div><StatusBadge status={p.status} /></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Select a student" body="Choose a student to view full fee ledger." />
          )}
        </Panel>
      </div>
    </>
  );
}

export function FeeStructuresPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [catOpen, setCatOpen] = useState(false);
  const [strOpen, setStrOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: "", code: "", description: "" });
  const [strForm, setStrForm] = useState({
    name: "",
    classId: db.classes?.[0]?.id || "",
    tuition: "14400",
    exam: "1200",
    library: "800",
  });

  return (
    <>
      <PageHeader
        title="Fee Categories & Versioned Structures"
        subtitle="Configure fee heads and publish versioned fee plans without changing past receipts."
        action={
          can("fees.configure") &&
          !isPreview && (
            <div className="actions">
              <Button icon={Plus} onClick={() => setCatOpen(true)}>
                New Category
              </Button>
              <Button kind="primary" icon={Plus} onClick={() => setStrOpen(true)}>
                New Structure
              </Button>
            </div>
          )
        }
      />

      <div className="clerk-two-col">
        <Panel title="Fee Categories">
          <div className="padded" style={{ display: "grid", gap: 8 }}>
            {(db.feeCategories || []).map((c) => (
              <div
                key={c.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <strong>{c.name}</strong> ({c.code})
                  <div className="muted" style={{ fontSize: 12 }}>
                    {c.description}
                  </div>
                </div>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Active Fee Structures">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {(db.feeStructures || []).map((st) => (
              <div
                key={st.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  display: "grid",
                  gap: 6,
                }}
              >
                <div className="actions between">
                  <strong>
                    {st.name} (v{st.version || 1})
                  </strong>
                  <strong>{formatINR(st.totalPaise)}</strong>
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Class: {classLabel(db, st.classId)} · Effective{" "}
                  {displayDate(st.effectiveFrom)}
                </div>
                <div className="actions between">
                  <small className="muted">
                    {(st.items || [])
                      .map((i) => `${i.name}: ${formatINR(i.amountPaise)}`)
                      .join(" · ")}
                  </small>
                  {can("fees.configure") && !isPreview && (
                    <Button
                      onClick={async () => {
                        const cnt = await assignStructureToClass(st.id);
                        notify(`Applied structure to ${cnt} student(s)`);
                      }}
                    >
                      Apply to Class Students
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {catOpen && (
        <Modal title="Add Fee Category" onClose={() => setCatOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveFeeCategory(catForm);
                notify("Fee category added");
                setCatOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Category Name">
              <input
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              />
            </Field>
            <Field label="Short Code">
              <input
                required
                value={catForm.code}
                onChange={(e) => setCatForm({ ...catForm, code: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Save Category</Button>
          </form>
        </Modal>
      )}

      {strOpen && (
        <Modal title="Create Versioned Fee Structure" onClose={() => setStrOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveFeeStructure({
                  name: strForm.name,
                  classId: strForm.classId,
                  sessionId,
                  items: [
                    { categoryId: "fcat-tuition", name: "Tuition Fee", amountPaise: rupeesToPaise(strForm.tuition) },
                    { categoryId: "fcat-exam", name: "Examination Fee", amountPaise: rupeesToPaise(strForm.exam) },
                    { categoryId: "fcat-library", name: "Library & Labs", amountPaise: rupeesToPaise(strForm.library) },
                  ],
                });
                notify("Fee structure saved");
                setStrOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Plan Title">
              <input
                required
                value={strForm.name}
                onChange={(e) => setStrForm({ ...strForm, name: e.target.value })}
                placeholder="e.g. Class IX Annual Fee Plan"
              />
            </Field>
            <Field label="Class & Section">
              <select
                value={strForm.classId}
                onChange={(e) => setStrForm({ ...strForm, classId: e.target.value })}
              >
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tuition Amount (INR)">
              <input
                type="number"
                required
                value={strForm.tuition}
                onChange={(e) => setStrForm({ ...strForm, tuition: e.target.value })}
              />
            </Field>
            <Field label="Examination Fee (INR)">
              <input
                type="number"
                required
                value={strForm.exam}
                onChange={(e) => setStrForm({ ...strForm, exam: e.target.value })}
              />
            </Field>
            <Field label="Library & Labs (INR)">
              <input
                type="number"
                required
                value={strForm.library}
                onChange={(e) => setStrForm({ ...strForm, library: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Save Structure</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function FeeInstalmentsPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [statusFilter, setStatusFilter] = useState("Overdue");
  const [lateTarget, setLateTarget] = useState(null);
  const [lateAmount, setLateAmount] = useState("150");
  const [lateReason, setLateReason] = useState("Late fee penalty per school schedule");

  const summary = useMemo(
    () => computeOutstandingSummary(db, { sessionId }),
    [db, sessionId],
  );
  const items = useMemo(
    () =>
      summary.rows
        .flatMap((acc) =>
          acc.instalments.map((inst) => ({ ...inst, student: acc.student })),
        )
        .filter((i) => !statusFilter || i.status === statusFilter),
    [summary.rows, statusFilter],
  );

  return (
    <>
      <PageHeader
        title="Fee Instalments Tracker"
        subtitle="Monitor quarterly due dates, remaining balances and late fees."
      />
      <Panel title="Instalments by Status">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions">
            {["", "Overdue", "Partial", "Pending", "Paid"].map((st) => (
              <Button
                key={st || "all"}
                kind={statusFilter === st ? "primary" : undefined}
                onClick={() => setStatusFilter(st)}
              >
                {st || "All"}
              </Button>
            ))}
          </div>
          {items.slice(0, 40).map((i) => (
            <div
              key={i.id}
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
                <strong>
                  {i.student.name} ({i.student.admission})
                </strong>{" "}
                · {i.label}
                <div className="muted" style={{ fontSize: 12 }}>
                  Due {displayDate(i.dueDate)} · Remaining{" "}
                  <strong>{formatINR(i.remainingPaise)}</strong>
                </div>
              </div>
              <div className="actions">
                <StatusBadge status={i.status} />
                {can("fees.configure") && !isPreview && i.remainingPaise > 0 && (
                  <Button onClick={() => setLateTarget(i)}>Apply Late Fee</Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {lateTarget && (
        <Modal title="Apply Late Fee" onClose={() => setLateTarget(null)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await applyLateFeeToInstalment(
                lateTarget.id,
                rupeesToPaise(lateAmount),
                lateReason,
              );
              notify("Late fee added to instalment");
              setLateTarget(null);
            }}
          >
            <Field label="Late Fee Amount (INR)">
              <input
                type="number"
                required
                min="1"
                value={lateAmount}
                onChange={(e) => setLateAmount(e.target.value)}
              />
            </Field>
            <Field label="Reason">
              <input
                required
                value={lateReason}
                onChange={(e) => setLateReason(e.target.value)}
              />
            </Field>
            <Button type="submit" kind="primary">Apply Penalty</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function OutstandingFeesPage({ workspace }) {
  const { db, sessionId, isPreview } = workspace;
  const { notify } = useToast();
  const [classFilter, setClassFilter] = useState("");
  const [reminderAcc, setReminderAcc] = useState(null);
  const [templateMsg, setTemplateMsg] = useState("");

  const summary = useMemo(
    () => computeOutstandingSummary(db, { sessionId, classId: classFilter }),
    [db, sessionId, classFilter],
  );
  const dues = summary.rows.filter((r) => r.balancePaise > 0);

  return (
    <>
      <PageHeader
        title="Outstanding Fees & Reminders"
        subtitle={`${dues.length} student account(s) with remaining dues (${formatINR(summary.totalOutstandingPaise)} total).`}
      />
      <Panel title="Pending & Overdue Accounts">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter by class"
          >
            <option value="">All classes</option>
            {(db.classes || []).map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(db, c.id)}
              </option>
            ))}
          </select>

          {dues.map((acc) => {
            const phone = normalizeParentPhone(acc.student.phone);
            return (
              <div
                key={acc.student.id}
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
                    {acc.student.name} ({acc.student.admission})
                  </strong>{" "}
                  · {classLabel(db, acc.student.classId)}
                  <div className="muted" style={{ fontSize: 12 }}>
                    Balance: <strong>{formatINR(acc.balancePaise)}</strong> · Overdue:{" "}
                    {formatINR(acc.overduePaise)} · Contact: {phone.display}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={acc.accountStatus} />
                  {!isPreview && (
                    <Button
                      icon={MessageSquare}
                      onClick={() => {
                        setReminderAcc(acc);
                        setTemplateMsg(
                          `Dear Parent, gentle fee reminder from Mother Teresa Academy for ${acc.student.name} (${acc.student.admission}). Outstanding session balance is ${formatINRAscii(acc.balancePaise)}. Kindly clear dues at the school office.`,
                        );
                      }}
                    >
                      Prepare Reminder
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {reminderAcc && (
        <Modal
          title={`Fee Reminder Template · ${reminderAcc.student.name}`}
          onClose={() => setReminderAcc(null)}
        >
          <div style={{ display: "grid", gap: 10 }}>
            <Field label="Editable Message (User-confirmed WhatsApp / Copy only)">
              <textarea
                rows={4}
                value={templateMsg}
                onChange={(e) => setTemplateMsg(e.target.value)}
              />
            </Field>
            <div className="actions">
              <Button
                onClick={() => {
                  navigator.clipboard?.writeText(templateMsg);
                  notify("Reminder copied to clipboard");
                }}
              >
                Copy Notice Text
              </Button>
              {normalizeParentPhone(reminderAcc.student.phone).whatsappUrl && (
                <a
                  className="btn primary"
                  href={`${normalizeParentPhone(reminderAcc.student.phone).whatsappUrl}?text=${encodeURIComponent(templateMsg)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open WhatsApp Draft
                </a>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PaymentsAndReceiptsPage({ workspace, mode = "receipts" }) {
  const { db, can, isPreview } = workspace;
  const { notify } = useToast();
  const [search, setSearch] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");

  const receipts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (db.feeReceipts || []).filter((r) => {
      const stu = db.students.find((s) => s.id === r.studentId);
      if (!q) return true;
      return [r.receiptNumber, stu?.name, stu?.admission, r.mode]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [db, search]);

  return (
    <>
      <PageHeader
        title={mode === "payments" ? "Fee Payment History" : "Fee Receipts & Cancellations"}
        subtitle="Download A4/compact PDF receipts, reprint duplicate copies or request Admin cancellation."
      />

      <Panel title="Receipts & Transactions">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search receipt number, student or payment mode"
          />

          {receipts.map((rec) => {
            const stu = db.students.find((s) => s.id === rec.studentId);
            return (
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
                  gap: 10,
                }}
              >
                <div>
                  <strong>
                    {rec.receiptNumber} · {stu?.name || "Student"} ({stu?.admission || "—"})
                  </strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {formatINR(rec.amountPaise)} · {rec.mode} · Issued{" "}
                    {displayDate(rec.issuedAt)} · Reprints: {rec.reprintCount || 0}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={rec.status} />
                  {can("fees.receipt.generate") && (
                    <Button
                      icon={Download}
                      onClick={async () => {
                        await logReceiptReprint(rec.id);
                        await generateFeeReceiptPdf({
                          db,
                          receiptId: rec.id,
                          copyType: rec.reprintCount > 0 ? "Duplicate Copy" : "Original Copy",
                        });
                        notify(`Downloaded ${rec.receiptNumber}`);
                      }}
                    >
                      PDF Receipt
                    </Button>
                  )}
                  {can("fees.receipt.cancel.request") &&
                    !isPreview &&
                    rec.status === "Active" && (
                      <Button
                        icon={RotateCcw}
                        onClick={() => {
                          setCancelTarget(rec);
                          setCancelReason("");
                        }}
                      >
                        Request Cancellation
                      </Button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {cancelTarget && (
        <Modal
          title={`Request Cancellation · ${cancelTarget.receiptNumber}`}
          onClose={() => setCancelTarget(null)}
        >
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await requestReceiptCancellation(cancelTarget.id, cancelReason);
                notify("Cancellation request sent to Super Admin Approval Centre");
                setCancelTarget(null);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <p className="muted">
              Clerks cannot cancel receipts unilaterally. Super Admin approval
              will reverse the receipt in the student ledger while keeping an
              audit record.
            </p>
            <Field label="Reason for Cancellation *">
              <textarea
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Incorrect payment mode or duplicate cheque bounce"
              />
            </Field>
            <Button type="submit" kind="primary">
              Submit Cancellation Request
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ConcessionsAndRefundsPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [conOpen, setConOpen] = useState(false);
  const [refOpen, setRefOpen] = useState(false);
  const [cForm, setCForm] = useState({
    studentId: db.students?.[0]?.id || "",
    category: "Sibling Discount",
    amount: "2000",
    reason: "",
  });
  const [rForm, setRForm] = useState({
    studentId: db.students?.[0]?.id || "",
    amount: "1000",
    mode: "Bank Transfer",
    reason: "",
  });

  return (
    <>
      <PageHeader
        title="Fee Concessions & Refund Requests"
        subtitle="Submit discount waivers or refund adjustments for Super Admin approval."
        action={
          !isPreview && (
            <div className="actions">
              {can("fees.concession.request") && (
                <Button kind="primary" icon={Plus} onClick={() => setConOpen(true)}>
                  Request Concession
                </Button>
              )}
              {can("fees.refund.request") && (
                <Button icon={Plus} onClick={() => setRefOpen(true)}>
                  Request Refund
                </Button>
              )}
            </div>
          )
        }
      />

      <div className="clerk-two-col">
        <Panel title="Concession Requests">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {(db.feeConcessionRequests || []).map((req) => (
              <div
                key={req.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{req.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {formatINR(req.amountPaise)} · {req.reason}
                  </div>
                </div>
                <StatusBadge status={req.status} />
              </div>
            ))}
            {!(db.feeConcessionRequests || []).length && (
              <p className="muted">No concession requests yet.</p>
            )}
          </div>
        </Panel>

        <Panel title="Refund & Cancellation Requests">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {[...(db.feeRefundRequests || []), ...(db.feeReceiptCancellationRequests || [])].map(
              (req) => (
                <div
                  key={req.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 10,
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{req.name}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {formatINR(req.amountPaise)} · {req.reason}
                    </div>
                  </div>
                  <StatusBadge status={req.status} />
                </div>
              ),
            )}
          </div>
        </Panel>
      </div>

      {conOpen && (
        <Modal title="Submit Concession Request" onClose={() => setConOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await requestConcession(cForm.studentId, {
                  sessionId,
                  category: cForm.category,
                  amountPaise: rupeesToPaise(cForm.amount),
                  reason: cForm.reason,
                });
                notify("Concession request sent to Super Admin");
                setConOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Student">
              <select
                value={cForm.studentId}
                onChange={(e) => setCForm({ ...cForm, studentId: e.target.value })}
              >
                {(db.students || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admission})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Concession Type">
              <select
                value={cForm.category}
                onChange={(e) => setCForm({ ...cForm, category: e.target.value })}
              >
                <option>Sibling Discount</option>
                <option>Merit Scholarship</option>
                <option>Staff Ward Waiver</option>
                <option>Financial Hardship Relief</option>
              </select>
            </Field>
            <Field label="Amount (INR)">
              <input
                type="number"
                required
                min="1"
                value={cForm.amount}
                onChange={(e) => setCForm({ ...cForm, amount: e.target.value })}
              />
            </Field>
            <Field label="Justification Remarks">
              <textarea
                required
                rows={2}
                value={cForm.reason}
                onChange={(e) => setCForm({ ...cForm, reason: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Submit Request</Button>
          </form>
        </Modal>
      )}

      {refOpen && (
        <Modal title="Submit Fee Refund Request" onClose={() => setRefOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await requestFeeRefund(rForm.studentId, {
                  sessionId,
                  amountPaise: rupeesToPaise(rForm.amount),
                  mode: rForm.mode,
                  reason: rForm.reason,
                });
                notify("Refund request sent to Super Admin");
                setRefOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Student">
              <select
                value={rForm.studentId}
                onChange={(e) => setRForm({ ...rForm, studentId: e.target.value })}
              >
                {(db.students || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admission})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Refund Amount (INR)">
              <input
                type="number"
                required
                min="1"
                value={rForm.amount}
                onChange={(e) => setRForm({ ...rForm, amount: e.target.value })}
              />
            </Field>
            <Field label="Reason">
              <textarea
                required
                rows={2}
                value={rForm.reason}
                onChange={(e) => setRForm({ ...rForm, reason: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">Submit Refund Request</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function DailyCollectionAndReportsPage({ workspace, isReportHub = false }) {
  const { db, sessionId } = workspace;
  const { notify } = useToast();
  const [date, setDate] = useState(today());
  const daily = useMemo(() => computeDailyFeeSummary(db, date), [db, date]);
  const summary = useMemo(
    () => computeOutstandingSummary(db, { sessionId }),
    [db, sessionId],
  );

  async function downloadPdf(kind) {
    await recordClerkExport(`Fee-${kind}`, "PDF");
    if (kind === "daily") {
      await generateFeeReportPdf({
        db,
        title: `DAILY FEE COLLECTION REGISTER (${displayDate(date)})`,
        subtitle: `Transactions: ${daily.transactionCount} · Total: ${formatINRAscii(daily.totalPaise)}`,
        headers: ["Receipt No", "Student", "Class", "Mode", "Reference", "Amount"],
        rows: daily.payments.map((p) => {
          const s = db.students.find((x) => x.id === p.studentId);
          return [
            p.receiptNumber,
            s?.name || "—",
            classLabel(db, s?.classId),
            p.mode,
            p.referenceNumber || "—",
            formatINRAscii(p.amountPaise),
          ];
        }),
      });
    } else {
      await generateFeeReportPdf({
        db,
        title: "CONSOLIDATED OUTSTANDING FEES REPORT",
        subtitle: `Total Billed: ${formatINRAscii(summary.totalBilledPaise)} · Collected: ${formatINRAscii(summary.totalCollectedPaise)} · Due: ${formatINRAscii(summary.totalOutstandingPaise)}`,
        headers: ["Adm No", "Student", "Class", "Assessed", "Collected", "Balance", "Status"],
        rows: summary.rows.map((r) => [
          r.student.admission,
          r.student.name,
          classLabel(db, r.student.classId),
          formatINRAscii(r.totalAssessedPaise),
          formatINRAscii(r.netCollectedPaise),
          formatINRAscii(r.balancePaise),
          r.accountStatus,
        ]),
      });
    }
    notify("Report PDF downloaded");
  }

  return (
    <>
      <PageHeader
        title={isReportHub ? "Fee Reports & Exports" : "Daily Fee Collection Register"}
        subtitle="Reconcile end-of-day cash/UPI/bank totals and download official reports."
        action={
          <div className="actions">
            <Button icon={Download} onClick={() => downloadPdf("daily")}>
              Daily Collection PDF
            </Button>
            <Button kind="primary" icon={Download} onClick={() => downloadPdf("consolidated")}>
              Outstanding Summary PDF
            </Button>
          </div>
        }
      />

      <Panel title={`Collection Register · ${displayDate(date)}`}>
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="actions between">
            <Field label="Select Collection Date">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Button
              onClick={async () => {
                await recordClerkExport("Fee-Consolidated-CSV", "CSV");
                exportToCsv(
                  "fee-ledger-report",
                  ["Adm No", "Student", "Class", "Assessed INR", "Collected INR", "Balance INR", "Status"],
                  summary.rows.map((r) => [
                    r.student.admission,
                    r.student.name,
                    classLabel(db, r.student.classId),
                    paiseToRupeesNumber(r.totalAssessedPaise),
                    paiseToRupeesNumber(r.netCollectedPaise),
                    paiseToRupeesNumber(r.balancePaise),
                    r.accountStatus,
                  ]),
                );
                notify("Fee report CSV exported");
              }}
            >
              Export Ledger CSV
            </Button>
          </div>

          <div className="clerk-stats-grid">
            <div className="clerk-stat-card">
              <small>Selected Date Total</small>
              <strong>{formatINR(daily.totalPaise)}</strong>
              <small>{daily.transactionCount} receipt(s)</small>
            </div>
            {daily.modeBreakdown.map((m) => (
              <div key={m.mode} className="clerk-stat-card">
                <small>{m.mode} Total</small>
                <strong>{formatINR(m.amountPaise)}</strong>
              </div>
            ))}
          </div>

          {daily.payments.map((p) => {
            const stu = db.students.find((s) => s.id === p.studentId);
            return (
              <div
                key={p.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <strong>{p.receiptNumber}</strong> · {stu?.name || "Student"}
                </div>
                <strong>
                  {p.mode} · {formatINR(p.amountPaise)}
                </strong>
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
