import {useAuth} from "../../../shared/context/AuthContext.jsx";
import {getStorageItem,setStorageItem,removeStorageItem} from "../../../shared/utils/storage.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCheck,
  FileSpreadsheet,
  LockKeyhole,
  Save,
  Send,
  Smartphone,
  Table2,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FilterDropdown,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  SelectInput,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { examinationService } from "../../services/examinationService.js";
import { marksService } from "../../services/marksService.js";
import {
  computeExamSummary,
  evaluateStudentExamMark,
  validateComponentScore,
} from "../../utils/gradingUtils.js";
import { MobileMarksEntry } from "../../components/examinations/MobileMarksEntry.jsx";

function buildInitialEntries(students, existingMarks) {
  const byStu = new Map(existingMarks.map((m) => [m.studentId, m]));
  return Object.fromEntries(
    students.map((s) => {
      const m = byStu.get(s.id);
      return [
        s.id,
        {
          examStatus: m?.examStatus || "Present",
          scores: m?.scores ? { ...m.scores } : {},
          remarks: m?.remarks || "",
        },
      ];
    }),
  );
}

export default function MarksEntry() {
  const { db, run, notify } = useTeacherPortal();
  const {session}=useAuth();
  const preview=session.mode==="Preview";
  const { examId } = useParams();
  const bundle = examinationService.getById(db, examId);

  const draftStorageKey = db.teacherId==="teacher-meera" ? `mta.marks.draft.${examId}` : `mta.marks.draft.${db.teacherId}.${examId}`;
  const [localEntries, setEntries] = useState(() => {
    if (!bundle) return {};
    const existing = (db.studentMarks || []).filter((m) => m.examId === examId);
    const base = buildInitialEntries(bundle.roster, existing);
    const subStatus = bundle.submission?.status || "Draft";
    if (preview || !["Draft", "Correction Requested"].includes(subStatus)) return base;
    try {
      const cached = getStorageItem(draftStorageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        return { ...base, ...parsed };
      }
    } catch {
      // ignore invalid local cache
    }
    return base;
  });

  const [mode, setMode] = useState(() =>
    window.innerWidth <= 767 ? "focused" : "table",
  );
  const [q, setQ] = useState("");
  const [filterState, setFilterState] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dialog, setDialog] = useState("");
  const [bulkCompId, setBulkCompId] = useState(
    bundle?.components?.[0]?.id || "",
  );
  const [bulkValue, setBulkValue] = useState("");
  const [corrStudentId, setCorrStudentId] = useState(
    bundle?.roster?.[0]?.id || "",
  );
  const [corrProposed, setCorrProposed] = useState("");
  const [corrReason, setCorrReason] = useState("");
  const [busy, setBusy] = useState(false);

  const inputRefs = useRef(new Map());

  const subStatus = bundle?.submission?.status || "Draft";
  const locked = preview || !["Draft", "Correction Requested"].includes(subStatus);

  const entries=useMemo(()=>locked && bundle ? buildInitialEntries(bundle.roster,db.studentMarks.filter(m=>m.examId===examId)) : localEntries,[locked,bundle,db.studentMarks,examId,localEntries]);

  // Auto-save local draft while editable
  useEffect(() => {
    if (!bundle || locked) return;
    const id = setTimeout(() => {
      try {
        setStorageItem(draftStorageKey, JSON.stringify(entries));
      } catch {
        // ignore storage quota errors
      }
    }, 300);
    return () => clearTimeout(id);
  }, [entries, bundle, locked, draftStorageKey]);

  const flatMarks = useMemo(() => {
    if (!bundle) return [];
    return bundle.roster.map((s) => ({
      examId,
      studentId: s.id,
      ...(entries[s.id] || { examStatus: "Present", scores: {}, remarks: "" }),
    }));
  }, [bundle, entries, examId]);

  const summary = useMemo(() => {
    if (!bundle) return null;
    return computeExamSummary({
      exam: bundle.exam,
      components: bundle.components,
      roster: bundle.roster,
      studentMarks: flatMarks,
      scheme: bundle.scheme,
    });
  }, [bundle, flatMarks]);

  if (!bundle) {
    return (
      <>
        <Link className="text-btn" to="/teacher/examinations">
          All examinations
        </Link>
        <EmptyState
          title="Examination unavailable"
          detail="Choose an examination from Examinations & marks."
        />
      </>
    );
  }

  const { exam, classInfo: cls, components, scheme, roster, submission } =
    bundle;

  const evaluatedRows = roster.map((student) => {
    const entry = entries[student.id] || {
      examStatus: "Present",
      scores: {},
      remarks: "",
    };
    const evalRes = evaluateStudentExamMark({
      exam,
      components,
      markRecord: entry,
      scheme,
    });
    return { student, entry, evalRes };
  });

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
    setEntries((prev) => ({ ...prev, [studentId]: nextEntry }));
  }

  async function saveDraft() {
    setBusy(true);
    const ok = await run(
      marksService.saveDraft(exam.id, entries),
      "Marks draft saved",
    );
    if (ok) removeStorageItem(draftStorageKey);
    setBusy(false);
  }

  async function confirmSubmit() {
    setBusy(true);
    const ok = await run(
      marksService.submit(exam.id, entries),
      "Marks submitted for verification",
    );
    if (ok) {
      removeStorageItem(draftStorageKey);
      setDialog("");
    }
    setBusy(false);
  }

  function handleCellKeyDown(e, rowIdx, colIdx) {
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(e.key)) return;
    e.preventDefault();
    const delta = e.key === "ArrowUp" ? -1 : 1;
    const nextRow = Math.max(
      0,
      Math.min(filteredRows.length - 1, rowIdx + delta),
    );
    const key = `${nextRow}:${colIdx}`;
    inputRefs.current.get(key)?.focus();
  }

  const statusOptions = exam.allowExempt
    ? ["Present", "Absent", "Exempt"]
    : ["Present", "Absent"];

  return (
    <>
      <Link className="text-btn" to={`/teacher/examinations/${exam.id}`}>
        Back to examination
      </Link>

      <PageHeader
        title={`Marks entry · ${exam.name}`}
        subtitle={`${cls?.label} · Max marks ${exam.maxMarks} · Due ${displayDate(exam.marksEntryDeadline)}`}
      >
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
        {locked && (
          <Button icon={AlertTriangle} onClick={() => setDialog("correction")}>
            Request correction
          </Button>
        )}
      </PageHeader>

      {locked && (
        <div className="callout actions between">
          <span>
            <LockKeyhole size={16} /> Marks register is {subStatus} · read-only.
            Teachers cannot self-approve marks.
          </span>
          <StatusBadge>{subStatus}</StatusBadge>
        </div>
      )}

      {subStatus === "Correction Requested" && submission?.feedback && (
        <div className="callout">
          <strong>Coordinator requested correction:</strong>{" "}
          {submission.feedback}
        </div>
      )}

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
          placeholder="Search student, roll or admission no."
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
            ["incomplete", "Incomplete entries"],
            ["absent", "Absent only"],
            ["invalid", "Invalid marks"],
          ]}
        />
        {!locked && (
          <Button icon={CheckCheck} onClick={() => setDialog("bulk")}>
            Bulk entry
          </Button>
        )}
      </div>

      {mode === "focused" ? (
        <MobileMarksEntry
          exam={exam}
          components={components}
          scheme={scheme}
          students={filteredRows.map((r) => r.student)}
          entries={entries}
          currentIndex={currentIndex}
          onSelectIndex={setCurrentIndex}
          onUpdateEntry={updateEntry}
          locked={locked}
          summary={summary}
          onSaveDraft={saveDraft}
          onRequestSubmit={() => setDialog("submit")}
          busy={busy}
        />
      ) : (
        <>
          <Panel
            title="Marks register"
            icon={FileSpreadsheet}
            action={<StatusBadge>{subStatus}</StatusBadge>}
          >
            {filteredRows.length ? (
              <div className="week-wrap">
                <table className="data-table marks-table">
                  <thead>
                    <tr>
                      <th>Roll</th>
                      <th>Student</th>
                      <th>Status</th>
                      {components.map((comp) => (
                        <th key={comp.id}>
                          {comp.name} ({comp.maxMarks})
                        </th>
                      ))}
                      <th>Total ({exam.maxMarks})</th>
                      <th>Grade</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map(({ student, entry, evalRes }, rowIdx) => (
                      <tr key={student.id}>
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
                                  step="any"
                                  disabled={locked}
                                  value={raw}
                                  placeholder="—"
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
                      </tr>
                    ))}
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

          {!locked && (
            <div className="submit-bar">
              <small>
                {hasAnyInvalid
                  ? "Fix highlighted invalid marks before submitting"
                  : summary.pendingCount > 0
                    ? `${summary.pendingCount} student entries pending (draft auto-saves locally)`
                    : "All students complete · ready to submit"}
              </small>
              <Button icon={Save} disabled={busy || hasAnyInvalid} onClick={saveDraft}>
                Save draft
              </Button>
              <Button
                kind="primary"
                icon={Send}
                disabled={busy || hasAnyInvalid || summary.pendingCount > 0}
                onClick={() => setDialog("submit")}
              >
                Submit marks
              </Button>
            </div>
          )}
        </>
      )}

      {dialog === "submit" && (
        <ConfirmDialog
          title="Submit marks for verification?"
          label="Confirm submission"
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={confirmSubmit}
        >
          <p>
            <strong>{exam.name}</strong> ({cls?.label})
          </p>
          <p>
            {summary.enteredCount} of {summary.totalStudents} students entered ·{" "}
            {summary.absentCount} absent · Average{" "}
            {summary.averageMarks != null ? summary.averageMarks : "—"} /{" "}
            {exam.maxMarks}.
          </p>
          <p>
            After submission, marks become read-only until reviewed by an
            academic coordinator.
          </p>
        </ConfirmDialog>
      )}

      {dialog === "bulk" && (
        <Modal title="Bulk marks entry" onClose={() => setDialog("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const comp = components.find((c) => c.id === bulkCompId);
              if (!comp) return;
              const check = validateComponentScore(bulkValue, comp.maxMarks);
              if (!check.valid || check.missing) {
                notify(
                  `Enter a valid score between 0 and ${comp.maxMarks}.`,
                  true,
                );
                return;
              }
              setEntries((prev) => {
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
              notify(`Applied ${check.value} to ${comp.name} for present students`);
              setDialog("");
            }}
          >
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
            <Field label="Score to assign to filtered present students">
              <input
                type="number"
                inputMode="decimal"
                step="any"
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

      {dialog === "correction" && (
        <Modal
          title="Request marks correction"
          onClose={() => setDialog("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  marksService.requestCorrection(exam.id, {
                    studentId: corrStudentId,
                    proposedCorrection: corrProposed,
                    reason: corrReason,
                  }),
                  "Correction request submitted",
                )
              ) {
                setCorrProposed("");
                setCorrReason("");
                setDialog("");
              }
              setBusy(false);
            }}
          >
            <Field label="Examination">
              <input readOnly value={`${exam.name} (${cls?.subject?.name})`} />
            </Field>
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
    </>
  );
}
