import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Globe,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  Panel,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import {
  computeClassResults,
  validateExamFinalisation,
} from "../../../shared/utils/examinationUtils.js";
import {
  finaliseExamination,
  publishExaminationResults,
} from "../../../shared/services/examinationService.js";
import {
  downloadBulkReportCardsPdf,
  downloadClassResultSheetPdf,
  downloadStudentReportCardPdf,
} from "../../../shared/utils/examPdfExport.js";
import { recordExport } from "../../../shared/services/adminService.js";
import { useToast } from "../../../shared/context/ToastContext.jsx";

function classLabelFor(db, classId) {
  const c = (db.classes || []).find((x) => x.id === classId);
  if (!c) return classId;
  const sec = (db.sections || []).find((s) => s.id === c.sectionId)?.name;
  return sec ? `${c.name} · ${sec}` : c.name;
}

export function ExamResultsView({ db, sessionId, fixedExamId = "" }) {
  const { notify } = useToast();
  const exams = useMemo(
    () =>
      (db.examinations || []).filter(
        (e) =>
          e.status !== "Archived" &&
          e.status !== "Draft" &&
          (!sessionId || (e.academicSessionId || e.sessionId) === sessionId),
      ),
    [db.examinations, sessionId],
  );

  const [selectedExamId, setSelectedExamId] = useState(
    () => fixedExamId || exams[0]?.id || "",
  );
  const examId = fixedExamId || selectedExamId || exams[0]?.id || "";
  const exam = (db.examinations || []).find((e) => e.id === examId) || null;

  const examClasses = useMemo(
    () =>
      (db.examinationClasses || []).filter((ec) => ec.examId === examId),
    [db.examinationClasses, examId],
  );
  const [selectedClassId, setSelectedClassId] = useState("");
  const classId =
    examClasses.some((ec) => ec.classId === selectedClassId)
      ? selectedClassId
      : examClasses[0]?.classId || "";

  const [studentFilter, setStudentFilter] = useState("");
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [actionModal, setActionModal] = useState(""); // "finalise" | "publish" | ""
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const classResults = useMemo(() => {
    if (!examId || !classId) return null;
    return computeClassResults({ db, examId, classId });
  }, [db, examId, classId]);

  const validation = useMemo(() => {
    if (!examId) return { ready: false, issues: [] };
    return validateExamFinalisation(db, examId);
  }, [db, examId]);

  const sessionName =
    (db.academicSessions || []).find(
      (s) => s.id === (exam?.academicSessionId || exam?.sessionId || sessionId),
    )?.name || "";

  const visibleRows = useMemo(() => {
    if (!classResults) return [];
    if (!studentFilter) return classResults.rows;
    return classResults.rows.filter((r) => r.student.id === studentFilter);
  }, [classResults, studentFilter]);

  async function handleFinalise(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await finaliseExamination(
        examId,
        reason.trim() || "Verified and finalised examination results",
      );
      notify("Examination results finalised and marks locked");
      setActionModal("");
      setReason("");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await publishExaminationResults(
        examId,
        reason.trim() || "Published examination results",
      );
      notify("Results published for Student Portal integration");
      setActionModal("");
      setReason("");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function exportClassPdf() {
    if (!exam || !classResults) return;
    try {
      await recordExport("examinationResults", classResults.rows.length, "Class Result PDF");
      await downloadClassResultSheetPdf({
        db,
        exam,
        sessionName,
        classLabel: classLabelFor(db, classId),
        classResults,
      });
      notify("Class-wise consolidated result PDF downloaded");
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function exportSingleReportCard(row) {
    if (!exam) return;
    try {
      await recordExport("examinationResults", 1, "Report Card PDF");
      await downloadStudentReportCardPdf({
        db,
        exam,
        sessionName,
        classLabel: classLabelFor(db, classId),
        studentRow: row,
      });
      notify(`Report card downloaded for ${row.studentName}`);
    } catch (err) {
      notify(err.message, true);
    }
  }

  async function exportBulkPdf(scope) {
    if (!exam || !classResults) return;
    try {
      let items = [];
      if (scope === "selected") {
        const set = new Set(selectedStudents);
        items = classResults.rows
          .filter((r) => set.has(r.student.id))
          .map((studentRow) => ({
            classLabel: classLabelFor(db, classId),
            studentRow,
          }));
      } else if (scope === "section") {
        items = classResults.rows.map((studentRow) => ({
          classLabel: classLabelFor(db, classId),
          studentRow,
        }));
      } else if (scope === "all-classes") {
        const targetGrade = (db.classes || []).find(
          (c) => c.id === classId,
        )?.grade;
        const matchingClasses = examClasses.filter((ec) => {
          const c = (db.classes || []).find((x) => x.id === ec.classId);
          return !targetGrade || c?.grade === targetGrade;
        });
        matchingClasses.forEach((ec) => {
          const cr = computeClassResults({ db, examId, classId: ec.classId });
          (cr?.rows || []).forEach((studentRow) => {
            items.push({
              classLabel: classLabelFor(db, ec.classId),
              studentRow,
            });
          });
        });
      }
      if (!items.length) {
        notify("Select at least one student to export report cards.", true);
        return;
      }
      await recordExport("examinationResults", items.length, "Bulk Report Cards PDF");
      await downloadBulkReportCardsPdf({
        db,
        exam,
        sessionName,
        items,
      });
      notify(`Downloaded ${items.length} report card(s) as combined PDF`);
    } catch (err) {
      notify(err.message, true);
    }
  }

  if (!exams.length) {
    return (
      <Panel title="Examination results">
        <EmptyState
          title="No published examinations yet"
          detail="Create and publish an examination to calculate results and generate report cards."
        />
      </Panel>
    );
  }

  const isProvisional =
    !exam || !["Finalised", "Published"].includes(exam.resultStatus);

  return (
    <div className="exam-results-wrap">
      <Panel
        title="Result management & publication"
        action={
          exam && (
            <div className="actions">
              <StatusBadge>{exam.resultStatus || "Not Generated"}</StatusBadge>
              {exam.resultStatus !== "Finalised" &&
                exam.resultStatus !== "Published" && (
                  <Button
                    kind="primary"
                    icon={LockKeyhole}
                    disabled={!validation.ready}
                    onClick={() => {
                      setReason("");
                      setActionModal("finalise");
                    }}
                  >
                    Finalise results
                  </Button>
                )}
              {exam.resultStatus === "Finalised" && (
                <Button
                  kind="primary"
                  icon={Globe}
                  onClick={() => {
                    setReason("");
                    setActionModal("publish");
                  }}
                >
                  Publish results
                </Button>
              )}
              {exam.resultStatus === "Published" && (
                <Button
                  icon={RefreshCw}
                  onClick={() => {
                    setReason("Regenerated verified results");
                    setActionModal("finalise");
                  }}
                >
                  Regenerate version
                </Button>
              )}
            </div>
          )
        }
      >
        <div className="padded exam-filter-grid">
          {!fixedExamId && (
            <Field label="Examination">
              <select
                value={examId}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                  setSelectedStudents([]);
                  setStudentFilter("");
                }}
              >
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Class & Section">
            <select
              value={classId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedStudents([]);
                setStudentFilter("");
              }}
            >
              {examClasses.map((ec) => (
                <option key={ec.classId} value={ec.classId}>
                  {classLabelFor(db, ec.classId)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Individual student">
            <select
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
            >
              <option value="">All students</option>
              {(classResults?.rows || []).map((r) => (
                <option key={r.student.id} value={r.student.id}>
                  Roll {String(r.roll).padStart(2, "0")} · {r.studentName}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {exam && !validation.ready && (
          <div className="padded" style={{ borderTop: "1px solid var(--border)" }}>
            <div className="callout">
              <strong>
                <AlertCircle size={15} /> Finalisation checklist —{" "}
                {validation.issues.length} item(s) pending before finalisation
                (PDF exports below are marked Provisional):
              </strong>
              <ul className="issue-list">
                {validation.issues.slice(0, 8).map((iss, idx) => (
                  <li key={idx}>{iss.message}</li>
                ))}
                {validation.issues.length > 8 && (
                  <li>
                    + {validation.issues.length - 8} more pending subject
                    responsibilities
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}

        {exam && validation.ready && (
          <div className="padded" style={{ borderTop: "1px solid var(--border)" }}>
            <div className="callout">
              <CheckCircle2 size={15} />{" "}
              <strong>Ready for finalisation:</strong> All required subjects,
              eligible student marks, and approvals are complete.
            </div>
          </div>
        )}

        {classResults && (
          <>
            <div className="padded actions between" style={{ borderTop: "1px solid var(--border)" }}>
              <div className="actions">
                <StatusBadge tone="neutral">
                  Students: {classResults.summary.totalStudents}
                </StatusBadge>
                <StatusBadge tone="green">
                  Pass: {classResults.summary.passedCount}
                </StatusBadge>
                <StatusBadge tone="red">
                  Fail: {classResults.summary.failedCount}
                </StatusBadge>
                {classResults.summary.incompleteCount > 0 && (
                  <StatusBadge tone="amber">
                    Incomplete: {classResults.summary.incompleteCount}
                  </StatusBadge>
                )}
                {classResults.summary.averagePercentage != null && (
                  <StatusBadge tone="blue">
                    Avg: {classResults.summary.averagePercentage}%
                  </StatusBadge>
                )}
              </div>
              <div className="actions">
                <Button icon={Download} onClick={exportClassPdf}>
                  {isProvisional
                    ? "Class result PDF (Draft)"
                    : "Class result PDF"}
                </Button>
                <Button
                  icon={FileText}
                  onClick={() => exportBulkPdf("section")}
                >
                  Section report cards PDF
                </Button>
                <Button
                  icon={FileCheck2}
                  onClick={() => exportBulkPdf("all-classes")}
                >
                  All class sections PDF
                </Button>
                {selectedStudents.length > 0 && (
                  <Button
                    kind="primary"
                    icon={Download}
                    onClick={() => exportBulkPdf("selected")}
                  >
                    Selected ({selectedStudents.length}) PDF
                  </Button>
                )}
              </div>
            </div>

            <div className="admin-records">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all students"
                        checked={
                          visibleRows.length > 0 &&
                          visibleRows.every((r) =>
                            selectedStudents.includes(r.student.id),
                          )
                        }
                        onChange={(e) =>
                          setSelectedStudents(
                            e.target.checked
                              ? visibleRows.map((r) => r.student.id)
                              : [],
                          )
                        }
                      />
                    </th>
                    <th>Roll</th>
                    <th>Student</th>
                    {classResults.examSubjects.map((es) => {
                      const subj = (db.subjects || []).find(
                        (s) => s.id === es.subjectId,
                      );
                      return (
                        <th key={es.id}>
                          {subj?.name || es.subjectId} ({es.maxMarks})
                        </th>
                      );
                    })}
                    <th>Total</th>
                    <th>%</th>
                    <th>Grade</th>
                    {exam.rankingEnabled && <th>Rank</th>}
                    <th>Result</th>
                    <th>Report card</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => (
                    <tr key={row.student.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.studentName}`}
                          checked={selectedStudents.includes(row.student.id)}
                          onChange={(e) =>
                            setSelectedStudents((prev) =>
                              e.target.checked
                                ? [...prev, row.student.id]
                                : prev.filter((id) => id !== row.student.id),
                            )
                          }
                        />
                      </td>
                      <td data-label="Roll">
                        {String(row.roll).padStart(2, "0")}
                      </td>
                      <td>
                        <strong>{row.studentName}</strong>
                        <small className="muted">{row.admission}</small>
                      </td>
                      {row.subjectEntries.map((se) => (
                        <td
                          key={se.examSubject.id}
                          data-label={se.subject?.name || se.examSubject.subjectId}
                        >
                          {!se.applicable ? (
                            <span className="muted">N/A</span>
                          ) : se.evalRes.examStatus === "Absent" ? (
                            <StatusBadge tone="red">AB</StatusBadge>
                          ) : se.evalRes.examStatus === "Exempt" ? (
                            <StatusBadge tone="neutral">EX</StatusBadge>
                          ) : se.evalRes.complete ? (
                            <span>
                              {se.evalRes.total}
                              {!se.evalRes.passed && (
                                <small className="error"> (F)</small>
                              )}
                            </span>
                          ) : (
                            <StatusBadge tone="amber">Pending</StatusBadge>
                          )}
                        </td>
                      ))}
                      <td data-label="Total">
                        <strong>
                          {row.totalObtained != null
                            ? `${row.totalObtained} / ${row.totalMaxMarks}`
                            : `Incomplete / ${row.totalMaxMarks}`}
                        </strong>
                      </td>
                      <td data-label="%">
                        {row.percentage != null ? `${row.percentage}%` : "—"}
                      </td>
                      <td data-label="Grade">
                        <StatusBadge tone="blue">{row.grade}</StatusBadge>
                      </td>
                      {exam.rankingEnabled && (
                        <td data-label="Rank">
                          {row.rank != null ? `#${row.rank}` : "—"}
                        </td>
                      )}
                      <td data-label="Result">
                        <StatusBadge
                          tone={
                            row.resultStatus === "Pass"
                              ? "green"
                              : row.resultStatus === "Incomplete"
                                ? "amber"
                                : "red"
                          }
                        >
                          {row.resultStatus}
                        </StatusBadge>
                      </td>
                      <td>
                        <Button
                          icon={Download}
                          onClick={() => exportSingleReportCard(row)}
                        >
                          PDF
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {actionModal && (
        <Modal
          title={
            actionModal === "finalise"
              ? "Finalise examination results"
              : "Publish examination results"
          }
          onClose={() => setActionModal("")}
        >
          <form
            onSubmit={
              actionModal === "finalise" ? handleFinalise : handlePublish
            }
          >
            <p className="muted" style={{ marginBottom: 12 }}>
              {actionModal === "finalise"
                ? "Finalising creates a versioned result snapshot and locks marks from ordinary teacher editing."
                : "Publishing marks this version as Official and prepares it for Student Portal viewing."}
            </p>
            <Field label="Audit note / reason">
              <textarea
                required
                rows="3"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  actionModal === "finalise"
                    ? "e.g. All subject marks verified by examination committee"
                    : "e.g. Term results approved for publication"
                }
              />
            </Field>
            <div className="actions end" style={{ marginTop: 14 }}>
              <Button onClick={() => setActionModal("")}>Cancel</Button>
              <Button kind="primary" type="submit" disabled={busy}>
                {busy
                  ? "Processing…"
                  : actionModal === "finalise"
                    ? "Confirm finalisation"
                    : "Confirm publication"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
