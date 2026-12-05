import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileSpreadsheet,
  LockKeyhole,
  Send,
} from "lucide-react";
import {
  EmptyState,
  FilterDropdown,
  PageHeader,
  Panel,
  ProgressBar,
  SearchBar,
  StatCard,
  StatusBadge,
  Tabs,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import {
  RESPONSIBILITY_STATUSES,
  resolveExaminationSettings,
} from "../../../shared/utils/examinationUtils.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { examinationService } from "../../services/examinationService.js";

const VIEW_TABS = [
  ["all", "All assigned"],
  ["pending", "Pending entry"],
  ["drafts", "In progress / returned"],
  ["submitted", "Submitted"],
  ["approved", "Approved / locked"],
  ["previous", "Previous exams"],
];

export default function Examinations() {
  const { db } = useTeacherPortal();
  const [viewTab, setViewTab] = useState("all");
  const [q, setQ] = useState("");
  const [examType, setExamType] = useState("");
  const [respStatus, setRespStatus] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const examSettings = resolveExaminationSettings(db);
  const items = examinationService.listAssigned(db);

  const pendingCount = items.filter((i) =>
    ["Not Started", "In Progress", "Returned for Correction"].includes(
      i.responsibility.status,
    ),
  ).length;
  const draftCount = items.filter((i) =>
    ["In Progress", "Returned for Correction"].includes(i.responsibility.status),
  ).length;
  const submittedCount = items.filter(
    (i) => i.responsibility.status === "Submitted",
  ).length;
  const approvedCount = items.filter((i) =>
    ["Approved", "Locked"].includes(i.responsibility.status),
  ).length;

  const filtered = useMemo(() => {
    return items.filter(({ exam, responsibility, classInfo: cls, subject }) => {
      const st = responsibility.status;
      if (
        viewTab === "pending" &&
        !["Not Started", "In Progress", "Returned for Correction"].includes(st)
      ) {
        return false;
      }
      if (
        viewTab === "drafts" &&
        !["In Progress", "Returned for Correction"].includes(st)
      ) {
        return false;
      }
      if (viewTab === "submitted" && st !== "Submitted") return false;
      if (viewTab === "approved" && !["Approved", "Locked"].includes(st)) {
        return false;
      }
      if (
        viewTab === "previous" &&
        !["Completed", "Locked"].includes(exam.status)
      ) {
        return false;
      }

      return (
        (!examType || exam.examType === examType) &&
        (!respStatus || st === respStatus) &&
        (!classId || responsibility.classId === classId) &&
        (!subjectId || responsibility.subjectId === subjectId) &&
        (!q ||
          [exam.name, exam.examType, cls?.label, subject?.name]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()))
      );
    });
  }, [items, viewTab, examType, respStatus, classId, subjectId, q]);

  // Group filtered responsibilities under their parent examination
  const groupedExams = useMemo(() => {
    const groups = new Map();
    for (const item of filtered) {
      const existing = groups.get(item.exam.id);
      if (existing) {
        existing.responsibilities.push(item);
      } else {
        groups.set(item.exam.id, {
          exam: item.exam,
          responsibilities: [item],
        });
      }
    }
    return [...groups.values()];
  }, [filtered]);

  const stats = [
    [ClipboardCheck, "Assigned responsibilities", items.length, "blue"],
    [FileSpreadsheet, "Pending marks entry", pendingCount, "amber"],
    [Clock3, "Draft / returned", draftCount, "violet"],
    [Send, "Submitted for review", submittedCount, "teal"],
    [Award, "Approved / locked", approvedCount, "green"],
  ];

  return (
    <>
      <PageHeader
        title="Examinations & marks"
        subtitle="Enter and submit marks for examinations assigned to your classes and subjects."
      >
        <StatusBadge tone="neutral">
          <LockKeyhole size={12} /> Admin-Assigned Only
        </StatusBadge>
      </PageHeader>

      <div className="stats-grid exam-stats-5">
        {stats.map(([Icon, label, value, tone]) => (
          <StatCard
            key={label}
            icon={Icon}
            label={label}
            value={value}
            tone={tone}
          />
        ))}
      </div>

      <Tabs items={VIEW_TABS} value={viewTab} onChange={setViewTab} />

      <div className="filters">
        <SearchBar
          placeholder="Search examinations, classes or subjects"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Exam type"
          value={examType}
          onChange={setExamType}
          options={[["", "All exam types"], ...examSettings.examTypes]}
        />
        <FilterDropdown
          label="Submission status"
          value={respStatus}
          onChange={setRespStatus}
          options={[["", "All statuses"], ...RESPONSIBILITY_STATUSES]}
        />
        <FilterDropdown
          label="Filter class"
          value={classId}
          onChange={setClassId}
          options={[
            ["", "All classes"],
            ...db.classes.map((c) => [c.id, classInfo(db, c.id).label]),
          ]}
        />
        <FilterDropdown
          label="Filter subject"
          value={subjectId}
          onChange={setSubjectId}
          options={[
            ["", "All subjects"],
            ...db.subjects.map((s) => [s.id, s.name]),
          ]}
        />
      </div>

      {groupedExams.length ? (
        <div className="teacher-exam-groups">
          {groupedExams.map(({ exam, responsibilities }) => (
            <section className="teacher-exam-group" key={exam.id}>
              <header className="teacher-exam-group-head">
                <div>
                  <h2>{exam.name}</h2>
                  <small className="muted">
                    {exam.examType} · Exam dates{" "}
                    {displayDate(exam.startDate || exam.examDate)}
                    {exam.endDate && exam.endDate !== exam.startDate
                      ? ` – ${displayDate(exam.endDate)}`
                      : ""}
                  </small>
                </div>
                <div className="actions">
                  <StatusBadge>{exam.status}</StatusBadge>
                  {exam.resultStatus &&
                    exam.resultStatus !== "Not Generated" && (
                      <StatusBadge tone="teal">
                        Results: {exam.resultStatus}
                      </StatusBadge>
                    )}
                </div>
              </header>

              <div className="cards">
                {responsibilities.map(
                  ({
                    id,
                    responsibility,
                    exam: itemExam,
                    classInfo: cls,
                    subject,
                    summary,
                    editable,
                  }) => (
                    <article className="class-card" key={id}>
                      <div className="actions between">
                        <StatusBadge>{responsibility.status}</StatusBadge>
                        {summary.isOverdue && (
                          <StatusBadge tone="red">
                            <AlertTriangle size={11} /> Overdue
                          </StatusBadge>
                        )}
                      </div>
                      <h3>
                        <Link to={`/teacher/examinations/${id}`}>
                          {cls?.label} · {subject?.name}
                        </Link>
                      </h3>
                      <div className="assignment-dates">
                        <small>
                          Max / Pass{" "}
                          <b>
                            {itemExam.maxMarks} / {itemExam.passingMarks}
                          </b>
                        </small>
                        <small>
                          Students <b>{summary.totalStudents}</b>
                        </small>
                        <small>
                          Deadline <b>{displayDate(itemExam.marksEntryDeadline)}</b>
                        </small>
                      </div>
                      <div className="actions between">
                        <small>
                          Marks entered: {summary.enteredCount} /{" "}
                          {summary.totalStudents}
                        </small>
                        <b>{summary.completionPercentage}%</b>
                      </div>
                      <ProgressBar value={summary.completionPercentage} />
                      {responsibility.status === "Returned for Correction" &&
                        responsibility.reviewRemarks && (
                          <small className="error">
                            Returned: {responsibility.reviewRemarks}
                          </small>
                        )}
                      {responsibility.status === "Approved" && (
                        <small className="muted">
                          <CheckCircle2 size={12} /> Verified & approved by
                          Administration
                        </small>
                      )}
                      <div className="actions">
                        <Link className="btn" to={`/teacher/examinations/${id}`}>
                          Details
                        </Link>
                        <Link
                          className="btn primary"
                          to={`/teacher/examinations/${id}/marks`}
                        >
                          {editable ? "Enter marks" : "View marks"}
                        </Link>
                      </div>
                    </article>
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyState
            title="No assigned examinations match"
            detail="Examinations assigned by the Super Admin will appear here once published."
          />
        </Panel>
      )}
    </>
  );
}
