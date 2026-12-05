import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Send,
  Save,
  Trash2,
} from "lucide-react";
import {
  Button,
  Field,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
  StepIndicator,
} from "../../../shared/components/ui/index.jsx";
import { dayOffset, today } from "../../../shared/utils/dates.js";
import { resolveExaminationSettings } from "../../../shared/utils/examinationUtils.js";
import {
  getAdminExaminationDetail,
  resolveEligibleTeachersForSubject,
  saveExaminationWizard,
} from "../../../shared/services/examinationService.js";
import { useToast } from "../../../shared/context/ToastContext.jsx";

const STEP_LABELS = [
  "Exam info",
  "Classes & sections",
  "Subjects & marks",
  "Teacher allocation",
  "Review & publish",
];

function classLabelFor(db, classId) {
  const c = (db.classes || []).find((x) => x.id === classId);
  if (!c) return classId;
  const sec = (db.sections || []).find((s) => s.id === c.sectionId)?.name;
  return sec ? `${c.name} · ${sec}` : c.name;
}

export default function ExamWizard({ db, sessionId, basePath = "/admin/examinations" }) {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const examSettings = resolveExaminationSettings(db);
  const existing = useMemo(
    () => (examId ? getAdminExaminationDetail(db, examId) : null),
    [db, examId],
  );
  const isEditing = Boolean(existing);

  const [step, setStep] = useState(0);
  const [classSearch, setClassSearch] = useState("");
  const [subjectClassFilter, setSubjectClassFilter] = useState("");
  const [batchMax, setBatchMax] = useState(String(examSettings.defaultMaxMarks));
  const [batchPass, setBatchPass] = useState(
    String(
      Math.round(
        (examSettings.defaultMaxMarks * examSettings.defaultPassingPercentage) /
          100,
      ),
    ),
  );
  const [reason, setReason] = useState("");
  const [confirmStructural, setConfirmStructural] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [info, setInfo] = useState(() => {
    if (existing) {
      const e = existing.exam;
      return {
        name: e.name,
        sessionId: e.academicSessionId || e.sessionId || sessionId,
        examType: e.examType || examSettings.examTypes[0],
        description: e.description || "",
        startDate: e.startDate || e.examDate || today(),
        endDate: e.endDate || e.examDate || today(),
        marksEntryOpenDate: e.marksEntryOpenDate || e.startDate || today(),
        marksEntryDeadline:
          e.marksEntryDeadline || dayOffset(7, e.endDate || today()),
        gradingSchemeId:
          e.gradingSchemeId || examSettings.defaultGradingSchemeId,
        allowDecimals: Boolean(e.allowDecimals),
        allowExempt: Boolean(e.allowExempt),
        rankingEnabled: Boolean(e.rankingEnabled),
        tieHandling: e.tieHandling || examSettings.defaultTieHandling,
        passingCriteria:
          e.passingCriteria || examSettings.defaultPassingCriteria,
      };
    }
    const start = today();
    return {
      name: "",
      sessionId,
      examType: examSettings.examTypes[0] || "Unit Test",
      description: "",
      startDate: start,
      endDate: dayOffset(4, start),
      marksEntryOpenDate: start,
      marksEntryDeadline: dayOffset(10, start),
      gradingSchemeId:
        examSettings.defaultGradingSchemeId ||
        db.gradingSchemes?.[0]?.id ||
        "",
      allowDecimals: Boolean(examSettings.allowDecimalsByDefault),
      allowExempt: false,
      rankingEnabled: Boolean(examSettings.rankingEnabledByDefault),
      tieHandling: examSettings.defaultTieHandling || "competition",
      passingCriteria:
        examSettings.defaultPassingCriteria || "subject-and-overall",
    };
  });

  const [selectedClassIds, setSelectedClassIds] = useState(() =>
    existing ? existing.examClasses.map((ec) => ec.classId) : [],
  );

  const [subjectConfigs, setSubjectConfigs] = useState(() => {
    if (!existing) return [];
    return existing.examSubjects.map((es) => {
      const resp = existing.responsibilities.find(
        (r) => r.responsibility.examSubjectId === es.id,
      )?.responsibility;
      const customComps = (es.components || []).filter(
        (c) => !c.isDefaultTotal,
      );
      return {
        key: `${es.classId}__${es.subjectId}`,
        classId: es.classId,
        subjectId: es.subjectId,
        maxMarks: es.maxMarks,
        passingMarks: es.passingMarks,
        examDate: es.examDate || "",
        marksEntryDeadline: es.marksEntryDeadline || "",
        useComponents: customComps.length > 0,
        components: customComps.map((c) => ({
          id: c.id,
          name: c.name,
          maxMarks: c.maxMarks,
          passingMarks: c.passingMarks ?? "",
        })),
        responsibleTeacherId: resp?.responsibleTeacherId || "",
      };
    });
  });

  const sessionClasses = useMemo(
    () =>
      (db.classes || [])
        .filter(
          (c) =>
            c.status !== "Archived" &&
            (!info.sessionId || c.sessionId === info.sessionId),
        )
        .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name)),
    [db.classes, info.sessionId],
  );

  const groupedClasses = useMemo(() => {
    const groups = new Map();
    sessionClasses.forEach((c) => {
      const sec = (db.sections || []).find((s) => s.id === c.sectionId);
      const label = `${c.name}${sec ? " · " + sec.name : ""}`;
      if (
        classSearch &&
        !label.toLowerCase().includes(classSearch.toLowerCase())
      ) {
        return;
      }
      const list = groups.get(c.name) || [];
      list.push({ ...c, sectionName: sec?.name || "", label });
      groups.set(c.name, list);
    });
    return [...groups.entries()];
  }, [sessionClasses, db.sections, classSearch]);

  const applicableSubjects = useMemo(
    () =>
      (db.subjects || []).filter((s) => {
        if (s.status === "Archived") return false;
        if (!s.classIds?.length) return true;
        return selectedClassIds.some((cid) => s.classIds.includes(cid));
      }),
    [db.subjects, selectedClassIds],
  );

  const existingMarksCount = useMemo(
    () =>
      examId
        ? (db.studentMarks || []).filter((m) => m.examId === examId).length
        : 0,
    [db.studentMarks, examId],
  );

  function toggleClass(cid) {
    setSelectedClassIds((prev) => {
      const exists = prev.includes(cid);
      const next = exists ? prev.filter((x) => x !== cid) : [...prev, cid];
      if (exists) {
        setSubjectConfigs((sc) => sc.filter((item) => item.classId !== cid));
      }
      return next;
    });
  }

  function toggleClassGroup(groupClasses) {
    const ids = groupClasses.map((c) => c.id);
    const allSelected = ids.every((id) => selectedClassIds.includes(id));
    if (allSelected) {
      setSelectedClassIds((prev) => prev.filter((id) => !ids.includes(id)));
      setSubjectConfigs((sc) => sc.filter((item) => !ids.includes(item.classId)));
    } else {
      setSelectedClassIds((prev) => [...new Set([...prev, ...ids])]);
    }
  }

  function makeSubjectConfig(classId, subjectId) {
    const auto = resolveEligibleTeachersForSubject(
      db,
      classId,
      subjectId,
      info.startDate,
    );
    const maxMarks = Number(batchMax) || examSettings.defaultMaxMarks || 100;
    const passingMarks =
      Number(batchPass) ||
      Math.round((maxMarks * examSettings.defaultPassingPercentage) / 100);
    return {
      key: `${classId}__${subjectId}`,
      classId,
      subjectId,
      maxMarks,
      passingMarks,
      examDate: "",
      marksEntryDeadline: "",
      useComponents: false,
      components: [
        { name: "Theory", maxMarks: Math.round(maxMarks * 0.7), passingMarks: "" },
        { name: "Practical", maxMarks: Math.round(maxMarks * 0.2), passingMarks: "" },
        { name: "Internal", maxMarks: maxMarks - Math.round(maxMarks * 0.7) - Math.round(maxMarks * 0.2), passingMarks: "" },
      ],
      responsibleTeacherId:
        auto.matchedTeachers.length === 1 ? auto.matchedTeachers[0].id : "",
    };
  }

  function addSubjectAcrossClasses(subjectId, targetClassIds = selectedClassIds) {
    const subj = (db.subjects || []).find((s) => s.id === subjectId);
    if (!subj) return;
    setSubjectConfigs((prev) => {
      const next = [...prev];
      targetClassIds.forEach((cid) => {
        if (subj.classIds?.length && !subj.classIds.includes(cid)) return;
        const key = `${cid}__${subjectId}`;
        if (!next.some((x) => x.key === key)) {
          next.push(makeSubjectConfig(cid, subjectId));
        }
      });
      return next;
    });
  }

  function selectAllApplicableSubjects() {
    setSubjectConfigs((prev) => {
      const next = [...prev];
      selectedClassIds.forEach((cid) => {
        applicableSubjects.forEach((subj) => {
          if (subj.classIds?.length && !subj.classIds.includes(cid)) return;
          const key = `${cid}__${subj.id}`;
          if (!next.some((x) => x.key === key)) {
            next.push(makeSubjectConfig(cid, subj.id));
          }
        });
      });
      return next;
    });
  }

  function applyBatchMarks() {
    const maxVal = Number(batchMax);
    const passVal = Number(batchPass);
    if (!Number.isFinite(maxVal) || maxVal <= 0) {
      notify("Enter positive maximum marks to apply.", true);
      return;
    }
    if (!Number.isFinite(passVal) || passVal < 0 || passVal > maxVal) {
      notify("Passing marks must be between 0 and maximum marks.", true);
      return;
    }
    setSubjectConfigs((prev) =>
      prev.map((sc) =>
        !subjectClassFilter || sc.classId === subjectClassFilter
          ? {
              ...sc,
              maxMarks: maxVal,
              passingMarks: passVal,
              useComponents: false,
            }
          : sc,
      ),
    );
    notify("Applied marks configuration");
  }

  function updateConfig(key, patch) {
    setSubjectConfigs((prev) =>
      prev.map((sc) => {
        if (sc.key !== key) return sc;
        const updated = { ...sc, ...patch };
        if (updated.useComponents && updated.components.length) {
          updated.maxMarks = updated.components.reduce(
            (n, c) => n + (Number(c.maxMarks) || 0),
            0,
          );
        }
        return updated;
      }),
    );
  }

  function validateStep(currentStep) {
    setError("");
    if (currentStep === 0) {
      if (!info.name.trim()) return "Enter the examination name.";
      if (!info.startDate || !info.endDate || info.endDate < info.startDate) {
        return "Examination end date must be on or after the start date.";
      }
      if (
        !info.marksEntryDeadline ||
        info.marksEntryDeadline < (info.marksEntryOpenDate || info.startDate)
      ) {
        return "Marks entry deadline must be on or after the opening date.";
      }
    }
    if (currentStep === 1 && !selectedClassIds.length) {
      return "Select at least one class and section.";
    }
    if (currentStep === 2 && !subjectConfigs.length) {
      return "Add at least one subject to the examination.";
    }
    return "";
  }

  function nextStep() {
    const errMsg = validateStep(step);
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setStep((s) => Math.min(STEP_LABELS.length - 1, s + 1));
  }

  async function handleSave(publish) {
    setError("");
    setBusy(true);
    try {
      const savedId = await saveExaminationWizard(
        {
          ...info,
          classIds: selectedClassIds,
          subjectConfigs: subjectConfigs.map((sc, idx) => ({
            classId: sc.classId,
            subjectId: sc.subjectId,
            maxMarks: Number(sc.maxMarks),
            passingMarks: Number(sc.passingMarks),
            examDate: sc.examDate || info.startDate,
            marksEntryDeadline: sc.marksEntryDeadline || info.marksEntryDeadline,
            components: sc.useComponents ? sc.components : [],
            responsibleTeacherId: sc.responsibleTeacherId,
            order: idx + 1,
          })),
          allocations: subjectConfigs.map((sc) => ({
            classId: sc.classId,
            subjectId: sc.subjectId,
            responsibleTeacherId: sc.responsibleTeacherId,
          })),
        },
        {
          examId: examId || null,
          publish,
          confirmStructuralChange: confirmStructural,
          reason:
            reason.trim() ||
            (isEditing ? "Updated examination configuration" : ""),
        },
      );
      notify(
        publish
          ? "Examination published to assigned Teacher Portals"
          : "Examination saved as Draft",
      );
      navigate(`${basePath}/${savedId}`);
    } catch (err) {
      setError(err.message.replace("CONFIRM_STRUCTURAL_CHANGE: ", ""));
    } finally {
      setBusy(false);
    }
  }

  const allocationPreview = useMemo(
    () =>
      subjectConfigs.map((sc) => {
        const subj = (db.subjects || []).find((s) => s.id === sc.subjectId);
        const auto = resolveEligibleTeachersForSubject(
          db,
          sc.classId,
          sc.subjectId,
          sc.examDate || info.startDate,
        );
        const eligibleStudents = (db.students || []).filter((s) => {
          if (s.classId !== sc.classId || s.status !== "Active") return false;
          if (subj?.optional) {
            return (
              Array.isArray(s.electiveIds) && s.electiveIds.includes(subj.id)
            );
          }
          return true;
        }).length;

        const chosenId = sc.responsibleTeacherId;
        let status = auto.status;
        if (chosenId === "admin-self") status = "Super Admin";
        else if (chosenId && auto.matchedTeachers.length !== 1) status = "Assigned";

        return {
          ...sc,
          subjectName: subj?.name || sc.subjectId,
          classLabel: classLabelFor(db, sc.classId),
          eligibleStudents,
          auto,
          allocationStatus: status,
        };
      }),
    [subjectConfigs, db, info.startDate],
  );

  const unassignedCount = allocationPreview.filter(
    (a) => !a.responsibleTeacherId,
  ).length;

  return (
    <div className="exam-wizard-page">
      <Link className="text-btn" to={basePath}>
        Back to examinations
      </Link>

      <PageHeader
        title={isEditing ? `Edit · ${existing.exam.name}` : "Create examination"}
        subtitle="Configure multi-class examination schedule, subject marks, and teacher marks-entry responsibilities."
      />

      <StepIndicator
        steps={STEP_LABELS}
        current={step}
        onStep={(idx) => {
          if (idx <= step) setStep(idx);
        }}
      />

      <Panel title={`Step ${step + 1}: ${STEP_LABELS[step]}`}>
        <div className="padded">
          {step === 0 && (
            <div className="form-grid">
              <Field label="Examination name">
                <input
                  required
                  value={info.name}
                  onChange={(e) => setInfo({ ...info, name: e.target.value })}
                  placeholder="e.g. Half-Yearly Examination 2026"
                />
              </Field>
              <Field label="Academic session">
                <select
                  value={info.sessionId}
                  onChange={(e) => {
                    setInfo({ ...info, sessionId: e.target.value });
                    setSelectedClassIds([]);
                    setSubjectConfigs([]);
                  }}
                >
                  {(db.academicSessions || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.status || "Active"})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Examination type">
                <select
                  value={info.examType}
                  onChange={(e) =>
                    setInfo({ ...info, examType: e.target.value })
                  }
                >
                  {examSettings.examTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Grading scheme">
                <select
                  value={info.gradingSchemeId}
                  onChange={(e) =>
                    setInfo({ ...info, gradingSchemeId: e.target.value })
                  }
                >
                  {(db.gradingSchemes || []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} (Pass {g.passPercentage}%)
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Examination start date">
                <input
                  type="date"
                  required
                  value={info.startDate}
                  onChange={(e) =>
                    setInfo({ ...info, startDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Examination end date">
                <input
                  type="date"
                  required
                  value={info.endDate}
                  onChange={(e) =>
                    setInfo({ ...info, endDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Marks entry opening date">
                <input
                  type="date"
                  required
                  value={info.marksEntryOpenDate}
                  onChange={(e) =>
                    setInfo({ ...info, marksEntryOpenDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Marks entry deadline">
                <input
                  type="date"
                  required
                  value={info.marksEntryDeadline}
                  onChange={(e) =>
                    setInfo({ ...info, marksEntryDeadline: e.target.value })
                  }
                />
              </Field>
              <Field label="Passing criteria">
                <select
                  value={info.passingCriteria}
                  onChange={(e) =>
                    setInfo({ ...info, passingCriteria: e.target.value })
                  }
                >
                  <option value="subject-and-overall">
                    Pass every subject & overall %
                  </option>
                  <option value="overall">Overall percentage only</option>
                </select>
              </Field>
              <Field label="Tie-handling for ranks">
                <select
                  value={info.tieHandling}
                  disabled={!info.rankingEnabled}
                  onChange={(e) =>
                    setInfo({ ...info, tieHandling: e.target.value })
                  }
                >
                  <option value="competition">Competition (1, 1, 3)</option>
                  <option value="dense">Dense (1, 1, 2)</option>
                  <option value="none">No ranking</option>
                </select>
              </Field>
              <div className="field span2">
                <div className="permission-grid">
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={info.allowDecimals}
                      onChange={(e) =>
                        setInfo({ ...info, allowDecimals: e.target.checked })
                      }
                    />
                    Permit decimal marks (e.g. 74.5)
                  </label>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={info.allowExempt}
                      onChange={(e) =>
                        setInfo({ ...info, allowExempt: e.target.checked })
                      }
                    />
                    Allow exempt status for special cases
                  </label>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={info.rankingEnabled}
                      onChange={(e) =>
                        setInfo({ ...info, rankingEnabled: e.target.checked })
                      }
                    />
                    Enable class ranks in results
                  </label>
                </div>
              </div>
              <Field wide label="Description / instructions (optional)">
                <textarea
                  rows="2"
                  value={info.description}
                  onChange={(e) =>
                    setInfo({ ...info, description: e.target.value })
                  }
                  placeholder="Optional guidelines for teachers and invigilators"
                />
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="wizard-classes-step">
              <div className="actions between" style={{ marginBottom: 14 }}>
                <SearchBar
                  placeholder="Search classes or sections"
                  value={classSearch}
                  onChange={setClassSearch}
                />
                <div className="actions">
                  <Button
                    onClick={() =>
                      setSelectedClassIds(sessionClasses.map((c) => c.id))
                    }
                  >
                    Select all ({sessionClasses.length})
                  </Button>
                  <Button onClick={() => setSelectedClassIds([])}>Clear</Button>
                </div>
              </div>

              <div className="class-group-grid">
                {groupedClasses.map(([groupName, groupRows]) => {
                  const allInGroup = groupRows.every((c) =>
                    selectedClassIds.includes(c.id),
                  );
                  return (
                    <div className="class-group-card" key={groupName}>
                      <div className="actions between">
                        <strong>{groupName}</strong>
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() => toggleClassGroup(groupRows)}
                        >
                          {allInGroup ? "Deselect sections" : "All sections"}
                        </button>
                      </div>
                      <div className="section-pills">
                        {groupRows.map((c) => {
                          const active = selectedClassIds.includes(c.id);
                          const count = (db.students || []).filter(
                            (s) => s.classId === c.id && s.status === "Active",
                          ).length;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              aria-pressed={active}
                              className={`section-pick-card ${active ? "selected" : ""}`}
                              onClick={() => toggleClass(c.id)}
                            >
                              <strong>Section {c.sectionName || "—"}</strong>
                              <small>
                                {count} students{c.room ? ` · ${c.room}` : ""}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="muted" style={{ marginTop: 12 }}>
                Selected: <strong>{selectedClassIds.length}</strong>{" "}
                class-section(s).
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-subjects-step">
              <div className="callout actions between">
                <span>
                  Configure subjects across{" "}
                  <strong>{selectedClassIds.length}</strong> selected
                  class-section(s). You can customise marks per class or batch
                  apply defaults.
                </span>
                <div className="actions">
                  <Button icon={Layers} onClick={selectAllApplicableSubjects}>
                    Select all applicable subjects
                  </Button>
                </div>
              </div>

              <div className="subject-add-bar">
                <Field label="Target class for adding / batching">
                  <select
                    value={subjectClassFilter}
                    onChange={(e) => setSubjectClassFilter(e.target.value)}
                  >
                    <option value="">All selected classes</option>
                    {selectedClassIds.map((cid) => (
                      <option key={cid} value={cid}>
                        {classLabelFor(db, cid)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Quick add subject">
                  <select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      addSubjectAcrossClasses(
                        e.target.value,
                        subjectClassFilter
                          ? [subjectClassFilter]
                          : selectedClassIds,
                      );
                    }}
                  >
                    <option value="">+ Add subject…</option>
                    {applicableSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.optional ? " (Optional)" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Batch Max Marks">
                  <input
                    type="number"
                    min="1"
                    value={batchMax}
                    onChange={(e) => setBatchMax(e.target.value)}
                  />
                </Field>
                <Field label="Batch Passing Marks">
                  <input
                    type="number"
                    min="0"
                    value={batchPass}
                    onChange={(e) => setBatchPass(e.target.value)}
                  />
                </Field>
                <Button
                  style={{ alignSelf: "end" }}
                  onClick={applyBatchMarks}
                  disabled={!subjectConfigs.length}
                >
                  Apply to subjects
                </Button>
              </div>

              <div className="subject-config-list">
                {subjectConfigs
                  .filter(
                    (sc) =>
                      !subjectClassFilter || sc.classId === subjectClassFilter,
                  )
                  .map((sc) => {
                    const subj = (db.subjects || []).find(
                      (s) => s.id === sc.subjectId,
                    );
                    return (
                      <div className="subject-config-card" key={sc.key}>
                        <div className="actions between">
                          <div>
                            <strong>
                              {classLabelFor(db, sc.classId)} ·{" "}
                              {subj?.name || sc.subjectId}
                            </strong>
                            {subj?.optional && (
                              <StatusBadge tone="neutral">Optional</StatusBadge>
                            )}
                          </div>
                          <div className="actions">
                            <label className="check-label">
                              <input
                                type="checkbox"
                                checked={sc.useComponents}
                                onChange={(e) =>
                                  updateConfig(sc.key, {
                                    useComponents: e.target.checked,
                                  })
                                }
                              />
                              Split components (Theory / Practical / Internal)
                            </label>
                            <Button
                              icon={Trash2}
                              aria-label="Remove subject"
                              onClick={() =>
                                setSubjectConfigs((prev) =>
                                  prev.filter((x) => x.key !== sc.key),
                                )
                              }
                            />
                          </div>
                        </div>

                        <div className="exam-filter-grid" style={{ marginTop: 10 }}>
                          <Field label="Max Marks">
                            <input
                              type="number"
                              min="1"
                              disabled={sc.useComponents}
                              value={sc.maxMarks}
                              onChange={(e) =>
                                updateConfig(sc.key, {
                                  maxMarks: Number(e.target.value),
                                })
                              }
                            />
                          </Field>
                          <Field label="Passing Marks">
                            <input
                              type="number"
                              min="0"
                              max={sc.maxMarks}
                              value={sc.passingMarks}
                              onChange={(e) =>
                                updateConfig(sc.key, {
                                  passingMarks: Number(e.target.value),
                                })
                              }
                            />
                          </Field>
                          <Field label="Exam Date (optional override)">
                            <input
                              type="date"
                              value={sc.examDate}
                              onChange={(e) =>
                                updateConfig(sc.key, {
                                  examDate: e.target.value,
                                })
                              }
                            />
                          </Field>
                          <Field label="Deadline (optional override)">
                            <input
                              type="date"
                              value={sc.marksEntryDeadline}
                              onChange={(e) =>
                                updateConfig(sc.key, {
                                  marksEntryDeadline: e.target.value,
                                })
                              }
                            />
                          </Field>
                        </div>

                        {sc.useComponents && (
                          <div className="components-editor">
                            <small className="muted">
                              Assessment components (Total auto-calculated:{" "}
                              <strong>{sc.maxMarks}</strong>)
                            </small>
                            {sc.components.map((c, idx) => (
                              <div className="component-inputs" key={idx}>
                                <input
                                  placeholder="Component name"
                                  value={c.name}
                                  onChange={(e) => {
                                    const next = sc.components.map((x, i) =>
                                      i === idx
                                        ? { ...x, name: e.target.value }
                                        : x,
                                    );
                                    updateConfig(sc.key, { components: next });
                                  }}
                                />
                                <input
                                  type="number"
                                  min="1"
                                  placeholder="Max"
                                  value={c.maxMarks}
                                  onChange={(e) => {
                                    const next = sc.components.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            maxMarks: Number(e.target.value),
                                          }
                                        : x,
                                    );
                                    updateConfig(sc.key, { components: next });
                                  }}
                                />
                                <Button
                                  onClick={() => {
                                    const next = sc.components.filter(
                                      (_, i) => i !== idx,
                                    );
                                    updateConfig(sc.key, { components: next });
                                  }}
                                >
                                  ×
                                </Button>
                              </div>
                            ))}
                            <Button
                              icon={Plus}
                              onClick={() =>
                                updateConfig(sc.key, {
                                  components: [
                                    ...sc.components,
                                    { name: "", maxMarks: 10 },
                                  ],
                                })
                              }
                            >
                              Add component
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-allocation-step">
              {unassignedCount > 0 && (
                <div className="callout">
                  <AlertTriangle size={15} />{" "}
                  <strong>
                    {unassignedCount} subject(s) have no single auto-matched
                    teacher.
                  </strong>{" "}
                  Assign an eligible teacher or choose &ldquo;Super Admin enters
                  marks&rdquo; before publishing.
                </div>
              )}

              <div className="admin-records">
                <table>
                  <thead>
                    <tr>
                      <th>Class & Section</th>
                      <th>Subject</th>
                      <th>Max Marks</th>
                      <th>Students</th>
                      <th>Status</th>
                      <th>Responsible Teacher</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocationPreview.map((item) => (
                      <tr key={item.key}>
                        <td data-label="Class">{item.classLabel}</td>
                        <td data-label="Subject">{item.subjectName}</td>
                        <td data-label="Max Marks">{item.maxMarks}</td>
                        <td data-label="Students">{item.eligibleStudents}</td>
                        <td data-label="Status">
                          <StatusBadge
                            tone={
                              !item.responsibleTeacherId
                                ? "red"
                                : item.allocationStatus === "Super Admin"
                                  ? "violet"
                                  : "green"
                            }
                          >
                            {item.responsibleTeacherId
                              ? item.allocationStatus
                              : item.auto.status === "Multiple Teachers"
                                ? "Select 1 of " +
                                  item.auto.matchedTeachers.length
                                : "Unassigned"}
                          </StatusBadge>
                        </td>
                        <td data-label="Responsible Teacher">
                          <select
                            aria-label={`Teacher for ${item.classLabel} ${item.subjectName}`}
                            value={item.responsibleTeacherId}
                            onChange={(e) =>
                              updateConfig(item.key, {
                                responsibleTeacherId: e.target.value,
                              })
                            }
                          >
                            <option value="">
                              -- Select responsible teacher --
                            </option>
                            <option value="admin-self">
                              Super Admin enters marks directly
                            </option>
                            {item.auto.matchedTeachers.length > 0 && (
                              <optgroup label="Assigned subject teachers">
                                {item.auto.matchedTeachers.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} ({t.employeeId})
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="All active teachers">
                              {(db.teachers || [])
                                .filter((t) => t.status !== "Archived")
                                .map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.name} ({t.employeeId})
                                  </option>
                                ))}
                            </optgroup>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="wizard-review-step">
              <dl className="admin-details">
                <div>
                  <dt>Examination Name</dt>
                  <dd>{info.name}</dd>
                </div>
                <div>
                  <dt>Type & Session</dt>
                  <dd>
                    {info.examType} ·{" "}
                    {
                      db.academicSessions.find((s) => s.id === info.sessionId)
                        ?.name
                    }
                  </dd>
                </div>
                <div>
                  <dt>Examination Dates</dt>
                  <dd>
                    {info.startDate} to {info.endDate}
                  </dd>
                </div>
                <div>
                  <dt>Marks Entry Window</dt>
                  <dd>
                    {info.marksEntryOpenDate} to {info.marksEntryDeadline}
                  </dd>
                </div>
                <div>
                  <dt>Selected Classes</dt>
                  <dd>
                    {selectedClassIds.map((c) => classLabelFor(db, c)).join(", ")}
                  </dd>
                </div>
                <div>
                  <dt>Subjects & Responsibilities</dt>
                  <dd>
                    {subjectConfigs.length} class-subject entries ·{" "}
                    {unassignedCount === 0 ? (
                      <StatusBadge tone="green">
                        <CheckCircle2 size={12} /> All assigned
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="amber">
                        {unassignedCount} unassigned
                      </StatusBadge>
                    )}
                  </dd>
                </div>
              </dl>

              {isEditing && existingMarksCount > 0 && (
                <div className="callout" style={{ marginTop: 14 }}>
                  <p>
                    <strong>
                      {existingMarksCount} marks record(s) already exist for
                      this examination.
                    </strong>{" "}
                    Enter an audit reason and confirm if you changed maximum
                    marks, components, or removed subjects.
                  </p>
                  <Field label="Reason for editing examination">
                    <textarea
                      required
                      rows="2"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain configuration changes"
                    />
                  </Field>
                  <label className="check-label" style={{ marginTop: 8 }}>
                    <input
                      type="checkbox"
                      checked={confirmStructural}
                      onChange={(e) => setConfirmStructural(e.target.checked)}
                    />
                    I confirm structural changes (max marks / components /
                    subjects) with existing marks protected.
                  </label>
                </div>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="error" style={{ marginTop: 12 }}>
              {error}
            </p>
          )}

          <div className="form-actions" style={{ marginTop: 18 }}>
            <Button
              icon={ChevronLeft}
              onClick={() => (step > 0 ? setStep(step - 1) : navigate(basePath))}
            >
              {step > 0 ? "Back" : "Cancel"}
            </Button>
            <div className="actions">
              {step < STEP_LABELS.length - 1 ? (
                <Button kind="primary" onClick={nextStep}>
                  Continue
                  <ChevronRight size={16} />
                </Button>
              ) : (
                <>
                  <Button
                    icon={Save}
                    disabled={busy}
                    onClick={() => handleSave(false)}
                  >
                    Save as Draft
                  </Button>
                  <Button
                    kind="primary"
                    icon={existing?.exam.status === "Published" ? Check : Send}
                    disabled={busy || unassignedCount > 0}
                    onClick={() => handleSave(true)}
                  >
                    {busy
                      ? "Saving…"
                      : existing?.exam.status === "Published"
                        ? "Update & Keep Published"
                        : "Publish Examination"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
