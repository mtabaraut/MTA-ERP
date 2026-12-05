import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  LockKeyhole,
  Pencil,
  Play,
  RotateCcw,
  Send,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FilesList,
  FileUpload,
  PageHeader,
  Panel,
  ProgressBar,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { isTaskOverdue, taskService } from "../../services/taskService.js";

export default function TaskDetails() {
  const { db, run, notify } = useTeacherPortal();
  const { taskId } = useParams();
  const navigate = useNavigate();
  const task = (db.tasks || []).find((t) => t.id === taskId);

  const [progress, setProgress] = useState(task?.progressPercent ?? 0);
  const [teacherRemarks, setTeacherRemarks] = useState(
    task?.teacherRemarks || "",
  );
  const [completionNotes, setCompletionNotes] = useState(
    task?.completionNotes || "",
  );
  const [evidence, setEvidence] = useState(task?.evidenceAttachments || []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!task) {
    return (
      <>
        <Link className="text-btn" to="/teacher/tasks">
          All tasks
        </Link>
        <EmptyState
          title="Task not found"
          detail="Choose an assigned task from My tasks & responsibilities."
        />
      </>
    );
  }

  const isCustom = Boolean(task.isCustom);
  const cls = task.classId ? classInfo(db, task.classId) : null;
  const overdue = isTaskOverdue(task, today());
  const editable = ["Pending", "In Progress", "Rejected"].includes(task.status);
  const reviews = (db.taskReviews || []).filter((r) => r.taskId === task.id);
  const timeline = (db.taskActivity || []).filter((a) => a.taskId === task.id);

  return (
    <>
      <Link className="text-btn" to="/teacher/tasks">
        All tasks
      </Link>

      <PageHeader
        title={task.title}
        subtitle={`${task.id.toUpperCase()} · ${task.department} · ${isCustom ? "Created" : "Assigned"} ${displayDate(task.assignedDate)}`}
      >
        {isCustom && <StatusBadge tone="violet">Custom</StatusBadge>}
        <StatusBadge>{task.priority}</StatusBadge>
        {overdue && <StatusBadge>Overdue</StatusBadge>}
        <StatusBadge>{task.status}</StatusBadge>
        {task.status === "Pending" && (
          <Button
            kind="primary"
            icon={Play}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await run(taskService.startTask(task.id), "Task started");
              if (ok) setProgress((p) => Math.max(15, p));
              setBusy(false);
            }}
          >
            Start task
          </Button>
        )}
        {isCustom && task.status !== "Completed" && (
          <Link className="btn" to={`/teacher/tasks/${task.id}/edit`}>
            <Pencil size={15} /> Edit
          </Link>
        )}
        {isCustom && task.status === "Completed" && (
          <Button
            icon={RotateCcw}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await run(
                taskService.reopenCustomTask(task.id),
                "Custom task reopened",
              );
              if (ok) setProgress(50);
              setBusy(false);
            }}
          >
            Reopen
          </Button>
        )}
        {isCustom && (
          <Button
            icon={Trash2}
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            Delete
          </Button>
        )}
      </PageHeader>

      <div className="callout actions between">
        <span>
          {isCustom ? (
            <>
              <UserRound size={16} /> Custom task created by you: you can edit
              details, mark it completed directly or delete it.
            </>
          ) : (
            <>
              <LockKeyhole size={16} /> Deadlines, priorities and approvals are
              controlled by management (simulated reviews shown below).
            </>
          )}
        </span>
        <span>Due {displayDate(task.deadline)}</span>
      </div>

      <div className="info-strip">
        <div>
          <UserRound size={18} />
          Assigned by: {task.assignedBy}
        </div>
        <div>
          <CalendarDays size={18} />
          Deadline: {displayDate(task.deadline)}
        </div>
        {cls && (
          <div>
            <ClipboardList size={18} />
            {cls.label} · {cls.subject.name}
          </div>
        )}
      </div>

      <div className="dashboard-grid">
        <Panel title="Task requirements & instructions" icon={ClipboardList}>
          <div className="padded prose">
            <h3>Description</h3>
            <p>{task.description}</p>
            <h3>Completion requirements</h3>
            <p>{task.completionRequirements || "—"}</p>
            <h3>Reference attachments</h3>
            {task.attachments?.length ? (
              <FilesList files={task.attachments} />
            ) : (
              <p>No reference attachments provided.</p>
            )}
            <div style={{ marginTop: "16px" }}>
              <div className="actions between">
                <small>Progress</small>
                <b>{task.progressPercent}%</b>
              </div>
              <ProgressBar value={task.progressPercent} />
            </div>
          </div>
        </Panel>

        <Panel
          title={
            editable
              ? isCustom
                ? "Update progress or complete task"
                : "Update progress & submit completion"
              : isCustom
                ? "Completed custom task notes"
                : "Submitted completion record"
          }
          icon={CheckCircle2}
        >
          {editable ? (
            <form
              className="padded form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                if (isCustom) {
                  const ok = await run(
                    taskService.completeCustomTask(task.id, {
                      completionNotes,
                      evidenceAttachments: evidence,
                    }),
                    "Custom task marked completed",
                  );
                  if (ok) setProgress(100);
                } else {
                  await run(
                    taskService.submitWork(task.id, {
                      completionNotes,
                      evidenceAttachments: evidence,
                    }),
                    "Task work submitted for review",
                  );
                }
                setBusy(false);
              }}
            >
              <Field wide label={`Progress (${progress}%)`}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                />
              </Field>
              <Field wide label="Teacher progress remarks">
                <textarea
                  rows="2"
                  value={teacherRemarks}
                  onChange={(e) => setTeacherRemarks(e.target.value)}
                  placeholder="Ongoing work notes or blocker details."
                />
              </Field>
              <Field
                wide
                label={
                  isCustom
                    ? "Completion notes (optional)"
                    : "Completion notes (required to submit)"
                }
              >
                <textarea
                  rows="3"
                  required={!isCustom}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Summarise completed work and verification details."
                />
              </Field>
              <div className="span2">
                <FileUpload
                  label="Completion evidence attachments"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.odt"
                  onChange={async (e) => {
                    const selected = Array.from(e.target.files || []);
                    e.target.value = "";
                    if (!selected.length) return;
                    try {
                      const files = await uploadFiles(selected, {
                        folder: "mta-erp/tasks",
                      });
                      setEvidence((prev) => [...prev, ...files]);
                    } catch (err) {
                      notify(err.message, true);
                    }
                  }}
                />
                <FilesList
                  files={evidence}
                  onRemove={(fid) =>
                    setEvidence((prev) => prev.filter((f) => f.id !== fid))
                  }
                />
              </div>
              <div className="actions end span2">
                <Button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await run(
                      taskService.updateProgress(task.id, {
                        progressPercent: progress,
                        teacherRemarks,
                        evidenceAttachments: evidence,
                      }),
                      "Task progress saved",
                    );
                    setBusy(false);
                  }}
                >
                  Save progress
                </Button>
                <Button
                  type="submit"
                  kind="primary"
                  icon={isCustom ? CheckCircle2 : Send}
                  disabled={busy}
                >
                  {isCustom
                    ? "Mark completed"
                    : task.status === "Rejected"
                      ? "Resubmit for review"
                      : "Submit for review"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="padded prose">
              <h3>Completion notes</h3>
              <p>{task.completionNotes || "Submitted."}</p>
              <h3>Evidence attachments</h3>
              {task.evidenceAttachments?.length ? (
                <FilesList files={task.evidenceAttachments} />
              ) : (
                <p>No evidence files attached.</p>
              )}
            </div>
          )}
        </Panel>

        {!isCustom && (
          <Panel title="Management review feedback" icon={LockKeyhole}>
            {reviews.length ? (
              reviews.map((rev) => (
                <article className="notice padded-notice" key={rev.id}>
                  <div className="actions between">
                    <small>{displayDate(rev.reviewedAt)}</small>
                    <StatusBadge>{rev.decision}</StatusBadge>
                  </div>
                  <h3>{rev.reviewedBy}</h3>
                  <p>{rev.remarks}</p>
                </article>
              ))
            ) : (
              <EmptyState
                title="No review feedback yet"
                detail="Coordinator or principal remarks appear here after review."
              />
            )}
          </Panel>
        )}

        <Panel title="Activity timeline" icon={Activity}>
          {timeline.length ? (
            timeline.map((act) => (
              <div className="mini-row" key={act.id}>
                <span>
                  <strong>{act.text}</strong>
                  <small>{displayDate(act.date)}</small>
                </span>
              </div>
            ))
          ) : (
            <EmptyState
              title="No timeline events"
              detail="Status updates will appear here."
            />
          )}
        </Panel>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete custom task?"
          label="Delete task"
          busy={busy}
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setBusy(true);
            const ok = await run(
              taskService.deleteCustomTask(task.id),
              "Custom task deleted",
            );
            setBusy(false);
            if (ok) navigate("/teacher/tasks");
          }}
        >
          <p>
            Remove <b>{task.title}</b> permanently from your tasks list and
            calendar?
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
