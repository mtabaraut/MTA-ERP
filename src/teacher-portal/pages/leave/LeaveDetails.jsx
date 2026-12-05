import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  CalendarDays,
  Clock3,
  FileText,
  LockKeyhole,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  FilesList,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { leaveService } from "../../services/leaveService.js";

export default function LeaveDetails() {
  const { db, run } = useTeacherPortal();
  const { applicationId } = useParams();
  const navigate = useNavigate();

  const app = (db.leaveApplications || []).find((a) => a.id === applicationId);
  const [dialog, setDialog] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!app) {
    return (
      <>
        <Link className="text-btn" to="/teacher/leave">
          Back to leave management
        </Link>
        <EmptyState
          title="Leave application unavailable"
          detail="Choose an application from Leave management."
        />
      </>
    );
  }

  const lt = (db.leaveTypes || []).find((x) => x.id === app.leaveTypeId);
  const approval = (db.leaveApprovals || []).find(
    (x) => x.applicationId === app.id,
  );

  return (
    <>
      <Link className="text-btn" to="/teacher/leave">
        All leave applications
      </Link>

      <PageHeader
        title={`${lt?.name || "Leave"} · ${app.requestedDays} day(s)`}
        subtitle={`${displayDate(app.startDate)} – ${displayDate(app.endDate)}${app.halfDay ? ` (${app.halfDaySlot})` : ""}`}
      >
        <StatusBadge>{app.status}</StatusBadge>
        {app.status === "Draft" && (
          <>
            <Link
              className="btn"
              to={`/teacher/leave/apply?draft=${app.id}`}
            >
              Edit draft
            </Link>
            <Button icon={Trash2} onClick={() => setDialog("delete")}>
              Delete draft
            </Button>
          </>
        )}
        {["Submitted", "Under Review"].includes(app.status) && (
          <Button icon={XCircle} onClick={() => setDialog("withdraw")}>
            Withdraw application
          </Button>
        )}
        {app.status === "Approved" && (
          <Button icon={XCircle} onClick={() => setDialog("cancel")}>
            Request cancellation
          </Button>
        )}
      </PageHeader>

      <div className="dashboard-grid">
        <Panel title="Application details" icon={FileText}>
          <dl className="details padded">
            <div>
              <dt>Leave type</dt>
              <dd>{lt?.name}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd>
                {app.requestedDays} day(s){" "}
                {app.halfDay ? `· ${app.halfDaySlot}` : ""}
              </dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>{app.submittedAt ? displayDate(app.submittedAt) : "Draft"}</dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>{app.contactDuringLeave || "—"}</dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{app.reason || "—"}</dd>
            </div>
            <div>
              <dt>Remarks</dt>
              <dd>{app.remarks || "—"}</dd>
            </div>
          </dl>
          {app.attachments?.length > 0 && (
            <div className="padded">
              <FilesList files={app.attachments} />
            </div>
          )}
        </Panel>

        <Panel title="Approval timeline (Simulated)" icon={LockKeyhole}>
          {approval ? (
            <dl className="details padded">
              <div>
                <dt>Decision</dt>
                <dd>
                  <StatusBadge>{approval.decision}</StatusBadge>
                </dd>
              </div>
              <div>
                <dt>Reviewed on</dt>
                <dd>{displayDate(approval.reviewedAt)}</dd>
              </div>
              <div>
                <dt>Coordinator remarks</dt>
                <dd>{approval.coordinatorRemarks || "—"}</dd>
              </div>
              <div>
                <dt>Principal remarks</dt>
                <dd>{approval.principalRemarks || "—"}</dd>
              </div>
              {approval.managementRemarks && (
                <div>
                  <dt>Management remarks</dt>
                  <dd>{approval.managementRemarks}</dd>
                </div>
              )}
            </dl>
          ) : (
            <EmptyState
              title="Awaiting review"
              detail="Approvals are handled by coordinator and principal roles."
            />
          )}
        </Panel>

        <Panel title="Affected periods & substitute notes" icon={Clock3}>
          {app.managementSubstitute&&<p className="callout">Assigned substitute · {app.managementSubstitute}</p>}{app.handoverNotes?.length ? (
            app.handoverNotes.map((h, i) => (
              <div className="mini-row" key={h.key || i}>
                <span>
                  <strong>{h.label}</strong>
                  <small>{h.note}</small>
                  {h.substituteTeacher && (
                    <small className="muted">
                      Substitute: {h.substituteTeacher}
                    </small>
                  )}
                </span>
              </div>
            ))
          ) : (
            <EmptyState
              title="No handover notes recorded"
              detail="Class handover notes can be added when applying for leave."
            />
          )}
        </Panel>

        <Panel title="Calendar integration" icon={CalendarDays}>
          <div className="padded">
            <p className="muted">
              {app.status === "Approved"
                ? "Approved leave dates appear automatically in your Academic Calendar."
                : "Approved leave dates will appear in your Academic Calendar once approved."}
            </p>
            <Link
              className="btn"
              to="/teacher/calendar"
              style={{ marginTop: "12px" }}
            >
              View Academic Calendar
            </Link>
          </div>
        </Panel>
      </div>

      {dialog === "delete" && (
        <ConfirmDialog
          title="Delete draft leave?"
          label="Delete draft"
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={async () => {
            setBusy(true);
            if (
              await run(
                leaveService.removeDraft(app.id),
                "Draft leave application deleted",
              )
            ) {
              navigate("/teacher/leave");
            }
            setBusy(false);
          }}
        >
          <p>Remove this draft leave application?</p>
        </ConfirmDialog>
      )}

      {dialog === "withdraw" && (
        <ConfirmDialog
          title="Withdraw leave application?"
          label="Withdraw"
          busy={busy}
          onClose={() => setDialog("")}
          onConfirm={async () => {
            setBusy(true);
            if (
              await run(
                leaveService.withdraw(app.id),
                "Leave application withdrawn",
              )
            ) {
              setDialog("");
            }
            setBusy(false);
          }}
        >
          <p>Withdraw this pending leave request from review?</p>
        </ConfirmDialog>
      )}

      {dialog === "cancel" && (
        <Modal
          title="Request cancellation of approved leave"
          onClose={() => setDialog("")}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  leaveService.requestCancellation(app.id, cancelReason),
                  "Cancellation requested",
                )
              ) {
                setCancelReason("");
                setDialog("");
              }
              setBusy(false);
            }}
          >
            <Field label="Reason for cancellation">
              <textarea
                required
                rows="3"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why approved leave is no longer needed."
              />
            </Field>
            <div className="actions end">
              <Button onClick={() => setDialog("")}>Close</Button>
              <Button type="submit" kind="primary" disabled={busy}>
                Submit cancellation request
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
