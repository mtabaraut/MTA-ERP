import { ChevronLeft, ChevronRight, Save, Send } from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Panel,
  ProgressBar,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import {
  evaluateStudentExamMark,
  validateComponentScore,
} from "../../utils/gradingUtils.js";

export function MobileMarksEntry({
  exam,
  components,
  scheme,
  students,
  entries,
  currentIndex,
  onSelectIndex,
  onUpdateEntry,
  locked,
  summary,
  onSaveDraft,
  onRequestSubmit,
  busy,
}) {
  if (!students.length) {
    return (
      <Panel>
        <EmptyState
          title="No matching students"
          detail="Clear search or filter criteria to enter marks."
        />
      </Panel>
    );
  }

  const safeIndex = Math.min(currentIndex, students.length - 1);
  const student = students[safeIndex];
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

  const statusOptions = exam.allowExempt
    ? ["Present", "Absent", "Exempt"]
    : ["Present", "Absent"];

  return (
    <div className="mobile-marks-shell">
      <div className="mobile-marks-progress">
        <div className="actions between">
          <small>
            Student {safeIndex + 1} of {students.length} ·{" "}
            {summary.enteredCount}/{summary.totalStudents} entered
          </small>
          <b>{summary.completionPercentage}%</b>
        </div>
        <ProgressBar value={summary.completionPercentage} />
      </div>

      <Panel
        title={`${student.name} (Roll ${String(student.roll).padStart(2, "0")})`}
        action={<StatusBadge tone="blue">{evalRes.grade}</StatusBadge>}
      >
        <div className="padded mobile-marks-card">
          <div className="actions between">
            <div className="student-name">
              <StudentAvatar name={student.name} index={student.roll} />
              <div>
                <strong>{student.name}</strong>
                <small>{student.admission}</small>
              </div>
            </div>
            {evalRes.total != null && (
              <div className="mobile-total-pill">
                <strong>
                  {evalRes.total} / {evalRes.maxMarks}
                </strong>
                <small>{evalRes.percentage}%</small>
              </div>
            )}
          </div>

          <Field label="Examination status">
            <div className="segmented">
              {statusOptions.map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={locked}
                  aria-pressed={entry.examStatus === st}
                  onClick={() =>
                    onUpdateEntry(student.id, {
                      ...entry,
                      examStatus: st,
                      scores: st === "Present" ? entry.scores : {},
                    })
                  }
                >
                  {st}
                </button>
              ))}
            </div>
          </Field>

          {entry.examStatus === "Present" && (
            <div className="mobile-components-grid">
              {components.map((comp) => {
                const raw = entry.scores?.[comp.id] ?? "";
                const check = validateComponentScore(raw, comp.maxMarks);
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
                      step="any"
                      disabled={locked}
                      className={
                        "mobile-mark-input " + (!check.valid ? "input-invalid" : "")
                      }
                      value={raw}
                      placeholder="—"
                      onChange={(e) =>
                        onUpdateEntry(student.id, {
                          ...entry,
                          scores: {
                            ...entry.scores,
                            [comp.id]: e.target.value,
                          },
                        })
                      }
                    />
                    {!check.valid && (
                      <small className="error">
                        Enter a mark between 0 and {comp.maxMarks}.
                      </small>
                    )}
                  </Field>
                );
              })}
            </div>
          )}

          <Field label="Teacher remarks (optional)">
            <input
              type="text"
              disabled={locked}
              value={entry.remarks || ""}
              placeholder="Optional note on student performance"
              onChange={(e) =>
                onUpdateEntry(student.id, {
                  ...entry,
                  remarks: e.target.value,
                })
              }
            />
          </Field>

          <div className="actions between mobile-student-nav">
            <Button
              icon={ChevronLeft}
              disabled={safeIndex === 0}
              onClick={() => onSelectIndex(Math.max(0, safeIndex - 1))}
            >
              Previous
            </Button>
            <Button
              disabled={safeIndex >= students.length - 1}
              onClick={() =>
                onSelectIndex(Math.min(students.length - 1, safeIndex + 1))
              }
            >
              Next
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </Panel>

      {!locked && (
        <div className="submit-bar">
          <small>{summary.pendingCount} pending</small>
          <Button icon={Save} disabled={busy} onClick={onSaveDraft}>
            Save draft
          </Button>
          <Button
            kind="primary"
            icon={Send}
            disabled={busy || summary.pendingCount > 0}
            onClick={onRequestSubmit}
          >
            Submit marks
          </Button>
        </div>
      )}
    </div>
  );
}
