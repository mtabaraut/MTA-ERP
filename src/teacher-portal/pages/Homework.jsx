import { useState } from "react";
import {
  Link,
  useSearchParams,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  Plus,
  NotebookPen,
  CalendarDays,
  Pencil,
  Archive,
  Trash2,
  Send,
  Save,
  Users,
  FileText,
} from "lucide-react";
import {
  PageHeader,
  Button,
  Panel,
  SearchBar,
  FilterDropdown,
  SelectInput,
  Field,
  FormInput,
  DatePicker,
  FileUpload,
  StatusBadge,
  ProgressBar,
  EmptyState,
  DataTable,
  StudentAvatar,
  Modal,
  ConfirmDialog,
  FilesList,
} from "../../shared/components/ui/index.jsx";
import { today, dayOffset, displayDate } from "../../shared/utils/dates.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import {
  classInfo,
  roster,
  submitted,
  homeworkStatus,
  homeworkStatuses,
  hasPendingSubmissions,
} from "../utils/records.js";
import {
  homeworkService,
  uploadFiles,
} from "../services/homeworkService.js";
import { isCloudinaryConfigured } from "../../config/cloudinary/index.js";

export function AssignmentCard({ h, db }) {
  const c = classInfo(db, h.classId, h.subjectId),
    total = roster(db, h.classId).length,
    n = submitted(db, h.id);
  return (
    <article className="class-card assignment-card">
      <div className="actions between">
        <span className={"glyph " + c.subject.tone}>
          <NotebookPen size={20} />
        </span>
        <StatusBadge>{homeworkStatus(db, h)}</StatusBadge>
      </div>
      <h2>
        <Link to={"/teacher/homework/" + h.id}>{h.title}</Link>
      </h2>
      <p>
        {c.label} · {c.subject.name}
      </p>
      <div className="assignment-dates">
        <small>
          Assigned <b>{displayDate(h.assigned)}</b>
        </small>
        <small>
          Deadline <b>{displayDate(h.due)}</b>
        </small>
      </div>
      <div className="actions between">
        <small>Submissions</small>
        <b>
          {n} / {total}
        </b>
      </div>
      <ProgressBar value={Math.round((n * 100) / total)} />
      <div className="actions">
        <Link className="btn" to={"/teacher/homework/" + h.id}>
          View details
        </Link>
        {h.state !== "Archived" && (
          <Link className="text-btn" to={"/teacher/homework/" + h.id + "/edit"}>
            <Pencil size={14} />
            Edit
          </Link>
        )}
      </div>
    </article>
  );
}

export default function Homework() {
  const { db } = useTeacherPortal(),
    [params] = useSearchParams(),
    [q, setQ] = useState(""),
    [c, setC] = useState(""),
    [s, setS] = useState(""),
    [status, setStatus] = useState(params.get("status") || ""),
    [deadline, setDeadline] = useState("");
  const results = db.homework.filter(
    (h) =>
      h.title.toLowerCase().includes(q.toLowerCase()) &&
      (!c || h.classId === c) &&
      (!s || h.subjectId === s) &&
      (!status ||
        (status === "pending"
          ? hasPendingSubmissions(db, h)
          : homeworkStatus(db, h) === status)) &&
      (!deadline || h.due === deadline),
  );
  return (
    <>
      <PageHeader
        title="Homework & assignments"
        subtitle="Prepare classwork, publish assignments and track submissions."
      >
        <Link className="btn primary" to="/teacher/homework/create">
          <Plus size={17} />
          Create homework
        </Link>
      </PageHeader>
      <div className="filters">
        <SearchBar placeholder="Search homework" value={q} onChange={setQ} />
        <FilterDropdown
          label="Filter class"
          value={c}
          onChange={setC}
          options={[
            ["", "All classes"],
            ...db.classes.map((x) => [x.id, classInfo(db, x.id).label]),
          ]}
        />
        <FilterDropdown
          label="Filter subject"
          value={s}
          onChange={setS}
          options={[
            ["", "All subjects"],
            ...db.subjects.map((x) => [x.id, x.name]),
          ]}
        />
        <FilterDropdown
          label="Filter status"
          value={status}
          onChange={setStatus}
          options={[
            ["", "All statuses"],
            ["pending", "Pending submissions"],
            ...homeworkStatuses,
          ]}
        />
        <DatePicker
          label="Due on"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </div>
      {results.length ? (
        <div className="cards">
          {results.map((h) => (
            <AssignmentCard key={h.id} h={h} db={db} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No matching homework"
          detail="Adjust the filters or create a new assignment."
        />
      )}
    </>
  );
}

export function HomeworkForm() {
  const { db, run, notify } = useTeacherPortal(),
    { id } = useParams(),
    old = db.homework.find((h) => h.id === id),
    go = useNavigate();
  const [form, setForm] = useState(() =>
      old
        ? { ...old }
        : {
            title: "",
            classId: db.classes[0]?.id,
            subjectId: classInfo(db, db.classes[0]?.id)?.subject?.id,
            description: "",
            instructions: "",
            assigned: today(),
            due: dayOffset(7),
            maxMarks: "",
            attachments: [],
          },
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const field = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  if (!db.classes.length) return <><PageHeader title="Create homework"/><EmptyState title="No assigned classes" detail="Homework becomes available when a class and subject are allocated." /></>;
  if (id && (!old || old.state === "Archived"))
    return (
      <EmptyState
        title="Assignment unavailable for editing"
        detail="Open the homework list to choose an editable assignment."
      />
    );
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const state = e.nativeEvent.submitter?.value || "Published";
    if (
      await run(
        homeworkService.save(form, state),
        state === "Draft" ? "Draft saved" : "Homework published",
      )
    )
      go(id ? "/teacher/homework/" + id : "/teacher/homework");
    setBusy(false);
  }
  return (
    <>
      <Link
        to={id ? "/teacher/homework/" + id : "/teacher/homework"}
        className="text-btn"
      >
        Back to homework
      </Link>
      <PageHeader
        title={id ? "Edit homework" : "Create homework"}
        subtitle="Set the task, deadline and submission instructions."
      />
      <Panel title="Assignment details" icon={NotebookPen}>
        <form className="form-grid padded" onSubmit={save}>
          <Field wide label="Assignment title">
            <input
              required
              maxLength={140}
              value={form.title}
              onChange={(e) => field("title", e.target.value)}
              placeholder="e.g. Linear equations practice"
            />
          </Field>
          <Field label="Class and section">
            <SelectInput
              label="Class and section"
              disabled={old?.state === "Published"}
              value={form.classId}
              onChange={(classId) =>
                setForm((f) => ({
                  ...f,
                  classId,
                  subjectId: classInfo(db, classId).subject.id,
                }))
              }
              options={db.classes.map((c) => [c.id, classInfo(db, c.id).label])}
            />
          </Field>
          <Field label="Assigned subject">
            <SelectInput
              label="Assigned subject"
              value={form.subjectId}
              onChange={(v) => field("subjectId", v)}
              options={[
                ...db.teacherAssignments.filter(a=>a.classId===form.classId).map(a=>[a.subjectId, db.subjects.find(s=>s.id===a.subjectId)?.name]),
              ]}
            />
          </Field>
          {[
            ["description", "Description"],
            ["instructions", "Instructions"],
          ].map(([key, label]) => (
            <Field key={key} wide label={label}>
              <textarea
                required
                rows="3"
                value={form[key]}
                onChange={(e) => field(key, e.target.value)}
              />
            </Field>
          ))}
          <DatePicker
            label="Assigned date"
            required
            value={form.assigned}
            onChange={(e) => field("assigned", e.target.value)}
          />
          <DatePicker
            label="Submission deadline"
            required
            min={form.assigned}
            value={form.due}
            onChange={(e) => field("due", e.target.value)}
          />
          <FormInput
            label="Maximum marks (optional)"
            type="number"
            min="0.01"
            step="any"
            value={form.maxMarks}
            onChange={(e) => field("maxMarks", e.target.value)}
          />
          <div className="span2">
            <FileUpload
              label="Attachments"
              multiple
              disabled={busy}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.odt"
              onChange={async (e) => {
                const selected = Array.from(e.target.files || []);
                e.target.value = "";
                if (!selected.length) return;
                setBusy(true);
                try {
                  const files = await uploadFiles(selected, {
                    folder: "mta-erp/homework",
                  });
                  field("attachments", [...form.attachments, ...files]);
                  setError("");
                } catch (err) {
                  setError(err.message);
                  notify(err.message, true);
                } finally {
                  setBusy(false);
                }
              }}
            />
            <small>
              PDF, image or document · Up to 5 MB each.{" "}
              {isCloudinaryConfigured()
                ? "Uploads are stored in Cloudinary."
                : "File names persist locally. Configure Cloudinary in .env.local for permanent uploads."}
            </small>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <FilesList
              files={form.attachments}
              onRemove={(fid) =>
                field(
                  "attachments",
                  form.attachments.filter((f) => f.id !== fid),
                )
              }
            />
          </div>
          <div className="actions end span2">
            {old?.state !== "Published" && (
              <Button type="submit" value="Draft" icon={Save} disabled={busy}>
                Save draft
              </Button>
            )}
            <Button
              type="submit"
              value="Published"
              icon={Send}
              kind="primary"
              disabled={busy}
            >
              {old?.state === "Published" ? "Save changes" : "Publish homework"}
            </Button>
          </div>
        </form>
      </Panel>
    </>
  );
}

export function HomeworkDetails() {
  const { db, run } = useTeacherPortal(),
    { id } = useParams(),
    h = db.homework.find((h) => h.id === id),
    go = useNavigate(),
    [dialog, setDialog] = useState(""),
    [selected, setSelected] = useState(null),
    [q, setQ] = useState(""),
    [busy, setBusy] = useState(false);
  if (!h)
    return (
      <EmptyState
        title="Assignment unavailable"
        detail="Choose another assignment from Homework."
      />
    );
  const c = classInfo(db, h.classId, h.subjectId),
    people = roster(db, h.classId),
    results = people.filter((s) =>
      s.name.toLowerCase().includes(q.toLowerCase()),
    ),
    n = submitted(db, id);
  return (
    <>
      <Link to="/teacher/homework" className="text-btn">
        All homework
      </Link>
      <PageHeader title={h.title} subtitle={c.label + " · " + c.subject.name}>
        {h.state !== "Archived" && (
          <>
            <Link className="btn" to={"/teacher/homework/" + id + "/edit"}>
              <Pencil size={16} />
              Edit homework
            </Link>
            <Button
              icon={h.state === "Draft" ? Trash2 : Archive}
              onClick={() => setDialog("remove")}
            >
              {h.state === "Draft" ? "Delete draft" : "Archive"}
            </Button>
            {h.state === "Draft" && (
              <Button
                kind="primary"
                icon={Send}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await run(
                    homeworkService.save(h, "Published"),
                    "Homework published",
                  );
                  setBusy(false);
                }}
              >
                Publish
              </Button>
            )}
          </>
        )}
      </PageHeader>
      <Panel
        title="Assignment information"
        icon={FileText}
        action={<StatusBadge>{homeworkStatus(db, h)}</StatusBadge>}
      >
        <div className="padded prose">
          <div className="class-meta">
            <span>
              <CalendarDays size={15} />
              Assigned {displayDate(h.assigned)}
            </span>
            <span>Due {displayDate(h.due)}</span>
            {h.maxMarks && <span>{h.maxMarks} maximum marks</span>}
          </div>
          <h3>Description</h3>
          <p>{h.description}</p>
          <h3>Instructions</h3>
          <p>{h.instructions}</p>
          <h3>Attachments</h3>
          {h.attachments.length ? (
            <>
              <FilesList files={h.attachments} />
              <small>
                Previews are available in the browser session where files were
                selected.
              </small>
            </>
          ) : (
            <p>No files attached.</p>
          )}
        </div>
      </Panel>
      <Panel
        title="Student submissions"
        icon={Users}
        action={
          <StatusBadge tone="blue">
            {n} / {people.length}
          </StatusBadge>
        }
      >
        <div className="padded">
          <SearchBar
            placeholder="Search submissions by student"
            value={q}
            onChange={setQ}
          />
        </div>
        {results.length ? (
          <DataTable
            headings={["Student", "Status", "Teacher remarks", "Record"]}
          >
            {results.map((s) => {
              const record = db.homeworkSubmissions.find(
                (x) => x.homeworkId === id && x.studentId === s.id,
              );
              return (
                <tr key={s.id}>
                  <td>
                    <div className="student-name">
                      <StudentAvatar name={s.name} index={s.roll} />
                      <b>{s.name}</b>
                    </div>
                  </td>
                  <td data-label="Status">
                    <StatusBadge>
                      {record?.submitted ? "Submitted" : "Pending"}
                    </StatusBadge>
                  </td>
                  <td data-label="Remarks">{record?.remarks || "—"}</td>
                  <td>
                    {h.state === "Published" ? (
                      <button
                        className="text-btn"
                        onClick={() =>
                          setSelected({
                            student: s,
                            submitted: record?.submitted || false,
                            remarks: record?.remarks || "",
                          })
                        }
                      >
                        Update record
                      </button>
                    ) : (
                      <small>Read-only</small>
                    )}
                  </td>
                </tr>
              );
            })}
          </DataTable>
        ) : (
          <EmptyState />
        )}
      </Panel>
      {selected && (
        <Modal
          title={"Submission · " + selected.student.name}
          onClose={() => setSelected(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  homeworkService.track(
                    id,
                    selected.student.id,
                    selected.submitted,
                    selected.remarks,
                  ),
                  "Submission updated",
                )
              )
                setSelected(null);
              setBusy(false);
            }}
          >
            <Field label="Submission status">
              <SelectInput
                label="Submission status"
                value={selected.submitted ? "Submitted" : "Pending"}
                onChange={(v) =>
                  setSelected({ ...selected, submitted: v === "Submitted" })
                }
                options={["Pending", "Submitted"]}
              />
            </Field>
            <Field label="Teacher remarks">
              <textarea
                value={selected.remarks}
                onChange={(e) =>
                  setSelected({ ...selected, remarks: e.target.value })
                }
              />
            </Field>
            <Button type="submit" kind="primary" disabled={busy}>
              Save record
            </Button>
          </form>
        </Modal>
      )}
      {dialog === "remove" && (
        <ConfirmDialog
          title={
            h.state === "Draft" ? "Delete draft homework?" : "Archive homework?"
          }
          label={h.state === "Draft" ? "Delete draft" : "Archive homework"}
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={async () => {
            setBusy(true);
            if (
              await run(
                homeworkService.remove(id),
                h.state === "Draft" ? "Draft deleted" : "Assignment archived",
              )
            )
              go("/teacher/homework");
            setBusy(false);
          }}
        >
          <p>
            {h.state === "Draft"
              ? "This draft will be removed from the workspace."
              : "This assignment and its submissions will become read-only."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
