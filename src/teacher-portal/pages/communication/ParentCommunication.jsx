import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  FileText,
  Info,
  MailOpen,
  MessageSquare,
  Plus,
  Save,
  Send,
  Users,
} from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  FilesList,
  FileUpload,
  FilterDropdown,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  SelectInput,
  StatCard,
  StatusBadge,
  StudentAvatar,
} from "../../../shared/components/ui/index.jsx";
import { displayDate, today } from "../../../shared/utils/dates.js";
import { uploadFiles } from "../../../shared/services/fileService.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { attendanceStats, classInfo, pct } from "../../utils/records.js";
import {
  communicationService,
  getAuthorisedGuardians,
} from "../../services/communicationService.js";

export default function ParentCommunication() {
  const { db, run, notify } = useTeacherPortal();
  const { conversationId } = useParams();
  const navigate = useNavigate();

  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newStudentId, setNewStudentId] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [composerText, setComposerText] = useState("");
  const [composerFiles, setComposerFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const guardians = getAuthorisedGuardians(db);
  const conversations = db.conversations || [];
  const messages = db.messages || [];
  const ptms = db.parentTeacherMeetings || [];

  const selectedId = conversationId || conversations.find((c) => !c.archived)?.id;
  const activeConv = conversations.find((c) => c.id === selectedId) || null;

  useEffect(() => {
    setComposerText(activeConv?.draftText || "");
    setComposerFiles([]);
    setTemplateId("");
  }, [activeConv?.id, activeConv?.draftText]);

  useEffect(() => {
    if (conversationId && activeConv && activeConv.unreadCount > 0) {
      communicationService.markRead(activeConv.id);
    }
  }, [conversationId, activeConv]);

  const filteredConversations = conversations
    .filter((c) => {
      if (!showArchived && c.archived) return false;
      if (showArchived && !c.archived) return false;
      if (classId && c.classId !== classId) return false;
      if (unreadOnly && !c.unreadCount) return false;
      const stu = db.students.find((s) => s.id === c.studentId);
      if (
        q &&
        ![c.guardianName, c.subject, c.lastMessage, stu?.name]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

  const unreadTotal = conversations
    .filter((c) => !c.archived)
    .reduce((n, c) => n + (c.unreadCount || 0), 0);
  const scheduledPtms = ptms.filter(
    (m) => m.status === "Scheduled" && m.meetingDate >= today(),
  ).length;
  const pendingFollowups = ptms.filter(
    (m) => m.followUpDate && m.followUpDate >= today(),
  ).length;

  const activeStudent = activeConv
    ? db.students.find((s) => s.id === activeConv.studentId)
    : null;
  const activeClass = activeStudent
    ? classInfo(db, activeStudent.classId)
    : null;
  const activeGuardian = activeConv
    ? guardians.find((g) => g.studentId === activeConv.studentId)
    : null;
  const activeMessages = activeConv
    ? messages
        .filter((m) => m.conversationId === activeConv.id)
        .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
    : [];

  return (
    <>
      <PageHeader
        title="Parent communication"
        subtitle="Communicate with authorised guardians through school channels."
      >
        <Link className="btn" to="/teacher/communication/meetings">
          <CalendarDays size={16} />
          PTM records ({ptms.length})
        </Link>
        <Button
          kind="primary"
          icon={Plus}
          onClick={() => {
            setNewStudentId(guardians[0]?.studentId || "");
            setNewSubject("");
            setNewOpen(true);
          }}
        >
          New conversation
        </Button>
      </PageHeader>

      <div className="callout actions between">
        <span>
          <Info size={16} /> <strong>Simulated Messaging:</strong> Messages are
          saved locally in this workspace and are not delivered via WhatsApp,
          SMS or email.
        </span>
        <StatusBadge tone="neutral">Authorised Guardians Only</StatusBadge>
      </div>

      <div className="stats-grid phase2-stats-4">
        <StatCard
          icon={MessageSquare}
          label="Active conversations"
          value={conversations.filter((c) => !c.archived).length}
          tone="blue"
        />
        <StatCard
          icon={MailOpen}
          label="Unread messages"
          value={unreadTotal}
          tone="amber"
        />
        <StatCard
          icon={CalendarDays}
          label="Scheduled PTMs"
          value={scheduledPtms}
          to="/teacher/communication/meetings"
          tone="violet"
        />
        <StatCard
          icon={Users}
          label="Pending follow-ups"
          value={pendingFollowups}
          to="/teacher/communication/meetings"
          tone="teal"
        />
      </div>

      <div className="filters">
        <SearchBar
          placeholder="Search guardian, student or topic"
          value={q}
          onChange={setQ}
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
        <Button
          aria-pressed={unreadOnly}
          onClick={() => setUnreadOnly((v) => !v)}
        >
          {unreadOnly ? "Unread only" : "Filter unread"}
        </Button>
        <Button
          aria-pressed={showArchived}
          icon={Archive}
          onClick={() => setShowArchived((v) => !v)}
        >
          {showArchived ? "Viewing archived" : "Archived"}
        </Button>
      </div>

      <div
        className={
          "comm-shell " + (conversationId ? "mobile-detail-open" : "")
        }
      >
        <Panel
          title={showArchived ? "Archived threads" : "Conversations"}
          icon={MessageSquare}
          className="comm-list-panel"
        >
          {filteredConversations.length ? (
            filteredConversations.map((conv) => {
              const stu = db.students.find((s) => s.id === conv.studentId);
              const cls = stu ? classInfo(db, stu.classId) : null;
              const isSelected = conv.id === activeConv?.id;
              return (
                <button
                  type="button"
                  key={conv.id}
                  className={"mini-row comm-thread-btn " + (isSelected ? "is-selected" : "")}
                  onClick={() => {
                    run(communicationService.markRead(conv.id));
                    navigate(`/teacher/communication/${conv.id}`);
                  }}
                >
                  <StudentAvatar name={conv.guardianName} index={stu?.roll || 0} />
                  <span>
                    <strong>{conv.guardianName}</strong>
                    <small>
                      {stu?.name} ({cls?.label})
                    </small>
                    <small className="comm-preview">{conv.lastMessage}</small>
                  </span>
                  <div className="comm-thread-meta">
                    <small>{displayDate(conv.lastMessageAt)}</small>
                    {conv.unreadCount > 0 && (
                      <StatusBadge tone="blue">{conv.unreadCount}</StatusBadge>
                    )}
                  </div>
                </button>
              );
            })
          ) : (
            <EmptyState
              title="No conversations"
              detail="Start a conversation with an authorised guardian."
            />
          )}
        </Panel>

        <Panel
          title={activeConv ? activeConv.subject : "Select a conversation"}
          className="comm-detail-panel"
          action={
            activeConv && (
              <div className="actions">
                {conversationId && (
                  <Link
                    className="btn mobile-back-btn"
                    to="/teacher/communication"
                  >
                    <ArrowLeft size={15} />
                    Back
                  </Link>
                )}
                <Button
                  icon={Archive}
                  onClick={() =>
                    run(
                      communicationService.archiveConversation(
                        activeConv.id,
                        !activeConv.archived,
                      ),
                      activeConv.archived
                        ? "Conversation restored"
                        : "Conversation archived",
                    )
                  }
                >
                  {activeConv.archived ? "Restore" : "Archive"}
                </Button>
              </div>
            )
          }
        >
          {activeConv && activeStudent ? (
            <div className="comm-thread-body">
              <div className="comm-student-strip">
                <div>
                  <strong>{activeConv.guardianName}</strong>{" "}
                  <small className="muted">
                    ({activeGuardian?.relationship || "Guardian"} of{" "}
                    {activeStudent.name} · {activeClass?.label})
                  </small>
                </div>
                <div className="actions">
                  <StatusBadge tone="neutral">
                    Attendance{" "}
                    {pct(
                      attendanceStats(
                        db,
                        activeStudent.classId,
                        activeStudent.id,
                      ),
                    )}
                  </StatusBadge>
                  <Link
                    className="text-btn"
                    to={`/teacher/performance/student/${activeStudent.id}`}
                  >
                    Student progress
                  </Link>
                </div>
              </div>

              <div className="comm-messages">
                {activeMessages.length ? (
                  activeMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={
                        "comm-bubble " +
                        (msg.senderRole === "teacher" ? "is-teacher" : "is-parent")
                      }
                    >
                      <div className="actions between">
                        <strong>{msg.senderName}</strong>
                        <small>{displayDate(msg.sentAt)}</small>
                      </div>
                      <p>{msg.text}</p>
                      {msg.attachments?.length > 0 && (
                        <FilesList files={msg.attachments} />
                      )}
                    </div>
                  ))
                ) : (
                  <EmptyState
                    title="No messages yet"
                    detail="Choose a template or write a message below."
                  />
                )}
              </div>

              {!activeConv.archived && (
                <form
                  className="comm-composer"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    const ok = await run(
                      communicationService.sendMessage(activeConv.id, {
                        text: composerText,
                        attachments: composerFiles,
                      }),
                      "Simulated message recorded locally",
                    );
                    if (ok) {
                      setComposerText("");
                      setComposerFiles([]);
                      setTemplateId("");
                    }
                    setBusy(false);
                  }}
                >
                  <div className="comm-composer-tools">
                    <SelectInput
                      label="Message template"
                      value={templateId}
                      onChange={(tid) => {
                        setTemplateId(tid);
                        const tpl = (db.messageTemplates || []).find(
                          (t) => t.id === tid,
                        );
                        if (tpl) setComposerText(tpl.body);
                      }}
                      options={[
                        ["", "Insert template…"],
                        ...(db.messageTemplates || []).map((t) => [
                          t.id,
                          t.title,
                        ]),
                      ]}
                    />
                    <FileUpload
                      label="Attachment"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                      onChange={async (e) => {
                        const selected = Array.from(e.target.files || []);
                        e.target.value = "";
                        if (!selected.length) return;
                        try {
                          const files = await uploadFiles(selected, {
                            folder: "mta-erp/communication",
                          });
                          setComposerFiles((prev) => [...prev, ...files]);
                        } catch (err) {
                          notify(err.message, true);
                        }
                      }}
                    />
                  </div>
                  {composerFiles.length > 0 && (
                    <FilesList
                      files={composerFiles}
                      onRemove={(fid) =>
                        setComposerFiles((prev) =>
                          prev.filter((f) => f.id !== fid),
                        )
                      }
                    />
                  )}
                  <textarea
                    rows="3"
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    placeholder="Write a respectful, education-focused message to the parent/guardian…"
                  />
                  <div className="actions end">
                    <Button
                      icon={Save}
                      disabled={busy}
                      onClick={() =>
                        run(
                          communicationService.saveDraft(
                            activeConv.id,
                            composerText,
                          ),
                          "Message draft saved",
                        )
                      }
                    >
                      Save draft
                    </Button>
                    <Button
                      type="submit"
                      kind="primary"
                      icon={Send}
                      disabled={busy || !composerText.trim()}
                    >
                      Record message
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <EmptyState
              title="No conversation selected"
              detail="Select an existing conversation or start a new one."
            />
          )}
        </Panel>
      </div>

      {newOpen && (
        <Modal
          title="Start conversation with guardian"
          onClose={() => setNewOpen(false)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  communicationService.openOrCreateConversation({
                    studentId: newStudentId,
                    subject: newSubject,
                  }),
                  "Conversation opened",
                )
              ) {
                setNewOpen(false);
              }
              setBusy(false);
            }}
          >
            <Field label="Authorised student & guardian">
              <SelectInput
                label="Authorised student & guardian"
                value={newStudentId}
                onChange={setNewStudentId}
                options={guardians.map((g) => [
                  g.studentId,
                  `${g.student.name} (${g.classInfo.label}) — ${g.guardianName}`,
                ])}
              />
            </Field>
            <Field label="Topic / subject">
              <input
                required
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="e.g. Homework follow-up or PTM schedule"
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setNewOpen(false)}>Cancel</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Open conversation
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export { FileText };
