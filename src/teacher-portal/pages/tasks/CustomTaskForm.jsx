import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ClipboardPlus, Save } from "lucide-react";
import {
  Button,
  DatePicker,
  EmptyState,
  Field,
  FilesList,
  FileUpload,
  FormInput,
  PageHeader,
  Panel,
  SelectInput,
} from "../../../shared/components/ui/index.jsx";
import { dayOffset } from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import {
  CUSTOM_TASK_CATEGORIES,
  TASK_PRIORITIES,
  taskService,
} from "../../services/taskService.js";

export default function CustomTaskForm() {
  const { db, run, notify } = useTeacherPortal();
  const { taskId } = useParams();
  const navigate = useNavigate();

  const existing = taskId
    ? (db.tasks || []).find((t) => t.id === taskId)
    : null;

  const [form, setForm] = useState(() =>
    existing
      ? {
          title: existing.title || "",
          department: existing.department || CUSTOM_TASK_CATEGORIES[0],
          priority: existing.priority || "Medium",
          deadline: existing.deadline || dayOffset(3),
          classId: existing.classId || "",
          description: existing.description || "",
          completionRequirements: existing.completionRequirements || "",
          attachments: existing.attachments || [],
        }
      : {
          title: "",
          department: CUSTOM_TASK_CATEGORIES[0],
          priority: "Medium",
          deadline: dayOffset(3),
          classId: "",
          description: "",
          completionRequirements: "",
          attachments: [],
        },
  );
  const [busy, setBusy] = useState(false);

  if (taskId && (!existing || !existing.isCustom)) {
    return (
      <>
        <Link className="text-btn" to="/teacher/tasks">
          Back to tasks
        </Link>
        <EmptyState
          title="Custom task unavailable"
          detail={
            existing
              ? "Management-assigned tasks cannot be edited here."
              : "Choose another task from My tasks & responsibilities."
          }
        />
      </>
    );
  }

  if (existing && existing.status === "Completed") {
    return (
      <>
        <Link className="text-btn" to={`/teacher/tasks/${existing.id}`}>
          Back to task details
        </Link>
        <EmptyState
          title="Task is completed"
          detail="Reopen the custom task from its detail page before editing."
        />
      </>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    const ok = existing
      ? await run(
          taskService.updateCustomTask(existing.id, form),
          "Custom task updated",
        )
      : await run(taskService.createCustomTask(form), "Custom task created");
    setBusy(false);
    if (ok) {
      navigate(existing ? `/teacher/tasks/${existing.id}` : "/teacher/tasks");
    }
  }

  return (
    <>
      <Link
        className="text-btn"
        to={existing ? `/teacher/tasks/${existing.id}` : "/teacher/tasks"}
      >
        {existing ? "Back to task details" : "Back to my tasks"}
      </Link>

      <PageHeader
        title={existing ? "Edit custom task" : "Create custom task"}
        subtitle="Track personal classroom prep, student follow-ups and academic reminders alongside assigned responsibilities."
      />

      <Panel
        title={existing ? "Custom task details" : "New custom task"}
        icon={ClipboardPlus}
      >
        <form className="padded form-grid" onSubmit={handleSubmit}>
          <FormInput
            wide
            label="Task title"
            required
            placeholder="e.g. Prepare Class IX Optics worksheet"
            value={form.title}
            onChange={(e) =>
              setForm((f) => ({ ...f, title: e.target.value }))
            }
          />
          <Field label="Category">
            <SelectInput
              label="Category"
              value={form.department}
              onChange={(v) => setForm((f) => ({ ...f, department: v }))}
              options={CUSTOM_TASK_CATEGORIES}
            />
          </Field>
          <Field label="Priority">
            <SelectInput
              label="Priority"
              value={form.priority}
              onChange={(v) => setForm((f) => ({ ...f, priority: v }))}
              options={TASK_PRIORITIES}
            />
          </Field>
          <DatePicker
            label="Deadline"
            required
            value={form.deadline}
            onChange={(e) =>
              setForm((f) => ({ ...f, deadline: e.target.value }))
            }
          />
          <Field label="Related class (optional)">
            <SelectInput
              label="Related class (optional)"
              value={form.classId}
              onChange={(v) => setForm((f) => ({ ...f, classId: v }))}
              options={[
                ["", "Personal / All classes"],
                ...db.classes.map((c) => [c.id, classInfo(db, c.id).label]),
              ]}
            />
          </Field>
          <Field wide label="Description & notes">
            <textarea
              rows="3"
              placeholder="Outline what needs to be done, key steps, or follow-up reminders."
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
            />
          </Field>
          <FormInput
            wide
            label="Completion checklist / goal (optional)"
            placeholder="e.g. Print 32 copies and check answer key"
            value={form.completionRequirements}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                completionRequirements: e.target.value,
              }))
            }
          />
          <div className="span2">
            <FileUpload
              label="Reference attachments (optional)"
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
                  setForm((prev) => ({
                    ...prev,
                    attachments: [...(prev.attachments || []), ...files],
                  }));
                } catch (err) {
                  notify(err.message, true);
                }
              }}
            />
            <FilesList
              files={form.attachments}
              onRemove={(fid) =>
                setForm((prev) => ({
                  ...prev,
                  attachments: prev.attachments.filter((f) => f.id !== fid),
                }))
              }
            />
          </div>
          <div className="actions end span2">
            <Link
              className="btn"
              to={existing ? `/teacher/tasks/${existing.id}` : "/teacher/tasks"}
            >
              Cancel
            </Link>
            <Button type="submit" kind="primary" icon={Save} disabled={busy}>
              {existing ? "Save changes" : "Save custom task"}
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}
