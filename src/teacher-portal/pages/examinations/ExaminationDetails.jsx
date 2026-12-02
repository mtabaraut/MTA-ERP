import { Link, useParams } from "react-router-dom";
import {
  Award,
  BookOpen,
  CalendarDays,
  Clock3,
  FileSpreadsheet,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import {
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  ProgressBar,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { examinationService } from "../../services/examinationService.js";

export default function ExaminationDetails() {
  const { db } = useTeacherPortal();
  const { examId } = useParams();
  const bundle = examinationService.getById(db, examId);

  if (!bundle) {
    return (
      <>
        <Link className="text-btn" to="/teacher/examinations">
          All examinations
        </Link>
        <EmptyState
          title="Examination unavailable"
          detail="Choose an assigned examination from Examinations & marks."
        />
      </>
    );
  }

  const { exam, classInfo: cls, components, submission, scheme, summary } =
    bundle;
  const subStatus = submission?.status || "Draft";
  const editable = ["Draft", "Correction Requested"].includes(subStatus);
  const teacher = db.teachers[0];
  const session = db.academicSessions.find((s) => s.id === exam.sessionId);
  const corrections = (db.marksCorrectionRequests || []).filter(
    (r) => r.examId === exam.id,
  );

  return (
    <>
      <Link className="text-btn" to="/teacher/examinations">
        All examinations
      </Link>

      <PageHeader
        title={exam.name}
        subtitle={`${cls?.label} · ${cls?.subject?.name} · ${exam.examType}`}
      >
        <Link
          className="btn primary"
          to={`/teacher/examinations/${exam.id}/marks`}
        >
          <FileSpreadsheet size={16} />
          {editable ? "Open marks entry" : "View marks register"}
        </Link>
      </PageHeader>

      {submission?.feedback && (
        <div className="callout actions between">
          <span>
            <strong>Reviewer note:</strong> {submission.feedback}
          </span>
          <StatusBadge>{subStatus}</StatusBadge>
        </div>
      )}

      <div className="info-strip">
        <div>
          <CalendarDays size={18} />
          Exam: {displayDate(exam.examDate)}
        </div>
        <div>
          <Clock3 size={18} />
          Deadline: {displayDate(exam.marksEntryDeadline)}
        </div>
        <div>
          <BookOpen size={18} />
          Max marks: {exam.maxMarks}
        </div>
        <div>
          <UserRound size={18} />
          {teacher.name}
        </div>
        <div>
          <StatusBadge>{exam.status}</StatusBadge>
        </div>
        <div>
          <StatusBadge>{subStatus}</StatusBadge>
        </div>
      </div>

      <div className="dashboard-grid">
        <Panel title="Schedule & configuration" icon={LockKeyhole}>
          <dl className="details padded">
            <div>
              <dt>Academic session</dt>
              <dd>{session?.name || db.academicSessions[0].name}</dd>
            </div>
            <div>
              <dt>Class & section</dt>
              <dd>{cls?.label}</dd>
            </div>
            <div>
              <dt>Subject</dt>
              <dd>{cls?.subject?.name}</dd>
            </div>
            <div>
              <dt>Grading scheme</dt>
              <dd>
                {scheme.name} (Pass {scheme.passPercentage}%)
              </dd>
            </div>
            <div>
              <dt>Exemptions</dt>
              <dd>{exam.allowExempt ? "Configured (Allowed)" : "Not enabled"}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Marks entry progress" icon={FileSpreadsheet}>
          <div className="padded">
            <p>
              {summary.enteredCount} of {summary.totalStudents} students entered (
              {summary.completionPercentage}%)
            </p>
            <ProgressBar value={summary.completionPercentage} />
            <dl className="details">
              <div>
                <dt>Absent</dt>
                <dd>{summary.absentCount}</dd>
              </div>
              <div>
                <dt>Average score</dt>
                <dd>
                  {summary.averageMarks != null
                    ? `${summary.averageMarks} / ${exam.maxMarks} (${summary.averagePercentage}%)`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Highest / Lowest</dt>
                <dd>
                  {summary.highestMarks != null
                    ? `${summary.highestMarks} / ${summary.lowestMarks}`
                    : "—"}
                </dd>
              </div>
            </dl>
          </div>
        </Panel>

        <Panel title="Assessment components" icon={Award}>
          <DataTable headings={["Component", "Max marks", "Required"]}>
            {components.map((comp) => (
              <tr key={comp.id}>
                <td>
                  <b>{comp.name}</b>
                </td>
                <td data-label="Max marks">{comp.maxMarks}</td>
                <td data-label="Required">
                  {comp.required !== false ? "Yes" : "Optional"}
                </td>
              </tr>
            ))}
          </DataTable>
        </Panel>

        <Panel title="Grading rules" icon={Award}>
          <DataTable headings={["Grade", "Percentage range", "Descriptor"]}>
            {scheme.bands.map((b) => (
              <tr key={b.grade}>
                <td>
                  <StatusBadge tone="blue">{b.grade}</StatusBadge>
                </td>
                <td data-label="Range">
                  {b.min}% – {b.max}%
                </td>
                <td data-label="Descriptor">{b.label}</td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      </div>

      {corrections.length > 0 && (
        <Panel title="Marks correction requests" icon={Clock3}>
          {corrections.map((req) => {
            const stu = db.students.find((s) => s.id === req.studentId);
            return (
              <div className="mini-row" key={req.id}>
                <span>
                  <strong>
                    {stu?.name || req.studentId} · {req.proposedCorrection}
                  </strong>
                  <small>{req.reason}</small>
                </span>
                <StatusBadge>{req.status}</StatusBadge>
              </div>
            );
          })}
        </Panel>
      )}
    </>
  );
}
