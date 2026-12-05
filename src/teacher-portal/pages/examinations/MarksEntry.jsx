import { Link, useParams } from "react-router-dom";
import { AlertTriangle, LockKeyhole } from "lucide-react";
import {
  EmptyState,
  PageHeader,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useAuth } from "../../../shared/context/AuthContext.jsx";
import { MarksEntryRegister } from "../../../shared/components/MarksEntryRegister.jsx";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { examinationService } from "../../services/examinationService.js";
import { marksService } from "../../services/marksService.js";

export default function MarksEntry() {
  const { db, run, notify } = useTeacherPortal();
  const { session } = useAuth();
  const preview = session?.mode === "Preview";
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

  const {
    id,
    exam,
    examSubject,
    responsibility,
    classInfo: cls,
    subject,
    components,
    scheme,
    roster,
    marks,
    summary,
    editable,
  } = bundle;

  const locked = preview || !editable;
  const draftStorageKey = `mta.marks.draft.${db.teacherId}.${id}`;
  const adminEditedMarks = marks.filter(
    (m) => m.lastModifiedByRole === "admin",
  );

  return (
    <>
      <Link className="text-btn" to={`/teacher/examinations/${id}`}>
        Back to examination
      </Link>

      <PageHeader
        title={`Marks entry · ${exam.name}`}
        subtitle={`${cls?.label} · ${subject?.name || ""} · Max ${exam.maxMarks} · Pass ${exam.passingMarks} · Due ${displayDate(exam.marksEntryDeadline)}`}
      >
        <StatusBadge>{responsibility.status}</StatusBadge>
        {summary.isOverdue && (
          <StatusBadge tone="red">
            <AlertTriangle size={12} /> Overdue
          </StatusBadge>
        )}
      </PageHeader>

      {locked && (
        <div className="callout actions between">
          <span>
            <LockKeyhole size={16} /> Marks register is{" "}
            <strong>{responsibility.status}</strong> · read-only.
            {preview
              ? " Preview mode does not allow edits."
              : " Teachers cannot modify submitted, approved, or locked marks."}
          </span>
          <StatusBadge>{responsibility.status}</StatusBadge>
        </div>
      )}

      {responsibility.status === "Returned for Correction" &&
        responsibility.reviewRemarks && (
          <div className="callout">
            <strong>Administration requested correction:</strong>{" "}
            {responsibility.reviewRemarks}
          </div>
        )}

      {adminEditedMarks.length > 0 && (
        <div className="callout">
          <strong>Administrative update recorded:</strong>{" "}
          {adminEditedMarks.length} student mark record(s) were entered or
          corrected by Super Admin.
        </div>
      )}

      <MarksEntryRegister
        exam={exam}
        examSubject={examSubject}
        responsibility={responsibility}
        components={components}
        scheme={scheme}
        roster={roster}
        existingMarks={marks}
        locked={locked}
        isAdmin={false}
        draftStorageKey={draftStorageKey}
        onNotify={notify}
        onSaveDraft={(entries) =>
          run(marksService.saveDraft(id, entries), "Marks draft saved")
        }
        onSubmit={(entries) =>
          run(
            marksService.submit(id, entries),
            "Marks submitted for verification",
          )
        }
        onRequestCorrection={(payload) =>
          run(
            marksService.requestCorrection(id, payload),
            "Correction request submitted",
          )
        }
      />
    </>
  );
}
