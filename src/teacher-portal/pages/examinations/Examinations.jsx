import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  CalendarClock,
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
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { examinationService } from "../../services/examinationService.js";

const EXAM_TYPES = [
  "Unit Test",
  "Periodic Assessment",
  "Half-Yearly Examination",
  "Annual Examination",
  "Pre-Board Examination",
  "Practical Examination",
  "Internal Assessment",
];

export default function Examinations() {
  const { db } = useTeacherPortal();
  const [q, setQ] = useState("");
  const [examType, setExamType] = useState("");
  const [status, setStatus] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const items = examinationService.listAssigned(db);
  const dToday = today();

  const upcomingCount = items.filter((i) => i.exam.status === "Upcoming").length;
  const ongoingCount = items.filter((i) => i.exam.status === "Ongoing").length;
  const completedCount = items.filter(
    (i) => i.exam.status === "Completed",
  ).length;
  const pendingMarksCount = items.filter(
    (i) => !i.submission || i.submission.status === "Draft",
  ).length;
  const submittedCount = items.filter((i) =>
    ["Submitted", "Under Review"].includes(i.submission?.status),
  ).length;
  const correctionCount = items.filter(
    (i) => i.submission?.status === "Correction Requested",
  ).length;
  const approvedCount = items.filter(
    (i) => i.submission?.status === "Approved",
  ).length;
  const upcomingDeadlines = items.filter(
    (i) =>
      i.exam.marksEntryDeadline >= dToday &&
      (!i.submission ||
        ["Draft", "Correction Requested"].includes(i.submission.status)),
  ).length;

  const filtered = items.filter(({ exam, classInfo: cls }) => {
    return (
      (!examType || exam.examType === examType) &&
      (!status || exam.status === status) &&
      (!classId || exam.classId === classId) &&
      (!subjectId || exam.subjectId === subjectId) &&
      (!q ||
        [exam.name, exam.examType, cls?.label, cls?.subject?.name]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()))
    );
  });

  const stats = [
    [Clock3, "Upcoming exams", upcomingCount, "blue"],
    [ClipboardCheck, "Ongoing exams", ongoingCount, "violet"],
    [CheckCircle2, "Completed exams", completedCount, "teal"],
    [FileSpreadsheet, "Pending marks entry", pendingMarksCount, "amber"],
    [Send, "Submitted / review", submittedCount, "blue"],
    [AlertTriangle, "Correction needed", correctionCount, "rose"],
    [Award, "Approved marks", approvedCount, "green"],
    [CalendarClock, "Open deadlines", upcomingDeadlines, "amber"],
  ];

  return (
    <>
      <PageHeader
        title="Examinations & marks"
        subtitle="Manage marks entry and verification for your assigned classes and subjects."
      >
        <StatusBadge tone="neutral">
          <LockKeyhole size={12} /> Teacher View
        </StatusBadge>
      </PageHeader>

      <div className="stats-grid phase2-stats-4">
        {stats.map(([Icon, label, value, tone]) => (
          <StatCard key={label} icon={Icon} label={label} value={value} tone={tone} />
        ))}
      </div>

      <div className="filters">
        <SearchBar
          placeholder="Search examinations or subjects"
          value={q}
          onChange={setQ}
        />
        <FilterDropdown
          label="Exam type"
          value={examType}
          onChange={setExamType}
          options={[["", "All exam types"], ...EXAM_TYPES]}
        />
        <FilterDropdown
          label="Exam status"
          value={status}
          onChange={setStatus}
          options={[["", "All statuses"], "Upcoming", "Ongoing", "Completed"]}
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

      {filtered.length ? (
        <div className="cards">
          {filtered.map(({ exam, classInfo: cls, submission, summary }) => {
            const subStatus = submission?.status || "Draft";
            const editable = ["Draft", "Correction Requested"].includes(subStatus);
            return (
              <article className="class-card" key={exam.id}>
                <div className="actions between">
                  <StatusBadge>{exam.status}</StatusBadge>
                  <StatusBadge>{subStatus}</StatusBadge>
                </div>
                <h2>
                  <Link to={`/teacher/examinations/${exam.id}`}>
                    {exam.name}
                  </Link>
                </h2>
                <p>
                  {cls?.label} · {exam.examType}
                </p>
                <div className="assignment-dates">
                  <small>
                    Exam date <b>{displayDate(exam.examDate)}</b>
                  </small>
                  <small>
                    Marks due <b>{displayDate(exam.marksEntryDeadline)}</b>
                  </small>
                  <small>
                    Max marks <b>{exam.maxMarks}</b>
                  </small>
                </div>
                <div className="actions between">
                  <small>
                    Marks entered: {summary.enteredCount} / {summary.totalStudents}
                  </small>
                  <b>{summary.completionPercentage}%</b>
                </div>
                <ProgressBar value={summary.completionPercentage} />
                {subStatus === "Correction Requested" && submission?.feedback && (
                  <small className="error">{submission.feedback}</small>
                )}
                <div className="actions">
                  <Link
                    className="btn"
                    to={`/teacher/examinations/${exam.id}`}
                  >
                    Details
                  </Link>
                  <Link
                    className="btn primary"
                    to={`/teacher/examinations/${exam.id}/marks`}
                  >
                    {editable ? "Enter marks" : "View marks"}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Panel>
          <EmptyState
            title="No matching examinations"
            detail="Adjust filters to view your assigned examination schedules."
          />
        </Panel>
      )}
    </>
  );
}
