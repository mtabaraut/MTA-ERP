import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, Mail, AlertCircle, CheckCircle2, ArrowLeft } from "lucide-react";
import { Brand, Panel, ThemeToggle } from "@/shared/components/ui/index.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import { authService } from "@/shared/services/authService.js";
import { isFirebaseConfigured } from "@/config/firebase/index.js";
import { evaluatePasswordStrength } from "@/shared/utils/passwordPolicy.js";

export default function GoogleForgotPasswordPage() {
  const { notify } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState("verify"); // "verify" | "reset" | "done"
  const [mobile, setMobile] = useState("");
  const [demoGoogleEmail, setDemoGoogleEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const strength = evaluatePasswordStrength(newPassword);

  useEffect(() => {
    let active = true;
    authService
      .consumeGoogleRedirectResult("recovery")
      .then((res) => {
        if (!active || !res?.ok) return;
        if (res.mobile) setMobile(res.mobile);
        setStep("reset");
      })
      .catch((err) => {
        if (active) {
          setError(
            err?.message ||
              "This Google account does not match the registered ERP account.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleVerifyGoogle = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await authService.verifyGoogleForRecovery({
        mobile,
        googleEmail: isFirebaseConfigured() ? "" : demoGoogleEmail,
      });
      if (res?.redirected) return;
      setStep("reset");
    } catch (err) {
      setError(
        err?.message ||
          "This Google account does not match the registered ERP account.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await authService.resetPasswordAfterGoogleRecovery({
        mobile,
        newPassword,
      });
      setStep("done");
      notify("Password updated successfully. Please sign in.", "success");
      setTimeout(() => {
        navigate("/teacher/login", { replace: true });
      }, 1500);
    } catch (err) {
      setError(err?.message || "Failed to reset password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="portal-placeholder">
      <header className="portal-placeholder-bar">
        <Brand />
        <ThemeToggle />
      </header>
      <section className="portal-placeholder-body">
        <Panel className="portal-placeholder-card" style={{ maxWidth: 480 }}>
          <div className="padded portal-placeholder-content">
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.5rem" }}>
              <KeyRound size={26} />
              <h1 style={{ margin: 0 }}>Recover Password</h1>
            </div>

            {step === "verify" && (
              <form onSubmit={handleVerifyGoogle}>
                <p className="muted" style={{ marginBottom: "1rem" }}>
                  Enter your registered 10-digit mobile number and verify with
                  your linked Google account.
                </p>
                <div className="field" style={{ marginBottom: "1rem" }}>
                  <label htmlFor="recovery-mobile">Registered Mobile Number</label>
                  <input
                    id="recovery-mobile"
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    disabled={busy}
                  />
                </div>
                {!isFirebaseConfigured() && (
                  <div className="field" style={{ marginBottom: "1rem" }}>
                    <label htmlFor="recovery-google-email">
                      Linked Google Email (Local / Test Mode)
                    </label>
                    <input
                      id="recovery-google-email"
                      type="email"
                      required
                      placeholder="linked@gmail.com"
                      value={demoGoogleEmail}
                      onChange={(e) => setDemoGoogleEmail(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                )}
                {error && (
                  <div className="alert error" role="alert" style={{ marginBottom: "1rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <AlertCircle size={16} />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  className="btn primary"
                  style={{ width: "100%", justifyContent: "center" }}
                  disabled={busy}
                >
                  <Mail size={16} />
                  {busy ? "Verifying with Google..." : "Verify with Google"}
                </button>
              </form>
            )}

            {step === "reset" && (
              <form onSubmit={handleResetPassword}>
                <p className="muted" style={{ marginBottom: "1rem" }}>
                  Google verification succeeded. Set a new password for your
                  account.
                </p>
                <div className="field" style={{ marginBottom: "0.75rem" }}>
                  <label htmlFor="new-recovery-password">New Password</label>
                  <input
                    id="new-recovery-password"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={busy}
                  />
                  {newPassword && (
                    <small className="muted">
                      Strength: {strength.label}
                    </small>
                  )}
                </div>
                <div className="field" style={{ marginBottom: "1rem" }}>
                  <label htmlFor="confirm-recovery-password">Confirm New Password</label>
                  <input
                    id="confirm-recovery-password"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={busy}
                  />
                </div>
                {error && (
                  <div className="alert error" role="alert" style={{ marginBottom: "1rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <AlertCircle size={16} />
                    <span>{error}</span>
                  </div>
                )}
                <button
                  type="submit"
                  className="btn primary"
                  style={{ width: "100%", justifyContent: "center" }}
                  disabled={busy}
                >
                  {busy ? "Updating Password..." : "Set New Password"}
                </button>
              </form>
            )}

            {step === "done" && (
              <div style={{ textAlign: "center", padding: "1rem 0" }}>
                <CheckCircle2 size={36} style={{ marginBottom: "0.5rem" }} />
                <p>Your password has been updated. Redirecting to login...</p>
              </div>
            )}

            <div style={{ marginTop: "1rem" }}>
              <Link to="/teacher/login" className="btn ghost" style={{ paddingLeft: 0 }}>
                <ArrowLeft size={16} />
                Back to Login
              </Link>
            </div>
          </div>
        </Panel>
      </section>
    </main>
  );
}
