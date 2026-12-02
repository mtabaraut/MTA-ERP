import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Pencil, Plus, Users } from "lucide-react";
import {
  Button,
  DatePicker,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  SelectInput,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import { getAuthorisedGuardians } from "../../services/communicationService.js";
import { meetingService } from "../../services/meetingService.js";

export default function Meetings() {
  const { db, run } = useTeacherPortal();
  const guardians = getAuthorisedGuardians(db);
  const meetings = [...(db.parentTeacherMeetings || [])].sort((a, b) =>
    b.meetingDate.localeCompare(a.meetingDate),
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    studentId: guardians[0]?.studentId || "",
    title: "",
    meetingDate: today(),
    startTime: "10:00",
    endTime: "10:20",
    location: "Room 201",
    discussionTopics: "",
  });
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Link className="text-btn" to="/teacher/communication">
        Back to parent communication
      </Link>

      <PageHeader
        title="Parent-teacher meetings"
        subtitle="Schedule PTMs, record discussion notes and track follow-up dates."
      >
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => setCreateOpen(true)}
        >
          Schedule PTM
        </Button>
      </PageHeader>

      <div className="cards">
        {meetings.length ? (
          meetings.map((m) => {
            const stu = db.students.find((s) => s.id === m.studentId);
            const cls = classInfo(db, m.classId);
            return (
              <article className="class-card" key={m.id}>
                <div className="actions between">
                  <span className="glyph teal">
                    <Users size={19} />
                  </span>
                  <StatusBadge>{m.status}</StatusBadge>
                </div>
                <h2>{m.title}</h2>
                <p>
                  {m.guardianName} · {stu?.name} ({cls?.label})
                </p>
                <div className="assignment-dates">
                  <small>
                    Date <b>{displayDate(m.meetingDate)}</b>
                  </small>
                  <small>
                    Time{" "}
                    <b>
                      {m.startTime}–{m.endTime}
                    </b>
                  </small>
                  {m.followUpDate && (
                    <small>
                      Follow-up <b>{displayDate(m.followUpDate)}</b>
                    </small>
                  )}
                </div>
                <small className="muted">
                  <strong>Topics:</strong> {m.discussionTopics || "—"}
                </small>
                {m.meetingNotes && (
                  <small>
                    <strong>Notes:</strong> {m.meetingNotes}
                  </small>
                )}
                {m.actionItems && (
                  <small>
                    <strong>Actions:</strong> {m.actionItems}
                  </small>
                )}
                <Button
                  icon={Pencil}
                  onClick={() =>
                    setEditing({
                      ...m,
                      discussionTopics: m.discussionTopics || "",
                      meetingNotes: m.meetingNotes || "",
                      actionItems: m.actionItems || "",
                      followUpDate: m.followUpDate || "",
                    })
                  }
                >
                  Record / edit notes
                </Button>
              </article>
            );
          })
        ) : (
          <Panel>
            <EmptyState
              title="No PTM records"
              detail="Schedule a meeting with an authorised parent/guardian."
            />
          </Panel>
        )}
      </div>

      {createOpen && (
        <Modal
          title="Schedule parent-teacher meeting"
          onClose={() => setCreateOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  meetingService.createMeeting(createForm),
                  "PTM scheduled and synced with calendar",
                )
              ) {
                setCreateOpen(false);
                setCreateForm((f) => ({
                  ...f,
                  title: "",
                  discussionTopics: "",
                }));
              }
              setBusy(false);
            }}
          >
            <Field label="Student & guardian">
              <SelectInput
                label="Student & guardian"
                value={createForm.studentId}
                onChange={(v) =>
                  setCreateForm((f) => ({ ...f, studentId: v }))
                }
                options={guardians.map((g) => [
                  g.studentId,
                  `${g.student.name} (${g.classInfo.label}) — ${g.guardianName}`,
                ])}
              />
            </Field>
            <Field label="Meeting title">
              <input
                required
                value={createForm.title}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="e.g. Pre-exam progress review"
              />
            </Field>
            <DatePicker
              label="Meeting date"
              required
              value={createForm.meetingDate}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, meetingDate: e.target.value }))
              }
            />
            <div className="form-grid">
              <Field label="Start time">
                <input
                  type="time"
                  value={createForm.startTime}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, startTime: e.target.value }))
                  }
                />
              </Field>
              <Field label="End time">
                <input
                  type="time"
                  value={createForm.endTime}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, endTime: e.target.value }))
                  }
                />
              </Field>
            </div>
            <Field label="Location">
              <input
                value={createForm.location}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, location: e.target.value }))
                }
              />
            </Field>
            <Field label="Discussion topics">
              <textarea
                rows="3"
                value={createForm.discussionTopics}
                onChange={(e) =>
                  setCreateForm((f) => ({
                    ...f,
                    discussionTopics: e.target.value,
                  }))
                }
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Schedule meeting
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal
          title={`PTM Notes · ${editing.guardianName}`}
          onClose={() => setEditing(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  meetingService.updateMeetingNotes(editing.id, editing),
                  "PTM notes updated",
                )
              ) {
                setEditing(null);
              }
              setBusy(false);
            }}
          >
            <Field label="Meeting status">
              <SelectInput
                label="Meeting status"
                value={editing.status}
                onChange={(v) => setEditing((f) => ({ ...f, status: v }))}
                options={["Scheduled", "Completed"]}
              />
            </Field>
            <Field label="Discussion topics">
              <textarea
                rows="2"
                value={editing.discussionTopics}
                onChange={(e) =>
                  setEditing((f) => ({
                    ...f,
                    discussionTopics: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Meeting notes">
              <textarea
                rows="3"
                value={editing.meetingNotes}
                onChange={(e) =>
                  setEditing((f) => ({ ...f, meetingNotes: e.target.value }))
                }
                placeholder="Key points discussed with parent/guardian."
              />
            </Field>
            <Field label="Agreed action items">
              <textarea
                rows="2"
                value={editing.actionItems}
                onChange={(e) =>
                  setEditing((f) => ({ ...f, actionItems: e.target.value }))
                }
              />
            </Field>
            <DatePicker
              label="Follow-up date (syncs to calendar)"
              value={editing.followUpDate}
              onChange={(e) =>
                setEditing((f) => ({ ...f, followUpDate: e.target.value }))
              }
            />
            <div className="actions end">
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Save meeting notes
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export { CalendarDays };
