import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  BellRing,
  CalendarDays,
  Download,
  Edit3,
  Globe,
  Plus,
  Printer,
  Send,
  Trash2,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  SearchBar,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import ExamWizard from "../../admin-portal/pages/examinations/ExamWizard.jsx";
import { MarksEntryRegister } from "../../shared/components/MarksEntryRegister.jsx";
import {
  assignTeacherViaClerk,
  deleteExamScheduleSlot,
  deleteTimetableSlotViaClerk,
  endTeacherAllocationViaClerk,
  publishTimetableViaClerk,
  recordClerkExport,
  saveExamScheduleSlot,
  saveTimetableSlotViaClerk,
} from "../../shared/services/clerkOperationsService.js";
import {
  buildExaminationStats,
  getAdminExaminationDetail,
  listAdminExaminations,
  listMonitoringResponsibilities,
  publishExaminationResults,
  saveMarksAsAdmin as saveExamMarksFromExamService,
  sendMarksReminder,
} from "../../shared/services/examinationService.js";
import {
  computeClassResults,
  getResponsibilityRoster,
  resolveGradingScheme,
} from "../../shared/utils/examinationUtils.js";
import { generateExamDateSheetPdf } from "../../shared/utils/clerkPdfExport.js";
import {
  downloadBulkReportCardsPdf,
  downloadClassResultSheetPdf,
  downloadStudentReportCardPdf,
} from "../../shared/utils/examPdfExport.js";
import { days, displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel } from "../hooks/useClerkWorkspace.js";

export function TeacherDirectoryPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [search, setSearch] = useState("");
  const [dept, setDept] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    teacherId: db.teachers?.[0]?.id || "",
    classId: db.classes?.[0]?.id || "",
    subjectId: db.subjects?.[0]?.id || "",
    classTeacher: false,
  });

  const teachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (db.teachers || [])
      .filter((t) => t.status !== "Archived")
      .filter((t) => !dept || t.department === dept)
      .filter(
        (t) =>
          !q ||
          [t.name, t.employeeId, t.department, t.email]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .map((t) => {
        const allocations = (db.teacherAssignments || []).filter(
          (a) =>
            a.teacherId === t.id &&
            a.status !== "Archived" &&
            (!sessionId || a.sessionId === sessionId),
        );
        return { teacher: t, allocations };
      });
  }, [db, search, dept, sessionId]);

  const departments = [
    ...new Set((db.teachers || []).map((t) => t.department).filter(Boolean)),
  ];

  return (
    <>
      <PageHeader
        title="Teacher Directory & Allocations"
        subtitle="View teacher assignments and schedules. Payroll and private credentials remain hidden."
        action={
          can("teachers.assign") &&
          !isPreview && (
            <Button kind="primary" icon={Plus} onClick={() => setAssignOpen(true)}>
              Assign Teacher
            </Button>
          )
        }
      />

      <Panel title="Teaching Faculty">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search teacher name, ID or department"
            />
            <select value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {teachers.map(({ teacher, allocations }) => (
            <div
              key={teacher.id}
              style={{
                border: "1px solid var(--border)",
                borderRadius: 10,
                padding: 12,
                display: "grid",
                gap: 8,
              }}
            >
              <div className="actions between">
                <div>
                  <strong>
                    {teacher.name} ({teacher.employeeId})
                  </strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {teacher.designation || "Teacher"} · {teacher.department || "Academics"} ·{" "}
                    {teacher.phone || teacher.email || "—"}
                  </div>
                </div>
                <StatusBadge status={teacher.status} />
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {allocations.map((a) => {
                  const subName =
                    db.subjects.find((s) => s.id === a.subjectId)?.name ||
                    "Class Teacher";
                  return (
                    <span
                      key={a.id}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: 99,
                        padding: "4px 10px",
                        fontSize: 12,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      {classLabel(db, a.classId)} ·{" "}
                      {a.classTeacher ? "Class Teacher" : subName}
                      {can("teachers.assign") && !isPreview && (
                        <button
                          type="button"
                          aria-label="Remove allocation"
                          onClick={async () => {
                            await endTeacherAllocationViaClerk(
                              a.id,
                              "Updated by Office Clerk",
                            );
                            notify("Allocation ended");
                          }}
                          style={{
                            border: 0,
                            background: "transparent",
                            minHeight: 20,
                            padding: 0,
                          }}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  );
                })}
                {!allocations.length && (
                  <small className="muted">No active class allocations in selected session.</small>
                )}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {assignOpen && (
        <Modal title="Assign Teacher to Class & Subject" onClose={() => setAssignOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await assignTeacherViaClerk(assignForm);
                notify("Teacher allocation added");
                setAssignOpen(false);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Teacher">
              <select
                required
                value={assignForm.teacherId}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, teacherId: e.target.value })
                }
              >
                {(db.teachers || [])
                  .filter((t) => t.status !== "Archived")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.employeeId})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Class & Section">
              <select
                required
                value={assignForm.classId}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, classId: e.target.value })
                }
              >
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
              </select>
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={assignForm.classTeacher}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, classTeacher: e.target.checked })
                }
              />
              Assign as Class Teacher
            </label>
            {!assignForm.classTeacher && (
              <Field label="Subject">
                <select
                  required
                  value={assignForm.subjectId}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, subjectId: e.target.value })
                  }
                >
                  {(db.subjects || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Button type="submit" kind="primary">Save Assignment</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function TimetableManagerPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const [viewMode, setViewMode] = useState("class");
  const [classId, setClassId] = useState(db.classes?.[0]?.id || "");
  const [teacherId, setTeacherId] = useState(db.teachers?.[0]?.id || "");
  const [slotModal, setSlotModal] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    classId: db.classes?.[0]?.id || "",
    subjectId: db.subjects?.[0]?.id || "",
    teacherId: db.teachers?.[0]?.id || "",
    day: "1",
    period: "1",
    start: "08:00",
    end: "08:45",
    room: "",
    kind: "Lesson",
  });

  const slots = useMemo(() => {
    return (db.timetables || [])
      .filter(
        (p) =>
          p.status !== "Archived" &&
          (!sessionId || p.sessionId === sessionId) &&
          (viewMode === "class" ? p.classId === classId : p.teacherId === teacherId),
      )
      .sort((a, b) => a.day - b.day || String(a.start).localeCompare(String(b.start)));
  }, [db.timetables, sessionId, viewMode, classId, teacherId]);

  function openNewSlot(dayNum = 1) {
    setEditingSlot(null);
    setError("");
    const cls = db.classes.find((c) => c.id === classId);
    setForm({
      classId: classId || db.classes?.[0]?.id || "",
      subjectId: db.subjects?.[0]?.id || "",
      teacherId: db.teachers?.[0]?.id || "",
      day: String(dayNum),
      period: String(slots.filter((s) => Number(s.day) === dayNum).length + 1),
      start: "09:00",
      end: "09:45",
      room: cls?.room || "Room 101",
      kind: "Lesson",
    });
    setSlotModal(true);
  }

  async function submitSlot(e) {
    e.preventDefault();
    setError("");
    try {
      await saveTimetableSlotViaClerk({ ...form, sessionId }, editingSlot?.id || null);
      notify(editingSlot ? "Timetable slot updated" : "Timetable slot added");
      setSlotModal(false);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <PageHeader
        title="Timetable Management"
        subtitle="Create, edit and publish weekly class schedules with automatic clash detection."
        action={
          <div className="actions">
            {can("timetable.create") && !isPreview && (
              <Button icon={Plus} onClick={() => openNewSlot(1)}>
                Add Period Slot
              </Button>
            )}
            {can("timetable.publish") && !isPreview && viewMode === "class" && classId && (
              <Button
                kind="primary"
                icon={Send}
                onClick={async () => {
                  try {
                    const cnt = await publishTimetableViaClerk(classId, sessionId);
                    notify(`Published ${cnt} slot(s) and notified assigned teachers`);
                  } catch (err) {
                    notify(err.message, true);
                  }
                }}
              >
                Publish Class Timetable
              </Button>
            )}
            <Button icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        }
      />

      <Panel title="Schedule Selector">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <select
              aria-label="Timetable perspective"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value)}
            >
              <option value="class">View by Class & Section</option>
              <option value="teacher">View by Teacher</option>
            </select>
            {viewMode === "class" ? (
              <select
                aria-label="Select class"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Select teacher"
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
              >
                {(db.teachers || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.employeeId})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="clerk-tt-grid">
            {[1, 2, 3, 4, 5, 6].map((dayNum) => {
              const daySlots = slots.filter((s) => Number(s.day) === dayNum);
              return (
                <div key={dayNum} className="clerk-tt-day">
                  <div className="actions between">
                    <strong>{days[dayNum]}</strong>
                    {can("timetable.create") && !isPreview && (
                      <Button onClick={() => openNewSlot(dayNum)}>+</Button>
                    )}
                  </div>
                  {daySlots.map((slot) => {
                    const subj =
                      db.subjects.find((s) => s.id === slot.subjectId)?.name ||
                      slot.kind;
                    const teacher = db.teachers.find((t) => t.id === slot.teacherId);
                    return (
                      <div key={slot.id} className="clerk-tt-slot">
                        <div className="actions between">
                          <strong>
                            P{slot.period} · {subj}
                          </strong>
                          <StatusBadge status={slot.status || "Published"} />
                        </div>
                        <small className="muted">
                          {slot.start}–{slot.end} · {slot.room || "Room —"}
                        </small>
                        <small>
                          {viewMode === "class"
                            ? teacher?.name || "—"
                            : classLabel(db, slot.classId)}
                        </small>
                        {(can("timetable.edit") && !isPreview) && (
                          <div className="actions" style={{ marginTop: 4 }}>
                            <Button
                              icon={Edit3}
                              onClick={() => {
                                setEditingSlot(slot);
                                setError("");
                                setForm({
                                  classId: slot.classId,
                                  subjectId: slot.subjectId || "",
                                  teacherId: slot.teacherId,
                                  day: String(slot.day),
                                  period: String(slot.period || 1),
                                  start: slot.start,
                                  end: slot.end,
                                  room: slot.room || "",
                                  kind: slot.kind || "Lesson",
                                });
                                setSlotModal(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              icon={Trash2}
                              onClick={async () => {
                                await deleteTimetableSlotViaClerk(slot.id);
                                notify("Slot removed");
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!daySlots.length && (
                    <small className="muted">No slots assigned</small>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Panel>

      {slotModal && (
        <Modal
          title={editingSlot ? "Edit Timetable Slot" : "Add Timetable Slot"}
          onClose={() => setSlotModal(false)}
        >
          <form onSubmit={submitSlot} style={{ display: "grid", gap: 10 }}>
            <Field label="Class & Section">
              <select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
              >
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Day">
              <select
                value={form.day}
                onChange={(e) => setForm({ ...form, day: e.target.value })}
              >
                {[1, 2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>{days[d]}</option>
                ))}
              </select>
            </Field>
            <div className="clerk-form-grid">
              <Field label="Period">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: e.target.value })}
                />
              </Field>
              <Field label="Room">
                <input
                  value={form.room}
                  onChange={(e) => setForm({ ...form, room: e.target.value })}
                />
              </Field>
              <Field label="Start Time">
                <input
                  type="time"
                  required
                  value={form.start}
                  onChange={(e) => setForm({ ...form, start: e.target.value })}
                />
              </Field>
              <Field label="End Time">
                <input
                  type="time"
                  required
                  value={form.end}
                  onChange={(e) => setForm({ ...form, end: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Teacher">
              <select
                required
                value={form.teacherId}
                onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
              >
                {(db.teachers || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.employeeId})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Subject">
              <select
                required
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                {(db.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            {error && <p className="error" role="alert">{error}</p>}
            <Button type="submit" kind="primary">Save Timetable Slot</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ClerkExaminationsPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const stats = buildExaminationStats(db, sessionId);
  const exams = listAdminExaminations(db, { sessionId });

  return (
    <>
      <PageHeader
        title="Examination Management Desk"
        subtitle="Create multi-class exams, coordinate schedules, monitor teacher marks & publish authorised results."
        action={
          can("examinations.create") &&
          !isPreview && (
            <Link to="/clerk/examinations/create">
              <Button kind="primary" icon={Plus}>
                Create Examination
              </Button>
            </Link>
          )
        }
      />

      <section className="clerk-stats-grid">
        <div className="clerk-stat-card">
          <small>Total Examinations</small>
          <strong>{stats.totalExaminations}</strong>
        </div>
        <div className="clerk-stat-card">
          <small>Active Examinations</small>
          <strong>{stats.activeExaminations}</strong>
        </div>
        <div className="clerk-stat-card">
          <small>Pending Marks Submissions</small>
          <strong>{stats.pendingSubmissions}</strong>
        </div>
        <div className="clerk-stat-card">
          <small>Submitted / Approved Marks</small>
          <strong>{stats.submittedMarks}</strong>
        </div>
      </section>

      <Panel title="Examinations">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          {exams.map((row) => {
            const ex = row.exam;
            return (
              <div
                key={ex.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 14,
                  display: "grid",
                  gap: 10,
                }}
              >
                <div className="actions between">
                  <div>
                    <strong>{ex.name}</strong> · {ex.examType}
                    <div className="muted" style={{ fontSize: 12 }}>
                      {displayDate(ex.startDate)} – {displayDate(ex.endDate)} · Marks
                      Deadline {displayDate(ex.marksEntryDeadline)} ·{" "}
                      {row.classes.length} class(es), {row.subjectsCount} subject(s)
                    </div>
                  </div>
                  <div className="actions">
                    <StatusBadge status={ex.status} />
                    <StatusBadge status={ex.resultStatus || "Not Generated"} />
                  </div>
                </div>
                <ProgressBar value={row.progressPct} />
                <div className="actions">
                  {can("examinations.edit") && !isPreview && (
                    <Link to={`/clerk/examinations/${ex.id}/edit`}>
                      <Button>Edit Setup</Button>
                    </Link>
                  )}
                  {can(["examinations.schedule", "examinations.monitor"]) && (
                    <Link to={`/clerk/examinations/schedules?exam=${ex.id}`}>
                      <Button icon={CalendarDays}>Date Sheet</Button>
                    </Link>
                  )}
                  {can(["examinations.monitor", "marks.view"]) && (
                    <Link to={`/clerk/examinations/marks?exam=${ex.id}`}>
                      <Button>Monitor Marks ({row.submittedCount}/{row.responsibilitiesCount})</Button>
                    </Link>
                  )}
                  {can(["results.view", "results.export"]) && (
                    <Link to={`/clerk/examinations/results?exam=${ex.id}`}>
                      <Button kind="primary">Results & Report Cards</Button>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
          {!exams.length && (
            <EmptyState title="No examinations in this session" body="Create an examination to assign subjects and marks entry." />
          )}
        </div>
      </Panel>
    </>
  );
}

export function ClerkExamWizardWrapper({ workspace }) {
  const { db, sessionId } = workspace;
  return <ExamWizard db={db} sessionId={sessionId} basePath="/clerk/examinations" />;
}

export function ClerkExamDetailRedirectPage({ workspace }) {
  const { examId } = useParams();
  const detail = getAdminExaminationDetail(workspace.db, examId);
  if (!detail) {
    return (
      <EmptyState
        title="Examination not found"
        body="Select an examination from the Examinations list."
        action={<Link to="/clerk/examinations"><Button kind="primary">Back to Examinations</Button></Link>}
      />
    );
  }
  return <ClerkExaminationsPage workspace={workspace} />;
}

export function ClerkExamSchedulePage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const exams = listAdminExaminations(db, { sessionId }).map((r) => r.exam);
  const [examId, setExamId] = useState(exams[0]?.id || "");
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    classId: db.classes?.[0]?.id || "",
    subjectId: db.subjects?.[0]?.id || "",
    examDate: today(),
    startTime: "09:30",
    endTime: "12:00",
    room: "Examination Hall A",
    invigilatorId: db.teachers?.[0]?.id || "",
    instructions: "Report 15 minutes prior to start.",
  });

  const rows = useMemo(
    () =>
      (db.examSchedules || [])
        .filter((s) => s.status !== "Archived" && (!examId || s.examId === examId))
        .sort((a, b) => String(a.examDate).localeCompare(String(b.examDate))),
    [db.examSchedules, examId],
  );
  const currentExam = db.examinations.find((e) => e.id === examId);

  return (
    <>
      <PageHeader
        title="Examination Schedules & Date Sheets"
        subtitle="Manage paper timings, examination halls and invigilator clash checks."
        action={
          <div className="actions">
            {currentExam && (
              <Button
                icon={Download}
                onClick={async () => {
                  await generateExamDateSheetPdf({
                    db,
                    exam: currentExam,
                    scheduleRows: rows,
                  });
                  notify("Date sheet PDF downloaded");
                }}
              >
                Date Sheet PDF
              </Button>
            )}
            {can("examinations.schedule") && !isPreview && examId && (
              <Button kind="primary" icon={Plus} onClick={() => setModalOpen(true)}>
                Schedule Paper
              </Button>
            )}
          </div>
        }
      />

      <Panel title="Scheduled Examination Papers">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <Field label="Select Examination">
            <select value={examId} onChange={(e) => setExamId(e.target.value)}>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.examType})
                </option>
              ))}
            </select>
          </Field>

          {rows.map((r) => {
            const sub = db.subjects.find((s) => s.id === r.subjectId)?.name || r.subjectId;
            const inv = db.teachers.find((t) => t.id === r.invigilatorId)?.name || "—";
            return (
              <div
                key={r.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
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
                    {displayDate(r.examDate)} ({r.startTime}–{r.endTime}) · {classLabel(db, r.classId)} · {sub}
                  </strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Room: {r.room} · Invigilator: {inv} · {r.instructions}
                  </div>
                </div>
                {can("examinations.schedule") && !isPreview && (
                  <Button
                    icon={Trash2}
                    onClick={async () => {
                      await deleteExamScheduleSlot(r.id);
                      notify("Schedule slot removed");
                    }}
                  />
                )}
              </div>
            );
          })}
          {!rows.length && <EmptyState title="No papers scheduled yet" body="Add exam paper slots to build the date sheet." />}
        </div>
      </Panel>

      {modalOpen && (
        <Modal title="Schedule Examination Paper" onClose={() => setModalOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              try {
                await saveExamScheduleSlot({ ...form, examId, sessionId });
                notify("Paper scheduled");
                setModalOpen(false);
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            <Field label="Class & Section">
              <select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
              >
                {(db.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Subject">
              <select
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                {(db.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <div className="clerk-form-grid">
              <Field label="Exam Date">
                <input
                  type="date"
                  required
                  value={form.examDate}
                  onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                />
              </Field>
              <Field label="Room / Hall">
                <input
                  required
                  value={form.room}
                  onChange={(e) => setForm({ ...form, room: e.target.value })}
                />
              </Field>
              <Field label="Start Time">
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                />
              </Field>
              <Field label="End Time">
                <input
                  type="time"
                  required
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Invigilator">
              <select
                value={form.invigilatorId}
                onChange={(e) => setForm({ ...form, invigilatorId: e.target.value })}
              >
                {(db.teachers || []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary">Save Schedule Slot</Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ClerkMarksMonitoringPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const exams = listAdminExaminations(db, { sessionId }).map((r) => r.exam);
  const [examId, setExamId] = useState(exams[0]?.id || "");
  const [editingRespId, setEditingRespId] = useState("");

  const items = useMemo(
    () => listMonitoringResponsibilities(db, { sessionId, examId }),
    [db, sessionId, examId],
  );

  const editContext = useMemo(() => {
    if (!editingRespId) return null;
    const item = items.find((i) => i.responsibility.id === editingRespId);
    if (!item) return null;
    const exam = db.examinations.find((e) => e.id === item.responsibility.examId);
    const es = db.examinationSubjects.find(
      (x) => x.id === item.responsibility.examSubjectId,
    );
    const comps = db.assessmentComponents.filter(
      (c) => c.examSubjectId === es?.id || c.examId === exam?.id,
    );
    const roster = getResponsibilityRoster(db, exam, item.responsibility);
    const scheme = resolveGradingScheme(db, exam?.gradingSchemeId);
    const markMap = Object.fromEntries(
      db.studentMarks
        .filter((m) => m.responsibilityId === item.responsibility.id)
        .map((m) => [m.studentId, m]),
    );
    return { item, exam, es, comps, roster, scheme, markMap };
  }, [editingRespId, items, db]);

  return (
    <>
      <PageHeader
        title="Marks Entry Monitoring"
        subtitle="Track teacher submission completion across subjects and send reminders."
      />
      <Panel title="Teacher Marks Responsibilities">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <Field label="Examination Filter">
            <select value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">All session examinations</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.name}</option>
              ))}
            </select>
          </Field>

          {items.map((it) => (
            <div
              key={it.responsibility.id}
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
                  {it.exam?.name} · {it.classLabel} · {it.subject?.name}
                </strong>
                <div className="muted" style={{ fontSize: 12 }}>
                  Teacher: {it.teacher?.name || "Unassigned"} · Entered:{" "}
                  {it.summary.enteredCount}/{it.summary.rosterCount} · Deadline{" "}
                  {displayDate(it.responsibility.deadline)}
                </div>
              </div>
              <div className="actions">
                <StatusBadge status={it.responsibility.status} />
                {can("examinations.monitor") &&
                  !isPreview &&
                  it.responsibility.responsibleTeacherId &&
                  !["Approved", "Locked"].includes(it.responsibility.status) && (
                    <Button
                      icon={BellRing}
                      onClick={async () => {
                        await sendMarksReminder(it.responsibility.id);
                        notify("Reminder notification sent to teacher");
                      }}
                    >
                      Remind
                    </Button>
                  )}
                {can("marks.edit") &&
                  !isPreview &&
                  it.responsibility.status !== "Locked" &&
                  it.exam?.status !== "Locked" && (
                    <Button onClick={() => setEditingRespId(it.responsibility.id)}>
                      Edit Marks
                    </Button>
                  )}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {editContext && (
        <Modal
          title={`Marks Register · ${editContext.item.classLabel} · ${editContext.item.subject?.name}`}
          variant="admin-form"
          onClose={() => setEditingRespId("")}
        >
          <MarksEntryRegister
            exam={editContext.exam}
            examSubject={editContext.es}
            components={editContext.comps}
            roster={editContext.roster}
            initialMarks={editContext.markMap}
            scheme={editContext.scheme}
            canApprove={false}
            onSave={async (entries, action, reason) => {
              await saveExamMarksFromExamService(
                editContext.item.responsibility.id,
                entries,
                { action, reason: reason || "Updated by Office Clerk" },
              );
              notify("Marks updated");
              setEditingRespId("");
            }}
          />
        </Modal>
      )}
    </>
  );
}

export function ClerkExamResultsPage({ workspace }) {
  const { db, sessionId, can, isPreview } = workspace;
  const { notify } = useToast();
  const exams = listAdminExaminations(db, { sessionId }).map((r) => r.exam);
  const [examId, setExamId] = useState(exams[0]?.id || "");
  const selectedExam = db.examinations.find((e) => e.id === examId);
  const examClasses = (db.examinationClasses || []).filter(
    (ec) => ec.examId === examId,
  );
  const [classId, setClassId] = useState(examClasses[0]?.classId || "");

  const effectiveClassId =
    examClasses.some((ec) => ec.classId === classId)
      ? classId
      : examClasses[0]?.classId || "";

  const classResult = useMemo(
    () =>
      examId && effectiveClassId
        ? computeClassResults({ db, examId, classId: effectiveClassId })
        : null,
    [db, examId, effectiveClassId],
  );

  return (
    <>
      <PageHeader
        title="Examination Results & Report Cards"
        subtitle="Inspect class result sheets and download official report card PDFs."
        action={
          selectedExam && (
            <div className="actions">
              {can("results.export") && classResult && (
                <>
                  <Button
                    icon={Download}
                    onClick={async () => {
                      await recordClerkExport("Exam-Class-Result-PDF", "PDF");
                      await downloadClassResultSheetPdf({
                        db,
                        exam: selectedExam,
                        classResult,
                      });
                      notify("Class result sheet PDF downloaded");
                    }}
                  >
                    Class Result PDF
                  </Button>
                  <Button
                    icon={Download}
                    onClick={async () => {
                      await recordClerkExport("Exam-Bulk-ReportCards", "PDF");
                      await downloadBulkReportCardsPdf({
                        db,
                        exam: selectedExam,
                        classResult,
                      });
                      notify("Bulk report cards PDF downloaded");
                    }}
                  >
                    Bulk Report Cards PDF
                  </Button>
                </>
              )}
              {can("results.publish") &&
                !isPreview &&
                selectedExam.resultStatus === "Finalised" && (
                  <Button
                    kind="primary"
                    icon={Globe}
                    onClick={async () => {
                      await publishExaminationResults(
                        selectedExam.id,
                        "Published by authorised office clerk",
                      );
                      notify("Results published");
                    }}
                  >
                    Publish Results
                  </Button>
                )}
            </div>
          )
        }
      />

      <Panel title="Class Results Ledger">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <Field label="Examination">
              <select value={examId} onChange={(e) => setExamId(e.target.value)}>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.resultStatus || "Not Generated"})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Class & Section">
              <select
                value={effectiveClassId}
                onChange={(e) => setClassId(e.target.value)}
              >
                {examClasses.map((ec) => (
                  <option key={ec.classId} value={ec.classId}>
                    {classLabel(db, ec.classId)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {classResult?.rows?.length ? (
            <div className="clerk-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Student</th>
                    <th>Total</th>
                    <th>Percentage</th>
                    <th>Grade</th>
                    <th>Result</th>
                    {can("results.export") && <th>Report Card</th>}
                  </tr>
                </thead>
                <tbody>
                  {classResult.rows.map((row) => (
                    <tr key={row.student.id}>
                      <td>{row.roll || "—"}</td>
                      <td>
                        <strong>{row.studentName}</strong>
                        <div className="muted" style={{ fontSize: 12 }}>{row.admission}</div>
                      </td>
                      <td>
                        {row.totalObtained ?? "—"} / {row.totalMaxMarks || "—"}
                      </td>
                      <td>{row.percentage != null ? `${row.percentage}%` : "—"}</td>
                      <td>{row.grade || "—"}</td>
                      <td>
                        <StatusBadge status={row.resultStatus} />
                      </td>
                      {can("results.export") && (
                        <td>
                          <Button
                            icon={Download}
                            onClick={async () => {
                              await recordClerkExport("Report-Card", "PDF");
                              await downloadStudentReportCardPdf({
                                db,
                                exam: selectedExam,
                                classResult,
                                studentRow: row,
                              });
                              notify(`Downloaded report card for ${row.studentName}`);
                            }}
                          >
                            PDF
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No result rows available"
              body="Select an examination and class with entered marks."
            />
          )}
        </div>
      </Panel>
    </>
  );
}
