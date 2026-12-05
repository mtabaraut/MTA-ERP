import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  History,
  LockKeyhole,
  Paperclip,
  Pencil,
} from "lucide-react";
import {
  AccordionItem,
  Button,
  DatePicker,
  Drawer,
  EmptyState,
  Field,
  FilesList,
  FileUpload,
  Modal,
  PageHeader,
  ProgressBar,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { classInfo } from "../../utils/records.js";
import {
  computeSyllabusStats,
  topicIsDelayed,
} from "../../utils/syllabusUtils.js";
import { syllabusService } from "../../services/syllabusService.js";

const TOPIC_STATUSES = ["Not Started", "In Progress", "Completed"];

export default function SyllabusDetails() {
  const { db, run, notify } = useTeacherPortal();
  const { syllabusId } = useParams();
  const syllabus = (db.syllabi || []).find((s) => s.id === syllabusId);

  const [openChapterId, setOpenChapterId] = useState(() => {
    const firstPending = (db.syllabusChapters || []).find(
      (ch) => ch.syllabusId === syllabusId && ch.status !== "Completed",
    );
    return (
      firstPending?.id ||
      (db.syllabusChapters || []).find((ch) => ch.syllabusId === syllabusId)
        ?.id ||
      ""
    );
  });
  const [editingTopic, setEditingTopic] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!syllabus) {
    return (
      <>
        <Link className="text-btn" to="/teacher/syllabus">
          All syllabi
        </Link>
        <EmptyState
          title="Syllabus unavailable"
          detail="Choose an assigned subject syllabus from Syllabus tracking."
        />
      </>
    );
  }

  const cls = classInfo(db, syllabus.classId);
  const stats = computeSyllabusStats(db, syllabus);
  const history = (db.syllabusProgress || []).filter(
    (h) => h.syllabusId === syllabus.id,
  );

  async function quickStatus(topic, status) {
    setBusy(true);
    await run(
      syllabusService.updateTopic(topic.id, {
        status,
        taughtDate:
          status === "Completed"
            ? topic.taughtDate || today()
            : topic.taughtDate,
      }),
      `Topic marked "${status}"`,
    );
    setBusy(false);
  }

  return (
    <>
      <Link className="text-btn" to="/teacher/syllabus">
        All syllabi
      </Link>

      <PageHeader
        title={`${cls.label} · ${cls.subject.name}`}
        subtitle={`Target completion ${displayDate(syllabus.plannedCompletionDate, { day: "numeric", month: "long", year: "numeric" })}`}
      >
        <Button icon={History} onClick={() => setHistoryOpen(true)}>
          Progress history
        </Button>
      </PageHeader>

      <div className="callout actions between">
        <span>
          <LockKeyhole size={16} /> Official syllabus chapters and management
          deadlines are read-only for teachers.
        </span>
        <StatusBadge tone={stats.isDelayed ? "red" : "green"}>
          {stats.isDelayed ? `${stats.delayedTopics} delayed` : "On Track"}
        </StatusBadge>
      </div>

      <div className="count-bar">
        <div>
          <strong>{stats.progress}%</strong>
          <span>Overall progress</span>
        </div>
        <div>
          <strong>
            {stats.completedChapters} / {stats.totalChapters}
          </strong>
          <span>Chapters done</span>
        </div>
        <div>
          <strong>
            {stats.completedTopics} / {stats.totalTopics}
          </strong>
          <span>Topics completed</span>
        </div>
        <div>
          <strong>{stats.delayedTopics}</strong>
          <span>Delayed topics</span>
        </div>
      </div>

      <div className="accordion-stack">
        {stats.chapters.map((chItem) => {
          const { chapter, topics, progress, status, isDelayed, actualCompletionDate } =
            chItem;
          return (
            <AccordionItem
              key={chapter.id}
              title={`Chapter ${chapter.chapterNumber}: ${chapter.title}`}
              subtitle={`Planned ${displayDate(chapter.plannedStartDate)} – ${displayDate(chapter.plannedCompletionDate)}${actualCompletionDate ? ` · Completed ${displayDate(actualCompletionDate)}` : ""}`}
              meta={
                <span className="accordion-pct">
                  <b>{progress}%</b>
                </span>
              }
              badge={
                <div className="actions">
                  {isDelayed && <StatusBadge>Delayed</StatusBadge>}
                  <StatusBadge>{status}</StatusBadge>
                </div>
              }
              open={openChapterId === chapter.id}
              onToggle={() =>
                setOpenChapterId((cur) =>
                  cur === chapter.id ? "" : chapter.id,
                )
              }
            >
              <div className="chapter-summary-strip">
                <ProgressBar value={progress} label={chapter.title} />
                {chapter.remarks && (
                  <small className="muted">Chapter note: {chapter.remarks}</small>
                )}
              </div>

              <div className="topic-list">
                {topics.length ? (
                  topics.map((topic) => {
                    const delayed = topicIsDelayed(topic);
                    return (
                      <div className="topic-row" key={topic.id}>
                        <div className="topic-main">
                          <div className="actions between">
                            <strong>
                              {topic.order}. {topic.title}
                            </strong>
                            <div className="actions">
                              {delayed && <StatusBadge>Delayed</StatusBadge>}
                              <StatusBadge>{topic.status}</StatusBadge>
                            </div>
                          </div>
                          <div className="class-meta">
                            <span>
                              <CalendarDays size={13} />
                              Planned {displayDate(topic.plannedCompletionDate)}
                            </span>
                            {topic.taughtDate && (
                              <span>
                                <CheckCircle2 size={13} />
                                Taught {displayDate(topic.taughtDate)}
                              </span>
                            )}
                            {topic.resources?.length > 0 && (
                              <span>
                                <Paperclip size={13} />
                                {topic.resources.length} resource(s)
                              </span>
                            )}
                          </div>
                          {topic.remarks && (
                            <p className="topic-note">{topic.remarks}</p>
                          )}
                          {delayed && topic.delayReason && (
                            <p className="topic-delay-note">
                              <AlertTriangle size={13} /> Delay reason:{" "}
                              {topic.delayReason}
                            </p>
                          )}
                        </div>

                        <div className="topic-actions">
                          <div
                            className="segmented topic-status-toggle"
                            role="group"
                            aria-label={`Status for ${topic.title}`}
                          >
                            {TOPIC_STATUSES.map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={busy}
                                aria-pressed={topic.status === st}
                                onClick={() => quickStatus(topic, st)}
                              >
                                {st === "Completed" ? (
                                  <CheckCircle2 size={14} />
                                ) : st === "In Progress" ? (
                                  <Clock3 size={14} />
                                ) : null}
                                {st}
                              </button>
                            ))}
                          </div>
                          <Button
                            icon={Pencil}
                            onClick={() =>
                              setEditingTopic({
                                ...topic,
                                taughtDate: topic.taughtDate || today(),
                                remarks: topic.remarks || "",
                                delayReason: topic.delayReason || "",
                                resources: topic.resources || [],
                              })
                            }
                          >
                            Update details
                          </Button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <EmptyState
                    title="No topics listed"
                    detail="This chapter currently has zero syllabus topics."
                  />
                )}
              </div>
            </AccordionItem>
          );
        })}
      </div>

      {editingTopic && (
        <Modal
          title={`Update topic · ${editingTopic.title}`}
          onClose={() => setEditingTopic(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  syllabusService.updateTopic(editingTopic.id, editingTopic),
                  "Syllabus topic updated",
                )
              ) {
                setEditingTopic(null);
              }
              setBusy(false);
            }}
          >
            <Field label="Completion status">
              <div className="segmented">
                {TOPIC_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={editingTopic.status === st}
                    onClick={() =>
                      setEditingTopic((t) => ({ ...t, status: st }))
                    }
                  >
                    {st}
                  </button>
                ))}
              </div>
            </Field>
            <DatePicker
              label="Date taught"
              max={today()}
              value={editingTopic.taughtDate || ""}
              onChange={(e) =>
                setEditingTopic((t) => ({ ...t, taughtDate: e.target.value }))
              }
            />
            <Field label="Teaching remarks">
              <textarea
                rows="3"
                value={editingTopic.remarks}
                onChange={(e) =>
                  setEditingTopic((t) => ({ ...t, remarks: e.target.value }))
                }
                placeholder="Notes on class comprehension, practice exercises, etc."
              />
            </Field>
            {topicIsDelayed(editingTopic) && (
              <Field label="Reason for delay">
                <textarea
                  rows="2"
                  value={editingTopic.delayReason}
                  onChange={(e) =>
                    setEditingTopic((t) => ({
                      ...t,
                      delayReason: e.target.value,
                    }))
                  }
                  placeholder="Explain extra revision, assembly or schedule adjustment."
                />
              </Field>
            )}
            <div>
              <FileUpload
                label="Teaching materials"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.odt"
                onChange={async (e) => {
                  const selected = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (!selected.length) return;
                  try {
                    const files = await uploadFiles(selected, {
                      folder: "mta-erp/syllabus",
                    });
                    setEditingTopic((t) => ({
                      ...t,
                      resources: [...t.resources, ...files],
                    }));
                  } catch (err) {
                    notify(err.message, true);
                  }
                }}
              />
              <FilesList
                files={editingTopic.resources}
                onRemove={(fid) =>
                  setEditingTopic((t) => ({
                    ...t,
                    resources: t.resources.filter((r) => r.id !== fid),
                  }))
                }
              />
            </div>
            <div className="actions end">
              <Button onClick={() => setEditingTopic(null)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Save progress
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {historyOpen && (
        <Drawer title="Syllabus progress history" onClose={() => setHistoryOpen(false)}>
          {history.length ? (
            history.map((item) => {
              const topic = db.syllabusTopics.find(
                (t) => t.id === item.topicId,
              );
              return (
                <article className="notice" key={item.id}>
                  <div className="actions between">
                    <small>{displayDate(item.updatedAt)}</small>
                    <StatusBadge>{item.newStatus}</StatusBadge>
                  </div>
                  <h3>{topic?.title || "Topic updated"}</h3>
                  <p>
                    {item.previousStatus} → {item.newStatus}
                    {item.taughtDate ? ` · Taught ${displayDate(item.taughtDate)}` : ""}
                  </p>
                  {item.remarks && <small>{item.remarks}</small>}
                </article>
              );
            })
          ) : (
            <EmptyState
              title="No recorded changes yet"
              detail="Updates to topic progress will appear here."
            />
          )}
        </Drawer>
      )}
    </>
  );
}
