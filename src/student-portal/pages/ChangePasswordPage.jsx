import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  Brand,
  Button,
  Field,
  IconButton,
  PageHeader,
  Panel,
  StatusBadge,
  ThemeToggle,
} from "../../shared/components/ui/index.jsx";
import { authService } from "../../shared/services/authService.js";
import { useAuth } from "../../shared/context/AuthContext.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
import {
  MIN_STUDENT_PASSWORD_LENGTH,
  evaluatePasswordStrength,
} from "../../shared/utils/passwordPolicy.js";

function PasswordInput({ label, value, onChange, autoComplete, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label}>
      <span className="input-icon">
        <LockKeyhole size={17} />
        <input
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        <IconButton
          label={visible ? `Hide ${label}` : `Show ${label}`}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </IconButton>
      </span>
    </Field>
  );
}

export function StudentPasswordForm({
  studentId = "",
  mandatory = false,
  onSuccess,
}) {
  const { notify } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const strength = useMemo(
    () =>
      evaluatePasswordStrength(newPassword, {
        minLength: MIN_STUDENT_PASSWORD_LENGTH,
        currentPassword,
        forbidValues: [studentId],
      }),
    [newPassword, currentPassword, studentId],
  );

  const matchesConfirmation =
    Boolean(confirmPassword) && newPassword === confirmPassword;

  const strengthColor =
    strength.label === "Strong"
      ? "#15803d"
      : strength.label === "Good"
        ? "#0284c7"
        : strength.label === "Fair"
          ? "#d97706"
          : "#dc2626";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    if (!strength.valid) {
      setError(
        `Password must be at least ${MIN_STUDENT_PASSWORD_LENGTH} characters, include letters and a number/symbol, and avoid common words or reusing the temporary password.`,
      );
      return;
    }

    setBusy(true);
    try {
      await authService.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      notify("Password updated cleanly. Your Student Portal account is active.");
      onSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
      {mandatory && (
        <div
          className="callout"
          style={{ display: "flex", gap: 10, alignItems: "flex-start" }}
        >
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13 }}>
            <strong>Password Setup Required:</strong> For your security, set a new
            personal password before opening your Student Dashboard, marks, or fee
            records.
          </div>
        </div>
      )}

      <PasswordInput
        label="Current password"
        value={currentPassword}
        onChange={setCurrentPassword}
        autoComplete="current-password"
        placeholder="Enter your temporary or current password"
      />

      <PasswordInput
        label="New password"
        value={newPassword}
        onChange={setNewPassword}
        autoComplete="new-password"
        placeholder={`Minimum ${MIN_STUDENT_PASSWORD_LENGTH} characters`}
      />

      <div style={{ display: "grid", gap: 6 }}>
        <div className="actions between" style={{ fontSize: 12 }}>
          <span className="muted">Password strength</span>
          <strong style={{ color: newPassword ? strengthColor : "var(--muted)" }}>
            {newPassword ? strength.label : "Not entered"}
          </strong>
        </div>
        <div
          style={{
            height: 6,
            borderRadius: 999,
            background: "var(--border)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${Math.min(100, (strength.score / 6) * 100)}%`,
              background: strengthColor,
              transition: "width 0.2s ease",
            }}
          />
        </div>
      </div>

      <PasswordInput
        label="Confirm new password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        placeholder="Re-enter your new password"
      />

      {confirmPassword && !matchesConfirmation && (
        <p className="error" role="alert">
          Confirmation does not match the new password.
        </p>
      )}

      <div
        style={{
          padding: 12,
          borderRadius: 10,
          border: "1px solid var(--border)",
          background: "var(--page)",
          display: "grid",
          gap: 6,
          fontSize: 13,
        }}
      >
        <strong style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.04em" }}>
          Password requirements
        </strong>
        {[
          [strength.checks.hasMinLength, `At least ${MIN_STUDENT_PASSWORD_LENGTH} characters`],
          [
            strength.checks.hasLetter && strength.checks.hasDigitOrSymbol,
            "Contains letters and at least one number or symbol",
          ],
          [strength.checks.notCommon, "Avoids common passwords or your mobile number / Student ID"],
          [strength.checks.notReused, "Different from your temporary password"],
          [matchesConfirmation, "New password and confirmation match"],
        ].map(([ok, text]) => (
          <div
            key={text}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: ok ? "#15803d" : "var(--muted)",
            }}
          >
            <CheckCircle2 size={14} />
            <span>{text}</span>
          </div>
        ))}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <Button kind="primary" type="submit" icon={KeyRound} disabled={busy}>
        {busy ? "Updating Password…" : "Change Password"}
      </Button>
    </form>
  );
}

export default function ChangePasswordPage({ mandatory = false }) {
  const { session, setAuth } = useAuth();
  const navigate = useNavigate();

  function handleCompleted() {
    setAuth(true);
    navigate("/student/dashboard", { replace: true });
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "var(--page)",
        padding: "24px 16px",
        display: "grid",
        alignContent: "start",
        gap: 20,
      }}
    >
      <div
        style={{
          maxWidth: 560,
          width: "100%",
          margin: "0 auto",
          display: "grid",
          gap: 16,
        }}
      >
        <div className="actions between">
          <Brand />
          <div className="actions">
            <ThemeToggle />
            <Button
              icon={LogOut}
              onClick={() => {
                authService.logout();
                window.location.replace("/student/login");
              }}
            >
              Sign out
            </Button>
          </div>
        </div>

        <PageHeader
          title="Change Student Password"
          subtitle={
            session?.studentId
              ? `Mobile Student ID: ${session.studentId}`
              : "Set a private password for your Student Portal account"
          }
          action={
            <StatusBadge tone={mandatory ? "amber" : "blue"}>
              <ShieldCheck size={13} />{" "}
              {mandatory ? "First-Login Setup" : "Security"}
            </StatusBadge>
          }
        />

        <Panel title="Update Password">
          <div className="padded">
            <StudentPasswordForm
              studentId={session?.studentId || ""}
              mandatory={mandatory}
              onSuccess={handleCompleted}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}
