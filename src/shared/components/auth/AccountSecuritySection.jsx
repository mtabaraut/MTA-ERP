import { useState } from "react";
import { ShieldCheck, KeyRound, Mail, CheckCircle2, AlertCircle } from "lucide-react";
import { Panel } from "@/shared/components/ui/index.jsx";
import { useAuth } from "@/shared/context/AuthContext.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import { authService } from "@/shared/services/authService.js";
import { isFirebaseConfigured } from "@/config/firebase/index.js";
import { evaluatePasswordStrength } from "@/shared/utils/passwordPolicy.js";

export default function AccountSecuritySection() {
  const { session, refresh } = useAuth();
  const { notify } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [demoGoogleEmail, setDemoGoogleEmail] = useState(session?.googleEmail || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (!session) return null;

  const strength = evaluatePasswordStrength(newPassword);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refresh();
      setSuccess("Password updated successfully.");
      notify("Password updated successfully.", "success");
    } catch (err) {
      setError(err?.message || "Failed to update password.");
    } finally {
      setBusy(false);
    }
  };

  const handleLinkOrUpdateGoogle = async () => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await authService.linkGoogleAccount(
        isFirebaseConfigured() ? {} : { googleEmail: demoGoogleEmail },
      );
      await refresh();
      setSuccess("Google recovery account updated.");
      notify("Google recovery account updated.", "success");
    } catch (err) {
      setError(err?.message || "Failed to link Google account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <div className="padded" style={{ display: "grid", gap: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <ShieldCheck size={20} />
          <h3 style={{ margin: 0 }}>Account Security & Recovery</h3>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
          <div>
            <small className="muted">Registered Mobile</small>
            <div><strong>{session.loginMobile || session.studentId || "—"}</strong></div>
          </div>
          <div>
            <small className="muted">Role</small>
            <div style={{ textTransform: "capitalize" }}><strong>{session.role}</strong></div>
          </div>
          <div>
            <small className="muted">Google Recovery</small>
            <div>
              {session.googleLinked ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                  <CheckCircle2 size={14} />
                  {session.googleEmail || "Linked"}
                </span>
              ) : (
                <span className="muted">Pending</span>
              )}
            </div>
          </div>
          <div>
            <small className="muted">Last Password Change</small>
            <div>
              {session.passwordChangedAt
                ? new Date(session.passwordChangedAt).toLocaleDateString()
                : "Initial password active"}
            </div>
          </div>
        </div>

        <div style={{ borderTop: "1px solid var(--border, #e2e8f0)", paddingTop: "1rem" }}>
          <h4 style={{ margin: "0 0 0.5rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Mail size={16} />
            Google Recovery Account
          </h4>
          {!isFirebaseConfigured() && (
            <div className="field" style={{ maxWidth: 360, marginBottom: "0.75rem" }}>
              <label htmlFor="security-google-email">Google Email (Local / Test Mode)</label>
              <input
                id="security-google-email"
                type="email"
                placeholder="recovery@gmail.com"
                value={demoGoogleEmail}
                onChange={(e) => setDemoGoogleEmail(e.target.value)}
                disabled={busy}
              />
            </div>
          )}
          <button
            type="button"
            className="btn secondary"
            onClick={handleLinkOrUpdateGoogle}
            disabled={busy}
          >
            {session.googleLinked ? "Manage Recovery Account" : "Link Google Account"}
          </button>
        </div>

        <form onSubmit={handleChangePassword} style={{ borderTop: "1px solid var(--border, #e2e8f0)", paddingTop: "1rem" }}>
          <h4 style={{ margin: "0 0 0.75rem 0", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <KeyRound size={16} />
            Change Password (Optional)
          </h4>
          <div style={{ display: "grid", gap: "0.75rem", maxWidth: 360 }}>
            <div className="field">
              <label htmlFor="sec-current-password">Current Password</label>
              <input
                id="sec-current-password"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="field">
              <label htmlFor="sec-new-password">New Password</label>
              <input
                id="sec-new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={busy}
              />
              {newPassword && <small className="muted">Strength: {strength.label}</small>}
            </div>
            <div className="field">
              <label htmlFor="sec-confirm-password">Confirm New Password</label>
              <input
                id="sec-confirm-password"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={busy}
              />
            </div>
          </div>

          {error && (
            <div className="alert error" role="alert" style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="alert success" role="status" style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <CheckCircle2 size={16} />
              <span>{success}</span>
            </div>
          )}

          <button type="submit" className="btn primary" style={{ marginTop: "0.75rem" }} disabled={busy}>
            {busy ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </Panel>
  );
}
