import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Bookmark,
  Download,
  ExternalLink,
  Paperclip,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
  Tabs,
} from "../../shared/components/ui/index.jsx";
import {
  downloadStoredFile,
  uploadFiles,
} from "../../shared/services/fileService.js";
import {
  saveStudentAssignmentSubmission,
  toggleLearningResourceBookmark,
} from "../../shared/services/studentPortalService.js";
import { displayDate, today } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";

export function AssignmentsListPage({ workspace }) {
  const { assignments, subjects } = workspace;
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const counts = useMemo(
    () => ({
      All: assignments.length,
      Pending: assignments.filter((a) =>
        ["Not Started", "Draft", "Returned for Correction"].includes(
          a.effectiveStatus,
        ),
      ).length,
      Submitted: assignments.filter((a) =>
        ["Submitted", "Submitted Late", "Under Review", "Resubmitted"].includes(
          a.effectiveStatus,
        ),
      ).length,
      Evaluated: assignments.filter((a) => a.effectiveStatus === "Evaluated")
        .length,
      Overdue: assignments.filter((a) => a.effectiveStatus === "Overdue").length,
    }),
    [assignments],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (subjectId && a.subjectId !== subjectId) return false;
      if (
        tab === "Pending" &&
        !["Not Started", "Draft", "Returned for Correction"].includes(
          a.effectiveStatus,
        )
      )
        return false;
      if (
        tab === "Submitted" &&
        !["Submitted", "Submitted Late", "Under Review", "Resubmitted"].includes(
          a.effectiveStatus,
        )
      )
        return false;
      if (tab === "Evaluated" && a.effectiveStatus !== "Evaluated") return false;
      if (tab === "Overdue" && a.effectiveStatus !== "Overdue") return false;
      if (
        q &&
        ![a.title, a.subjectName, a.teacherName]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        return false;
      return true;
    });
  }, [assignments, tab, subjectId, search]);

  return (
    <>
      <PageHeader
        title="Homework & Assignments"
        subtitle="View published class work, download attachments, and submit completed assignments."
      />

      <section className="student-stats-grid">
        <div className="student-stat-card">
          <small>Total Assigned</small>
          <strong>{counts.All}</strong>
        </div>
        <div className="student-stat-card">
          <small>Pending</small>
          <strong>{counts.Pending}</strong>
        </div>
        <div className="student-stat-card">
          <small>Submitted</small>
          <strong>{counts.Submitted}</strong>
        </div>
        <div className="student-stat-card">
          <small>Evaluated</small>
          <strong>{counts.Evaluated}</strong>
        </div>
        <div className="student-stat-card">
          <small>Overdue</small>
          <strong>{counts.Overdue}</strong>
        </div>
      </section>

      <Tabs
        items={["All", "Pending", "Submitted", "Evaluated", "Overdue"]}
        value={tab}
        onChange={setTab}
      />

      <Panel title="Assignments">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search assignment or subject"
            />
            <select
              aria-label="Filter by subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="student-cards-grid">
            {filtered.map((a) => (
              <article
                key={a.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 14,
                  padding: 16,
                  display: "grid",
                  gap: 10,
                  background: "var(--card)",
                }}
              >
                <div className="actions between">
                  <StatusBadge status={a.subjectName} />
                  <StatusBadge status={a.effectiveStatus} />
                </div>
                <div>
                  <strong style={{ fontSize: 16 }}>{a.title}</strong>
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    Teacher: {a.teacherName} · Published {displayDate(a.assigned)}
                  </div>
                </div>
                <div className="actions between" style={{ fontSize: 12 }}>
                  <span>Due: <strong>{displayDate(a.due)}</strong></span>
                  <span>
                    {a.maxMarks ? `${a.maxMarks} marks` : "Practice"} ·{" "}
                    {(a.attachments || []).length} file(s)
                  </span>
                </div>
                <Link to={`/student/assignments/${a.id}`}>
                  <Button kind="primary" style={{ width: "100%" }}>
                    View & Submit Assignment
                  </Button>
                </Link>
              </article>
            ))}
          </div>
          {!filtered.length && (
            <EmptyState
              title="No matching assignments"
              detail="Try another status tab or subject filter."
            />
          )}
        </div>
      </Panel>
    </>
  );
}

export function AssignmentDetailPage({ workspace }) {
  const { assignmentId } = useParams();
  const { assignments, isPreview } = workspace;
  const { notify } = useToast();
  const hw = assignments.find((a) => a.id === assignmentId);

  const [submissionText, setSubmissionText] = useState(
    hw?.submission?.submissionText || "",
  );
  const [driveLink, setDriveLink] = useState(
    hw?.submission?.driveLink || "",
  );
  const [studentRemarks, setStudentRemarks] = useState(
    hw?.submission?.studentRemarks || "",
  );
  const [attachments, setAttachments] = useState(
    hw?.submission?.attachments || [],
  );
  const [dragging, setDragging] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!hw) {
    return (
      <EmptyState
        title="Assignment unavailable"
        detail="This assignment does not belong to your class or is not published."
      />
    );
  }

  const isPastDue = Boolean(hw.due && today() > hw.due);
  const lockedByEval =
    hw.evaluation?.status === "Evaluated" &&
    !hw.evaluation.resubmissionAllowed &&
    !hw.allowResubmission;
  const lockedLate = isPastDue && hw.allowLateSubmission === false;
  const canEditWork = !isPreview && !lockedByEval && !lockedLate;

  async function handleFiles(fileList) {
    if (!canEditWork) return;
    setError("");
    setBusy(true);
    try {
      const uploaded = await uploadFiles(fileList, {
        folder: "mta-erp/submissions",kind:"submission",recordId:hw.id,
      });
      setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
      notify(`Attached ${uploaded.length} file(s) cleanly`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(submitFinal) {
    setBusy(true);
    setError("");
    try {
      const res = await saveStudentAssignmentSubmission(hw.id, {
        submissionText,
        driveLink,
        studentRemarks,
        attachments,
        submitFinal,
      });
      notify(
        submitFinal
          ? `Assignment ${res.status} successfully`
          : "Draft saved to workspace",
      );
      setConfirmOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link className="text-btn" to="/student/assignments">
        ← Back to Assignments
      </Link>
      <PageHeader
        title={hw.title}
        subtitle={`${hw.subjectName} · ${hw.teacherName} · Due ${displayDate(hw.due)}`}
        action={<StatusBadge status={hw.effectiveStatus} />}
      />

      <div className="student-two-col">
        <Panel title="Instructions & Teacher Materials">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              Published {displayDate(hw.assigned)} · Deadline{" "}
              <strong>{displayDate(hw.due)}</strong>
              {hw.maxMarks ? ` · Max Marks: ${hw.maxMarks}` : ""}
            </div>
            <div>
              <strong>Description</strong>
              <p style={{ margin: "4px 0" }}>{hw.description}</p>
            </div>
            <div>
              <strong>Instructions</strong>
              <p style={{ margin: "4px 0" }}>{hw.instructions}</p>
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Allowed formats: {hw.allowedFormats || "PDF, Image, Word"} ·{" "}
              {hw.allowLateSubmission === false
                ? "Strict deadline (no late submissions)"
                : "Late submissions allowed with late mark"}
            </div>

            <div>
              <strong>Teacher Attachments & Drive Link</strong>
              {hw.driveLink && (
                <div style={{ marginTop: 6, marginBottom: 6 }}>
                  <a
                    href={hw.driveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn"
                  >
                    <ExternalLink size={15} /> Open Google Drive Link
                  </a>
                </div>
              )}
              {(hw.attachments || []).length ? (
                <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                  {hw.attachments.map((att) => (
                    <div
                      key={att.id}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: 8,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span>
                        <Paperclip size={14} /> {att.name}{" "}
                        <small className="muted">
                          ({Math.max(1, Math.round((att.size || 1024) / 1024))} KB)
                        </small>
                      </span>
                      <Button
                        icon={Download}
                        onClick={async () => {
                          try {
                            await downloadStoredFile(att);
                          } catch (err) {
                            notify(err.message, true);
                          }
                        }}
                      >
                        Download
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No files attached by teacher.</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="My Submission & Evaluation">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            {hw.evaluation && (
              <div
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  background: "var(--page)",
                  display: "grid",
                  gap: 4,
                }}
              >
                <div className="actions between">
                  <strong>Teacher Evaluation</strong>
                  <StatusBadge status={hw.evaluation.status} />
                </div>
                {hw.evaluation.marksObtained != null && (
                  <div>
                    Marks Obtained:{" "}
                    <strong>
                      {hw.evaluation.marksObtained} / {hw.maxMarks || 100}
                    </strong>
                  </div>
                )}
                <small>{hw.evaluation.feedback || "No written comments."}</small>
              </div>
            )}

            {lockedLate && (
              <p className="error">
                The submission deadline ({displayDate(hw.due)}) has passed and late submissions are disabled.
              </p>
            )}
            {lockedByEval && (
              <p className="muted">
                This assignment has been evaluated and locked from further changes.
              </p>
            )}

            <div
              className={`student-dropzone ${dragging ? "dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
              }}
            >
              <UploadCloud size={26} />
              <strong>Upload Assignment Files</strong>
              <small className="muted">
                Drag and drop PDF, Word, or photos here (max 5 MB each, up to 5 files).
              </small>
              <label className="btn">
                Select Files
                <input
                  type="file"
                  multiple
                  hidden
                  disabled={!canEditWork || busy}
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt"
                  onChange={(e) => {
                    if (e.target.files?.length) handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            {attachments.length > 0 && (
              <div style={{ display: "grid", gap: 6 }}>
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: 8,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span>
                      {att.name} (
                      {Math.max(1, Math.round((att.size || 1024) / 1024))} KB)
                    </span>
                    <div className="actions">
                      <Button
                        icon={Download}
                        onClick={async () => {
                          try {
                            await downloadStoredFile(att);
                          } catch (err) {
                            notify(err.message, true);
                          }
                        }}
                      >
                        Download
                      </Button>
                      {canEditWork && (
                        <Button
                          icon={Trash2}
                          onClick={() =>
                            setAttachments((prev) =>
                              prev.filter((f) => f.id !== att.id),
                            )
                          }
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Field label="Direct Google Drive Link (optional)">
              <input
                type="url"
                disabled={!canEditWork}
                value={driveLink}
                onChange={(e) => setDriveLink(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
              />
            </Field>
            {driveLink && /^https:\/\/(drive|docs)\.google\.com\//i.test(driveLink.trim()) && (
              <div>
                <a
                  href={driveLink.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                >
                  <ExternalLink size={15} /> Preview My Drive Link
                </a>
              </div>
            )}
            <Field label="Written Answer / Response">
              <textarea
                rows={4}
                disabled={!canEditWork}
                value={submissionText}
                onChange={(e) => setSubmissionText(e.target.value)}
                placeholder="Write your answers or notes for the teacher..."
              />
            </Field>
            <Field label="Remarks (optional)">
              <input
                disabled={!canEditWork}
                value={studentRemarks}
                onChange={(e) => setStudentRemarks(e.target.value)}
                placeholder="Any note to teacher"
              />
            </Field>

            {error && <p className="error" role="alert">{error}</p>}

            {canEditWork && (
              <div className="actions between">
                <Button disabled={busy} onClick={() => save(false)}>
                  Save Draft
                </Button>
                <Button
                  kind="primary"
                  icon={Send}
                  disabled={busy}
                  onClick={() => setConfirmOpen(true)}
                >
                  {hw.submission?.submittedAt ? "Resubmit Work" : "Submit Assignment"}
                </Button>
              </div>
            )}

            {hw.versions?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <strong style={{ fontSize: 13 }}>Revision History</strong>
                {hw.versions.map((v) => (
                  <div key={v.id} className="muted" style={{ fontSize: 12 }}>
                    Version {v.version} · {v.status} · {displayDate(v.submittedAt)}
                  </div>
                ))}
              </div>
            )}

            <small className="muted">
              Files are stored locally in browser IndexedDB for this prototype and do not
              sync across devices until Firebase Storage is connected.
            </small>
          </div>
        </Panel>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          title="Confirm Assignment Submission"
          label="Confirm & Submit"
          busy={busy}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => save(true)}
        >
          <p>
            Submit <strong>{hw.title}</strong> with{" "}
            <strong>{attachments.length} file(s)</strong>
            {isPastDue ? " (marked as Submitted Late)" : ""}?
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function StudyMaterialsPage({ workspace }) {
  const { learningResources, subjects, isPreview } = workspace;
  const { notify } = useToast();
  const [search, setSearch] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return learningResources.filter((r) => {
      if (subjectId && r.subjectId !== subjectId) return false;
      if (onlySaved && !r.bookmarked) return false;
      if (
        q &&
        ![r.title, r.subjectName, r.chapterName, r.description]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        return false;
      return true;
    });
  }, [learningResources, subjectId, onlySaved, search]);

  return (
    <>
      <PageHeader
        title="Study Materials & Resources"
        subtitle="Class notes, worksheets, presentations and sample papers shared by teachers."
      />

      <Panel title="Resource Library">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search notes, chapter or topic"
            />
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <Button
              kind={onlySaved ? "primary" : undefined}
              icon={Bookmark}
              onClick={() => setOnlySaved((v) => !v)}
            >
              {onlySaved ? "Bookmarked Only" : "Show Bookmarked"}
            </Button>
          </div>

          <div className="student-cards-grid">
            {items.map((r) => (
              <article
                key={r.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 12,
                  padding: 14,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div className="actions between">
                  <StatusBadge status={r.subjectName} />
                  {!isPreview && (
                    <Button
                      icon={Bookmark}
                      kind={r.bookmarked ? "primary" : undefined}
                      onClick={async () => {
                        const saved = await toggleLearningResourceBookmark(r.id);
                        notify(saved ? "Saved to bookmarks" : "Removed bookmark");
                      }}
                    >
                      {r.bookmarked ? "Saved" : "Save"}
                    </Button>
                  )}
                </div>
                <strong>{r.title}</strong>
                <small className="muted">
                  {r.resourceType} · {r.chapterName} · {r.teacherName}
                </small>
                <p style={{ margin: 0, fontSize: 13 }}>{r.description}</p>
                <div className="actions between">
                  <small className="muted">
                    {r.fileName || "Link"} ·{" "}
                    {r.fileSize
                      ? `${Math.max(1, Math.round(r.fileSize / 1024))} KB`
                      : "Web resource"}
                  </small>
                  {r.externalUrl ? (
                    <a
                      href={r.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn"
                    >
                      <ExternalLink size={15} /> Open Link
                    </a>
                  ) : (
                    <Button
                      icon={Download}
                      onClick={async () => {
                        try {
                          if (r.storageKey || r.secureUrl) {
                            await downloadStoredFile(r);
                          } else {
                            const blob = new Blob(
                              [
                                `Mother Teresa Academy Study Material\nTitle: ${r.title}\nSubject: ${r.subjectName}\nChapter: ${r.chapterName}\n\n${r.description}\n`,
                              ],
                              { type: "text/plain;charset=utf-8" },
                            );
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = r.fileName || `${r.id}.txt`;
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }
                        } catch (err) {
                          notify(err.message, true);
                        }
                      }}
                    >
                      Download
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!items.length && (
            <EmptyState title="No study materials matched" detail="Clear filters to see all published resources." />
          )}
        </div>
      </Panel>
    </>
  );
}
