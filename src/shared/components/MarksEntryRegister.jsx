import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Table2,
  Upload,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FilterDropdown,
  Modal,
  Panel,
  ProgressBar,
  SearchBar,
  SelectInput,
  StatusBadge,
  StudentAvatar,
} from "./ui/index.jsx";
import {
  computeResponsibilitySummary,
  evaluateStudentMark,
  validateComponentScore,
} from "../utils/examinationUtils.js";

function buildInitialEntries(students, existingMarks) {
  const byStu = new Map((existingMarks || []).map((m) => [m.studentId, m]));
  return Object.fromEntries(
    (students || []).map((s) => {
      const m = byStu.get(s.id);
      return [
        s.id,
        {
          examStatus: m?.absent ? "Absent" : m?.examStatus || "Present",
          scores: m?.scores ? { ...m.scores } : {},
          remarks: m?.remarks || "",
        },
      ];
    }),
  );
}

function parseCsvLines(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(",").map((c) => c.trim().replace(/^"|"$/g, "")));
}

export function MarksEntryRegister({
  exam,
  examSubject,
  responsibility,
  components,
  scheme,
  roster,
  existingMarks,
  locked = false,
  isAdmin = false,
  draftStorageKey = "",
  onSaveDraft,
  onSubmit,
  onAdminApprove,
  onRequestCorrection,
  onNotify,
}) {
  const [localEntries, setLocalEntries] = useState(() => {
    const base = buildInitialEntries(roster, existingMarks);
    if (!draftStorageKey || locked) return base;
    try {
      const cached = localStorage.getItem(draftStorageKey);
      if (cached) return { ...base, ...JSON.parse(cached) };
    } catch {
      // ignore invalid draft cache
    }
    return base;
  });

  const [dirty, setDirty] = useState(false);
  const [mode, setMode] = useState(() =>
    typeof window !== "undefined" && window.innerWidth <= 767
      ? "focused"
      : "table",
  );
  const [q, setQ] = useState("");
  const [filterState, setFilterState] = useState("");
  const [sortBy, setSortBy] = useState("roll");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminReason, setAdminReason] = useState("");
  const [bulkCompId, setBulkCompId] = useState(components?.[0]?.id || "");
  const [bulkValue, setBulkValue] = useState("");
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState([]);
  const [corrStudentId, setCorrStudentId] = useState(roster?.[0]?.id || "");
  const [corrProposed, setCorrProposed] = useState("");
  const [corrReason, setCorrReason] = useState("");

  const inputRefs = useRef(new Map());

  const entries = useMemo(() => {
    if (locked) return buildInitialEntries(roster, existingMarks);
    return localEntries;
  }, [locked, roster, existingMarks, localEntries]);

  // Reset entries if switching responsibility
  useEffect(() => {
    const base = buildInitialEntries(roster, existingMarks);
    if (draftStorageKey && !locked) {
      try {
        const cached = localStorage.getItem(draftStorageKey);
        if (cached) {
          setLocalEntries({ ...base, ...JSON.parse(cached) });
          setDirty(false);
          return;
        }
      } catch {
        // ignore
      }
    }
    setLocalEntries(base);
    setDirty(false);
  }, [responsibility?.id, draftStorageKey, locked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save draft locally while editable
  useEffect(() => {
    if (!draftStorageKey || locked || !dirty) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(localEntries));
      } catch {
        // ignore quota errors
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localEntries, draftStorageKey, locked, dirty]);

  // Unsaved changes browser warning
  useEffect(() => {
    if (!dirty || locked) return;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirty, locked]);

  const flatMarks = useMemo(
    () =>
      (roster || []).map((s) => ({
        examId: exam.id,
        responsibilityId: responsibility?.id,
        studentId: s.id,
        absent: entries[s.id]?.examStatus === "Absent",
        ...(entries[s.id] || {
          examStatus: "Present",
          scores: {},
          remarks: "",
        }),
      })),
    [roster, entries, exam.id, responsibility?.id],
  );

  const summary = useMemo(
    () =>
      computeResponsibilitySummary({
        exam,
        examSubject,
        responsibility,
        components,
        roster,
        studentMarks: flatMarks,
        scheme,
      }),
    [exam, examSubject, responsibility, components, roster, flatMarks, scheme],
  );

  const existingByStu = useMemo(
    () => new Map((existingMarks || []).map((m) => [m.studentId, m])),
    [existingMarks],
  );

  const evaluatedRows = useMemo(() => {
    const rows = (roster || []).map((student) => {
      const entry = entries[student.id] || {
        examStatus: "Present",
        scores: {},
        remarks: "",
      };
      const evalRes = evaluateStudentMark({
        exam,
        examSubject,
        components,
        markRecord: entry,
        scheme,
      });
      return {
        student,
        entry,
        evalRes,
        savedMark: existingByStu.get(student.id) || null,
      };
    });
    if (sortBy === "name") {
      rows.sort((a, b) => a.student.name.localeCompare(b.student.name));
    } else {
      rows.sort(
        (a, b) => (Number(a.student.roll) || 0) - (Number(b.student.roll) || 0),
      );
    }
    return rows;
  }, [roster, entries, exam, examSubject, components, scheme, existingByStu, sortBy]);

  const hasAnyInvalid = evaluatedRows.some((r) => r.evalRes.hasInvalid);

  const filteredRows = evaluatedRows.filter(({ student, evalRes }) => {
    const matchesQ = [student.name, student.roll, student.admission]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
    if (!matchesQ) return false;
    if (filterState === "incomplete") return !evalRes.complete;
    if (filterState === "absent") return evalRes.examStatus === "Absent";
    if (filterState === "invalid") return evalRes.hasInvalid;
    return true;
  });

  function updateEntry(studentId, nextEntry) {
    if (locked) return;
    setDirty(true);
    setLocalEntries((prev) => ({ ...prev, [studentId]: nextEntry }));
  }

  function handleCellKeyDown(e, rowIdx, colIdx) {
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
    e.preventDefault();
    const delta = e.key === "ArrowUp" ? -1 : 1;
    const nextRow = Math.max(
      0,
      Math.min(filteredRows.length - 1, rowIdx + delta),
    );
    inputRefs.current.get(`${nextRow}:${colIdx}`)?.focus();
  }

  const requiresAdminReason =
    isAdmin &&
    ["Submitted", "Approved", "Locked"].includes(responsibility?.status);

  async function handleSaveDraftClick() {
    if (requiresAdminReason && !adminReason.trim()) {
      setDialog("adminReasonSave");
      return;
    }
    setBusy(true);
    try {
      const ok = await onSaveDraft(entries, adminReason.trim());
      if (ok !== false) {
        if (draftStorageKey) localStorage.removeItem(draftStorageKey);
        setDirty(false);
        setAdminReason("");
        setDialog("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSubmit() {
    if (requiresAdminReason && !adminReason.trim()) {
      onNotify?.("Enter a reason for modifying submitted/approved marks.", true);
      return;
    }
    setBusy(true);
    try {
      const ok = await onSubmit(entries, adminReason.trim());
      if (ok !== false) {
        if (draftStorageKey) localStorage.removeItem(draftStorageKey);
        setDirty(false);
        setAdminReason("");
        setDialog("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmAdminApprove() {
    if (!onAdminApprove) return;
    if (requiresAdminReason && !adminReason.trim()) {
      onNotify?.("Enter a reason for modifying submitted/approved marks.", true);
      return;
    }
    setBusy(true);
    try {
      const ok = await onAdminApprove(entries, adminReason.trim());
      if (ok !== false) {
        if (draftStorageKey) localStorage.removeItem(draftStorageKey);
        setDirty(false);
        setAdminReason("");
        setDialog("");
      }
    } finally {
      setBusy(false);
    }
  }

  function buildCsvPreview(rawText) {
    setCsvText(rawText);
    const rows = parseCsvLines(rawText);
    if (!rows.length) {
      setCsvPreview([]);
      return;
    }
    const byRoll = new Map(roster.map((s) => [String(s.roll), s]));
    const byAdm = new Map(
      roster.map((s) => [String(s.admission || "").toLowerCase(), s]),
    );
    const preview = [];
    rows.forEach((cols, idx) => {
      if (idx === 0 && /roll|name|adm/i.test(cols[0])) return; // skip header
      const key = cols[0];
      const stu = byRoll.get(String(Number(key))) || byAdm.get(key.toLowerCase());
      if (!stu) {
        preview.push({
          raw: cols.join(", "),
          student: null,
          error: `No student matching "${key}"`,
        });
        return;
      }
      const val = (cols[1] || "").trim();
      if (/^ab(sent)?$/i.test(val)) {
        preview.push({
          student: stu,
          examStatus: "Absent",
          scores: {},
          remarks: cols[2] || "",
          error: "",
        });
        return;
      }
      const scores = {};
      let err = "";
      if (components.length === 1) {
        const chk = validateComponentScore(val, components[0].maxMarks, {
          allowDecimals: Boolean(exam.allowDecimals),
        });
        if (!chk.valid || chk.missing) {
          err = chk.error || "Missing score";
        } else {
          scores[components[0].id] = String(chk.value);
        }
      } else {
        components.forEach((comp, cIdx) => {
          const cell = cols[1 + cIdx] ?? "";
          const chk = validateComponentScore(cell, comp.maxMarks, {
            allowDecimals: Boolean(exam.allowDecimals),
          });
          if (!chk.valid) err = `${comp.name}: ${chk.error}`;
          else if (!chk.missing) scores[comp.id] = String(chk.value);
        });
      }
      preview.push({
        student: stu,
        examStatus: "Present",
        scores,
        remarks: "",
        error: err,
      });
    });
    setCsvPreview(preview);
  }

  function applyCsvPreview() {
    const validRows = csvPreview.filter((r) => r.student && !r.error);
    if (!validRows.length) return;
    setDirty(true);
    setLocalEntries((prev) => {
      const next = { ...prev };
      validRows.forEach((r) => {
        next[r.student.id] = {
          examStatus: r.examStatus,
          scores: r.scores,
          remarks: r.remarks || prev[r.student.id]?.remarks || "",
        };
      });
      return next;
    });
    onNotify?.(`Imported marks for ${validRows.length} student(s)`);
    setDialog("");
  }

  const statusOptions = exam.allowExempt
    ? ["Present", "Absent", "Exempt"]
    : ["Present", "Absent"];

  const safeMobileIndex = Math.min(
    currentIndex,
    Math.max(0, filteredRows.length - 1),
  );
  const mobileRow = filteredRows[safeMobileIndex];

  return (
    <div className="marks-register-root">
      <div className="count-bar">
        <div>
          <strong>{summary.totalStudents}</strong>
          <span>Students</span>
        </div>
        <div>
          <strong>{summary.enteredCount}</strong>
          <span>Entered</span>
        </div>
        <div>
          <strong>{summary.pendingCount}</strong>
          <span>Pending</span>
        </div>
        <div>
          <strong>{summary.absentCount}</strong>
          <span>Absent</span>
        </div>
        <div>
          <strong>
            {summary.averageMarks != null ? summary.averageMarks : "—"}
          </strong>
          <span>Average</span>
        </div>
        <div>
          <strong>
            {summary.highestMarks != null
              ? `${summary.highestMarks} / ${summary.lowestMarks}`
              : "—"}
          </strong>
          <span>High / Low</span>
        </div>
      </div>

      <div className="filters">
        <SearchBar
          placeholder="Search student name, roll or admission no."
          value={q}
          onChange={(val) => {
            setQ(val);
            setCurrentIndex(0);
          }}
        />
        <FilterDropdown
          label="Filter entries"
          value={filterState}
          onChange={(val) => {
            setFilterState(val);
            setCurrentIndex(0);
          }}
          options={[
            ["", "All students"],
            ["incomplete", "Missing marks"],
            ["absent", "Absent only"],
            ["invalid", "Invalid marks"],
          ]}
        />
        <FilterDropdown
          label="Sort students"
          value={sortBy}
          onChange={setSortBy}
          options={[
            ["roll", "Sort: Roll No."],
            ["name", "Sort: Name (A–Z)"],
          ]}
        />
        <div className="segmented" role="group" aria-label="Marks entry view">
          <button
            type="button"
            aria-pressed={mode === "table"}
            onClick={() => setMode("table")}
          >
            <Table2 size={15} />
            Table
          </button>
          <button
            type="button"
            aria-pressed={mode === "focused"}
            onClick={() => setMode("focused")}
          >
            <Smartphone size={15} />
            Student card
          </button>
        </div>
        {!locked && (
          <>
            <Button icon={CheckCheck} onClick={() => setDialog("bulk")}>
              Bulk fill
            </Button>
            <Button
              icon={Upload}
              onClick={() => {
                setCsvText("");
                setCsvPreview([]);
                setDialog("csv");
              }}
            >
              Import CSV
            </Button>
          </>
        )}
        {locked && onRequestCorrection && (
          <Button icon={AlertTriangle} onClick={() => setDialog("correction")}>
            Request correction
          </Button>
        )}
      </div>

      {mode === "focused" ? (
        <div className="mobile-marks-shell">
          <div className="mobile-marks-progress">
            <div className="actions between">
              <small>
                {filteredRows.length
                  ? `Student ${safeMobileIndex + 1} of ${filteredRows.length} · `
                  : ""}
                {summary.enteredCount}/{summary.totalStudents} entered
              </small>
              <b>{summary.completionPercentage}%</b>
            </div>
            <ProgressBar value={summary.completionPercentage} />
          </div>

          {mobileRow ? (
            <Panel
              title={`${mobileRow.student.name} (Roll ${String(mobileRow.student.roll).padStart(2, "0")})`}
              action={
                <StatusBadge tone={mobileRow.evalRes.hasInvalid ? "red" : "blue"}>
                  {mobileRow.evalRes.hasInvalid
                    ? "Invalid"
                    : mobileRow.evalRes.grade}
                </StatusBadge>
              }
            >
              <div className="padded mobile-marks-card">
                <div className="actions between">
                  <div className="student-name">
                    <StudentAvatar
                      name={mobileRow.student.name}
                      index={mobileRow.student.roll}
                    />
                    <div>
                      <strong>{mobileRow.student.name}</strong>
                      <small>{mobileRow.student.admission}</small>
                    </div>
                  </div>
                  {mobileRow.evalRes.total != null && (
                    <div className="mobile-total-pill">
                      <strong>
                        {mobileRow.evalRes.total} / {mobileRow.evalRes.maxMarks}
                      </strong>
                      <small>{mobileRow.evalRes.percentage}%</small>
                    </div>
                  )}
                </div>

                <Field label="Attendance status">
                  <div className="segmented">
                    {statusOptions.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={locked}
                        aria-pressed={mobileRow.entry.examStatus === st}
                        onClick={() =>
                          updateEntry(mobileRow.student.id, {
                            ...mobileRow.entry,
                            examStatus: st,
                            scores:
                              st === "Present" ? mobileRow.entry.scores : {},
                          })
                        }
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </Field>

                {mobileRow.entry.examStatus === "Present" && (
                  <div className="mobile-components-grid">
                    {components.map((comp) => {
                      const raw = mobileRow.entry.scores?.[comp.id] ?? "";
                      const check = validateComponentScore(raw, comp.maxMarks, {
                        allowDecimals: Boolean(exam.allowDecimals),
                      });
                      return (
                        <Field
                          key={comp.id}
                          label={`${comp.name} (Max ${comp.maxMarks})`}
                        >
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max={comp.maxMarks}
                            step={exam.allowDecimals ? "any" : "1"}
                            disabled={locked}
                            className={
                              "mobile-mark-input " +
                              (!check.valid ? "input-invalid" : "")
                            }
                            value={raw}
                            placeholder="—"
                            onChange={(e) =>
                              updateEntry(mobileRow.student.id, {
                                ...mobileRow.entry,
                                scores: {
                                  ...mobileRow.entry.scores,
                                  [comp.id]: e.target.value,
                                },
                              })
                            }
                          />
                          {!check.valid && (
                            <small className="error">{check.error}</small>
                          )}
                        </Field>
                      );
                    })}
                  </div>
                )}

                <Field label="Remarks (optional)">
                  <input
                    type="text"
                    disabled={locked}
                    value={mobileRow.entry.remarks || ""}
                    placeholder="Optional note on student performance"
                    onChange={(e) =>
                      updateEntry(mobileRow.student.id, {
                        ...mobileRow.entry,
                        remarks: e.target.value,
                      })
                    }
                  />
                </Field>

                <div className="actions between mobile-student-nav">
                  <Button
                    icon={ChevronLeft}
                    disabled={safeMobileIndex === 0}
                    onClick={() =>
                      setCurrentIndex(Math.max(0, safeMobileIndex - 1))
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    disabled={safeMobileIndex >= filteredRows.length - 1}
                    onClick={() =>
                      setCurrentIndex(
                        Math.min(filteredRows.length - 1, safeMobileIndex + 1),
                      )
                    }
                  >
                    Next
                    <ChevronRight size={16} />
                  </Button>
                </div>
              </div>
            </Panel>
          ) : (
            <Panel>
              <EmptyState
                title="No matching students"
                detail="Clear search or filter criteria to enter marks."
              />
            </Panel>
          )}
        </div>
      ) : (
        <Panel
          title="Marks register"
          action={<StatusBadge>{responsibility?.status || "Not Started"}</StatusBadge>}
        >
          {filteredRows.length ? (
            <div className="week-wrap">
              <table className="data-table marks-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Roll</th>
                    <th>Student</th>
                    <th>Status</th>
                    {components.map((comp) => (
                      <th key={comp.id}>
                        {comp.isDefaultTotal
                          ? `Marks (${comp.maxMarks})`
                          : `${comp.name} (${comp.maxMarks})`}
                      </th>
                    ))}
                    <th>Total ({examSubject?.maxMarks ?? exam.maxMarks})</th>
                    <th>Grade</th>
                    <th>Remarks</th>
                    {isAdmin && <th>Updated By</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map(
                    ({ student, entry, evalRes, savedMark }, rowIdx) => (
                      <tr key={student.id}>
                        <td data-label="#">{rowIdx + 1}</td>
                        <td data-label="Roll">
                          {String(student.roll).padStart(2, "0")}
                        </td>
                        <td>
                          <div className="student-name">
                            <StudentAvatar
                              name={student.name}
                              index={student.roll}
                            />
                            <div>
                              <b>{student.name}</b>
                              <small>{student.admission}</small>
                            </div>
                          </div>
                        </td>
                        <td data-label="Status">
                          <SelectInput
                            label={`Status for ${student.name}`}
                            disabled={locked}
                            value={entry.examStatus}
                            onChange={(v) =>
                              updateEntry(student.id, {
                                ...entry,
                                examStatus: v,
                                scores: v === "Present" ? entry.scores : {},
                              })
                            }
                            options={statusOptions}
                          />
                        </td>
                        {components.map((comp, colIdx) => {
                          const raw = entry.scores?.[comp.id] ?? "";
                          const check = validateComponentScore(
                            raw,
                            comp.maxMarks,
                            { allowDecimals: Boolean(exam.allowDecimals) },
                          );
                          return (
                            <td key={comp.id} data-label={comp.name}>
                              {entry.examStatus === "Present" ? (
                                <input
                                  ref={(el) => {
                                    if (el) {
                                      inputRefs.current.set(
                                        `${rowIdx}:${colIdx}`,
                                        el,
                                      );
                                    }
                                  }}
                                  type="number"
                                  inputMode="decimal"
                                  aria-label={`${student.name} ${comp.name}`}
                                  className={
                                    "mark-cell-input " +
                                    (!check.valid ? "input-invalid" : "")
                                  }
                                  min="0"
                                  max={comp.maxMarks}
                                  step={exam.allowDecimals ? "any" : "1"}
                                  disabled={locked}
                                  value={raw}
                                  placeholder="—"
                                  title={check.error || ""}
                                  onKeyDown={(e) =>
                                    handleCellKeyDown(e, rowIdx, colIdx)
                                  }
                                  onChange={(e) =>
                                    updateEntry(student.id, {
                                      ...entry,
                                      scores: {
                                        ...entry.scores,
                                        [comp.id]: e.target.value,
                                      },
                                    })
                                  }
                                />
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td data-label="Total">
                          <strong>
                            {evalRes.total != null ? evalRes.total : "—"}
                          </strong>
                        </td>
                        <td data-label="Grade">
                          <StatusBadge
                            tone={evalRes.hasInvalid ? "red" : "blue"}
                          >
                            {evalRes.hasInvalid ? "Invalid" : evalRes.grade}
                          </StatusBadge>
                        </td>
                        <td data-label="Remarks">
                          <input
                            type="text"
                            aria-label={`Remarks for ${student.name}`}
                            className="remark-cell-input"
                            disabled={locked}
                            value={entry.remarks || ""}
                            placeholder="Optional note"
                            onChange={(e) =>
                              updateEntry(student.id, {
                                ...entry,
                                remarks: e.target.value,
                              })
                            }
                          />
                        </td>
                        {isAdmin && (
                          <td data-label="Updated By">
                            {savedMark ? (
                              <small>
                                {savedMark.lastModifiedByRole === "admin"
                                  ? "Super Admin"
                                  : "Teacher"}
                              </small>
                            ) : (
                              <small className="muted">—</small>
                            )}
                          </td>
                        )}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No matching students"
              detail="Adjust search or entry filter."
            />
          )}
        </Panel>
      )}

      {!locked && (
        <div className="submit-bar">
          <small>
            {hasAnyInvalid
              ? "Fix highlighted invalid marks before submitting"
              : dirty
                ? `Unsaved changes · ${summary.pendingCount} pending`
                : summary.pendingCount > 0
                  ? `${summary.pendingCount} student entries pending`
                  : "All students complete · ready to submit"}
          </small>
          <Button
            icon={Save}
            disabled={busy || hasAnyInvalid}
            onClick={handleSaveDraftClick}
          >
            Save draft
          </Button>
          <Button
            kind={isAdmin ? "" : "primary"}
            icon={Send}
            disabled={busy || hasAnyInvalid || summary.pendingCount > 0}
            onClick={() => setDialog("submit")}
          >
            {isAdmin ? "Save & Submit" : "Submit marks"}
          </Button>
          {isAdmin && onAdminApprove && (
            <Button
              kind="primary"
              icon={ShieldCheck}
              disabled={busy || hasAnyInvalid || summary.pendingCount > 0}
              onClick={() => setDialog("approve")}
            >
              Save & Approve
            </Button>
          )}
        </div>
      )}

      {dialog === "adminReasonSave" && (
        <Modal
          title="Reason for marks modification"
          onClose={() => setDialog("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await handleSaveDraftClick();
            }}
          >
            <Field label="Reason (required for submitted/approved/locked marks)">
              <textarea
                required
                rows="3"
                value={adminReason}
                onChange={(e) => setAdminReason(e.target.value)}
                placeholder="Explain the re-totalling or correction reason."
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setDialog("")}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Confirm save
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {(dialog === "submit" || dialog === "approve") && (
        <ConfirmDialog
          title={
            dialog === "approve"
              ? "Save & approve marks?"
              : "Submit marks for verification?"
          }
          label={dialog === "approve" ? "Confirm & approve" : "Confirm submission"}
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={
            dialog === "approve" ? handleConfirmAdminApprove : handleConfirmSubmit
          }
        >
          <p>
            <strong>{exam.name}</strong> · {summary.enteredCount} of{" "}
            {summary.totalStudents} students entered ({summary.absentCount} absent).
          </p>
          {requiresAdminReason && (
            <Field label="Reason for modification (required)">
              <textarea
                required
                rows="3"
                value={adminReason}
                onChange={(e) => setAdminReason(e.target.value)}
                placeholder="Record reason for editing submitted/approved/locked marks."
              />
            </Field>
          )}
          {!isAdmin && (
            <p className="muted">
              After submission, marks become read-only unless returned for
              correction by the Admin.
            </p>
          )}
        </ConfirmDialog>
      )}

      {dialog === "bulk" && (
        <Modal title="Bulk fill marks" onClose={() => setDialog("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const comp = components.find((c) => c.id === bulkCompId);
              if (!comp) return;
              const check = validateComponentScore(bulkValue, comp.maxMarks, {
                allowDecimals: Boolean(exam.allowDecimals),
              });
              if (!check.valid || check.missing) {
                onNotify?.(
                  check.error ||
                    `Enter a valid score between 0 and ${comp.maxMarks}.`,
                  true,
                );
                return;
              }
              setDirty(true);
              setLocalEntries((prev) => {
                const next = { ...prev };
                filteredRows.forEach(({ student }) => {
                  const cur = next[student.id] || {
                    examStatus: "Present",
                    scores: {},
                    remarks: "",
                  };
                  if (cur.examStatus === "Present") {
                    next[student.id] = {
                      ...cur,
                      scores: { ...cur.scores, [comp.id]: String(check.value) },
                    };
                  }
                });
                return next;
              });
              onNotify?.(
                `Applied ${check.value} to ${comp.name} for present students`,
              );
              setDialog("");
            }}
          >
            {components.length > 1 && (
              <Field label="Assessment component">
                <SelectInput
                  label="Assessment component"
                  value={bulkCompId}
                  onChange={setBulkCompId}
                  options={components.map((c) => [
                    c.id,
                    `${c.name} (Max ${c.maxMarks})`,
                  ])}
                />
              </Field>
            )}
            <Field label="Score to assign to filtered present students">
              <input
                type="number"
                inputMode="decimal"
                step={exam.allowDecimals ? "any" : "1"}
                min="0"
                required
                value={bulkValue}
                onChange={(e) => setBulkValue(e.target.value)}
                placeholder="Enter score"
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setDialog("")}>Cancel</Button>
              <Button type="submit" kind="primary">
                Apply to {filteredRows.length} students
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === "csv" && (
        <Modal
          title="Import marks from CSV"
          onClose={() => setDialog("")}
          variant="admin-form"
        >
          <div className="form-grid">
            <Field wide label="Upload CSV file">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const txt = await f.text();
                  buildCsvPreview(txt);
                }}
              />
            </Field>
            <Field
              wide
              label={`Or paste CSV rows (Roll or Admission No., ${components.map((c) => c.name).join(", ")})`}
            >
              <textarea
                rows="5"
                value={csvText}
                onChange={(e) => buildCsvPreview(e.target.value)}
                placeholder={
                  components.length === 1
                    ? "1, 78\n2, AB\n3, 91"
                    : `1, ${components.map((c) => Math.round(c.maxMarks * 0.8)).join(", ")}`
                }
              />
            </Field>
          </div>
          {csvPreview.length > 0 && (
            <div className="csv-preview-box">
              <strong>
                Preview ({csvPreview.filter((r) => r.student && !r.error).length}{" "}
                valid of {csvPreview.length} rows)
              </strong>
              <div className="week-wrap" style={{ maxHeight: 200 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Status / Marks</th>
                      <th>Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.map((row, idx) => (
                      <tr key={idx}>
                        <td>
                          {row.student
                            ? `Roll ${row.student.roll} · ${row.student.name}`
                            : row.raw}
                        </td>
                        <td>
                          {row.examStatus === "Absent"
                            ? "Absent"
                            : Object.values(row.scores || {}).join(" / ") || "—"}
                        </td>
                        <td>
                          {row.error ? (
                            <span className="error">{row.error}</span>
                          ) : (
                            <StatusBadge tone="green">Ready</StatusBadge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="actions end" style={{ marginTop: 14 }}>
            <Button onClick={() => setDialog("")}>Cancel</Button>
            <Button
              kind="primary"
              disabled={!csvPreview.some((r) => r.student && !r.error)}
              onClick={applyCsvPreview}
            >
              Apply valid rows
            </Button>
          </div>
        </Modal>
      )}

      {dialog === "correction" && onRequestCorrection && (
        <Modal
          title="Request marks correction"
          onClose={() => setDialog("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const ok = await onRequestCorrection({
                  studentId: corrStudentId,
                  proposedCorrection: corrProposed,
                  reason: corrReason,
                });
                if (ok !== false) {
                  setCorrProposed("");
                  setCorrReason("");
                  setDialog("");
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Student">
              <SelectInput
                label="Student"
                value={corrStudentId}
                onChange={setCorrStudentId}
                options={roster.map((s) => [
                  s.id,
                  `Roll ${String(s.roll).padStart(2, "0")} · ${s.name}`,
                ])}
              />
            </Field>
            <Field label="Existing marks snapshot">
              <input
                readOnly
                value={(() => {
                  const rec = entries[corrStudentId];
                  if (!rec || rec.examStatus !== "Present") {
                    return rec?.examStatus || "Not entered";
                  }
                  return components
                    .map(
                      (c) =>
                        `${c.name}: ${rec.scores?.[c.id] ?? "—"} / ${c.maxMarks}`,
                    )
                    .join(" · ");
                })()}
              />
            </Field>
            <Field label="Proposed correction">
              <input
                required
                value={corrProposed}
                onChange={(e) => setCorrProposed(e.target.value)}
                placeholder="e.g. Theory 68, Practical 27"
              />
            </Field>
            <Field label="Reason for correction">
              <textarea
                required
                rows="3"
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Explain re-totalling or register discrepancy."
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setDialog("")}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Send correction request
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
