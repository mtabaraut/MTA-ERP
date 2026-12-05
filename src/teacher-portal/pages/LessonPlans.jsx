import { useState } from "react";
import { usePortal } from "../context/TeacherPortalContext.jsx";
import {
  Button,
  Field,
  Panel,
  PageHeader,
  EmptyState,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { lessonPlanService } from "../services/lessonPlanService.js";
import { today } from "../../shared/utils/dates.js";
import { classInfo } from "../utils/records.js";
export default function LessonPlans() {
  const { db, run } = usePortal(),
    [edit, setEdit] = useState(null);
  async function submit(e) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)),
      id = edit.id;
    const ok = await run(
      lessonPlanService.submit(f, id),
      "Lesson plan submitted",
    );
    if (ok) setEdit(null);
  }
  return (
    <>
      <PageHeader
        title="Lesson plans"
        subtitle="Plan your lessons and review management feedback."
      >
        <Button
          kind="primary"
          disabled={!db.teacherAssignments.length}
          onClick={() => setEdit({})}
        >
          New lesson plan
        </Button>
      </PageHeader>
      {edit && (
        <Panel title="Lesson details">
          <form className="padded form-grid" onSubmit={submit}>
            <Field label="Lesson title">
              <input name="title" defaultValue={edit.title} required />
            </Field>
            <Field label="Teaching allocation">
              <select name="assignment" defaultValue={edit.assignment}>
                {db.teacherAssignments.map((a) => (
                  <option value={a.id} key={a.id}>
                    {classInfo(db, a.classId).label} ·{" "}
                    {db.subjects.find((s) => s.id === a.subjectId)?.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lesson date">
              <input
                type="date"
                name="date"
                defaultValue={edit.date || today()}
                required
              />
            </Field>
            <Field label="Objectives and lesson activities" wide>
              <textarea name="content" defaultValue={edit.content} required />
            </Field>
            <div className="actions">
              <Button type="submit" kind="primary">
                Submit for review
              </Button>
              <Button onClick={() => setEdit(null)}>Cancel</Button>
            </div>
          </form>
        </Panel>
      )}
      {db.lessonPlans.map((r) => (
        <Panel
          key={r.id}
          title={r.title}
          action={<StatusBadge>{r.status}</StatusBadge>}
        >
          <div className="padded">
            <small>
              {r.date} · {classInfo(db, r.classId)?.label}
            </small>
            <p>{r.content}</p>
            {r.feedback && <p>Management feedback · {r.feedback}</p>}
            {r.status === "Approved" && r.date <= today() && (
              <Button
                onClick={() =>
                  run(
                    lessonPlanService.conduct(r.id),
                    "Lesson marked as conducted",
                  )
                }
              >
                Mark conducted
              </Button>
            )}
            {["Draft", "Rejected", "Changes Requested"].includes(r.status) && (
              <Button onClick={() => setEdit(r)}>Revise plan</Button>
            )}
          </div>
        </Panel>
      ))}
      {!db.lessonPlans.length && (
        <EmptyState
          title="No lesson plans yet"
          detail={
            db.teacherAssignments.length
              ? "Create a plan for one of your assigned classes."
              : "Your teaching allocations will appear here."
          }
        />
      )}
    </>
  );
}
