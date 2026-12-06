import { useState } from "react";
import {
  KeyRound,
  LogOut,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  Button,
  Field,
  Modal,
  Panel,
  StatusBadge,
} from "./ui/index.jsx";
import { StudentCredentialsSuccessModal } from "./StudentCredentialsSuccessModal.jsx";
import {
  deriveStudentAccountState,
  manageStudentAccount,
  provisionSingleStudentAccount,
  resetStudentPassword,
} from "../services/studentAccountService.js";
import { displayDate } from "../utils/dates.js";
import { useToast } from "../context/ToastContext.jsx";

function formatTimestamp(ts) {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(ts);
  }
}

export function StudentAccountManagementPanel({
  db,
  student,
  isAdmin = false,
  canManageAccounts = false,
  canResetPassword = false,
  canCreate = false,
  onUpdated,
}) {
  const { notify } = useToast();
  const user = (db?.users || []).find(
    (u) => u.profileId === student?.id && u.role === "student",
  );
  const accountState = deriveStudentAccountState(student, user);

  const [actionModal, setActionModal] = useState("");
  const [reason, setReason] = useState("");
  const [identityVerified, setIdentityVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issuedCredentials, setIssuedCredentials] = useState(null);

  if (!student) return null;

  const allowManage = isAdmin || canManageAccounts;
  const allowReset = isAdmin || canResetPassword;
  const allowProvision = isAdmin || canCreate;

  const needsProvision =
    accountState.status === "Account Not Created" ||
    accountState.status === "Provisioning Failed";

  function openModal(kind) {
    setReason("");
    setIdentityVerified(false);
    setError("");
    setActionModal(kind);
  }

  async function submitAction(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (actionModal === "reset") {
        const creds = await resetStudentPassword(student.id, {
          reason,
          identityVerified,
        });
        setActionModal("");
        setIssuedCredentials(creds);
        notify("Temporary student password generated");
      } else if (actionModal === "provision") {
        const res = await provisionSingleStudentAccount(student.id, reason);
        setActionModal("");
        if (!res.alreadyProvisioned) {
          setIssuedCredentials(res);
          notify("Student Portal account provisioned");
        } else {
          notify("Existing student account preserved");
        }
      } else {
        await manageStudentAccount(student.id, actionModal, reason);
        setActionModal("");
        notify("Student account status updated");
      }
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const isDisabled = accountState.status === "Disabled";

  return (
    <Panel title="Student Portal Account Management">
      <div className="padded" style={{ display: "grid", gap: 16 }}>
        <div className="actions between" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <small className="muted">Portal Account Status</small>
            <div style={{ marginTop: 4 }}>
              <StatusBadge tone={accountState.tone}>
                <ShieldCheck size={13} /> {accountState.status}
              </StatusBadge>
            </div>
          </div>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            {needsProvision && allowProvision && (
              <Button
                kind="primary"
                icon={UserPlus}
                onClick={() => openModal("provision")}
              >
                Provision Portal Account
              </Button>
            )}
            {!needsProvision && allowReset && (
              <Button
                kind="primary"
                icon={KeyRound}
                onClick={() => openModal("reset")}
              >
                Reset Password
              </Button>
            )}
            {!needsProvision && allowManage && (
              <>
                {isDisabled ? (
                  <Button
                    icon={Power}
                    onClick={() => openModal("activate")}
                  >
                    Activate Account
                  </Button>
                ) : (
                  <Button
                    icon={Power}
                    onClick={() => openModal("deactivate")}
                  >
                    Deactivate Account
                  </Button>
                )}
                <Button
                  icon={RefreshCw}
                  onClick={() => openModal("requirePasswordChange")}
                >
                  Require Password Change
                </Button>
                <Button
                  icon={LogOut}
                  onClick={() => openModal("revokeSessions")}
                >
                  Revoke Active Sessions
                </Button>
              </>
            )}
          </div>
        </div>

        <dl className="admin-details">
          <div>
            <dt>Student ID (Mobile No.)</dt>
            <dd style={{ fontFamily: "monospace", fontWeight: 700 }}>
              {student.studentId || student.phone || "Not Assigned"}
            </dd>
          </div>
          {isAdmin && (
            <div>
              <dt>Firebase Auth UID</dt>
              <dd style={{ fontFamily: "monospace", fontSize: 12 }}>
                {student.authUid || user?.uid || "—"}
              </dd>
            </div>
          )}
          <div>
            <dt>Account Creation Date</dt>
            <dd>
              {user?.createdAt || student.createdAt
                ? displayDate((user?.createdAt || student.createdAt).slice(0, 10))
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Last Login Date</dt>
            <dd>{user?.lastLoginAt ? formatTimestamp(user.lastLoginAt) : "Never signed in"}</dd>
          </div>
          <div>
            <dt>Password Setup Status</dt>
            <dd>
              {!user
                ? "Not Provisioned"
                : user.mustChangePassword || user.passwordChangeRequired
                  ? "Pending First-Login Setup"
                  : "Completed"}
            </dd>
          </div>
          <div>
            <dt>Last Password Change</dt>
            <dd>{user?.passwordChangedAt ? formatTimestamp(user.passwordChangedAt) : "Not changed yet"}</dd>
          </div>
          <div>
            <dt>Verified Recovery Email</dt>
            <dd>
              {user?.recoveryEmail
                ? `${user.recoveryEmail} (${user.recoveryEmailVerified ? "Verified" : "Unverified"})`
                : "School-assisted office reset only"}
            </dd>
          </div>
        </dl>

        {!allowReset && !allowManage && (
          <small className="muted">
            You have read-only visibility. Resetting passwords or changing account
            activation requires Super Admin or explicit Clerk account permissions.
          </small>
        )}
      </div>

      {actionModal && (
        <Modal
          title={
            actionModal === "reset"
              ? "Reset Student Password"
              : actionModal === "provision"
                ? "Provision Student Account"
                : actionModal === "deactivate"
                  ? "Deactivate Student Account"
                  : actionModal === "activate"
                    ? "Activate Student Account"
                    : actionModal === "requirePasswordChange"
                      ? "Require Mandatory Password Change"
                      : "Revoke Active Student Sessions"
          }
          onClose={() => setActionModal("")}
        >
          <form onSubmit={submitAction} style={{ display: "grid", gap: 12 }}>
            <p className="muted" style={{ margin: 0 }}>
              Student: <strong>{student.name}</strong> ({student.studentId || student.admission})
            </p>

            {actionModal === "reset" && (
              <>
                <div className="callout" style={{ display: "flex", gap: 8 }}>
                  <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                  <span style={{ fontSize: 13 }}>
                    Resetting issues a new unique temporary password, revokes all active
                    student sessions, and forces a password change at next sign-in.
                  </span>
                </div>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={identityVerified}
                    onChange={(e) => setIdentityVerified(e.target.checked)}
                    required
                  />
                  I have verified the student&apos;s and/or authorised guardian&apos;s identity
                </label>
              </>
            )}

            <Field label="Administrative Audit Reason *">
              <textarea
                required
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Guardian verified in person at school office"
              />
            </Field>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <div className="actions between">
              <Button onClick={() => setActionModal("")} disabled={busy}>
                Cancel
              </Button>
              <Button kind="primary" type="submit" disabled={busy}>
                {busy ? "Processing…" : "Confirm"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {issuedCredentials && (
        <StudentCredentialsSuccessModal
          data={issuedCredentials}
          title="Student Temporary Login Credentials"
          onClose={() => setIssuedCredentials(null)}
        />
      )}
    </Panel>
  );
}
