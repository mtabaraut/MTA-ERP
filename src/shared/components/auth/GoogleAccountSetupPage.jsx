import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, Mail, AlertCircle, LogOut } from "lucide-react";
import { Brand, Panel, ThemeToggle } from "@/shared/components/ui/index.jsx";
import { useAuth } from "@/shared/context/AuthContext.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import { authService, homeFor } from "@/shared/services/authService.js";
import { isFirebaseConfigured } from "@/config/firebase/index.js";

export default function GoogleAccountSetupPage() {
  const { session, refresh } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [demoGoogleEmail, setDemoGoogleEmail] = useState("");

  useEffect(() => {
    let active = true;
    authService
      .consumeGoogleRedirectResult("link")
      .then(async (res) => {
        if (!active || !res?.ok) return;
        await refresh();
        notify("Google recovery account linked successfully.", "success");
        navigate(homeFor({ ...session, googleLinked: true }), { replace: true });
      })
      .catch((err) => {
        if (active) setError(err?.message || "Could not complete Google linking.");
      });
    return () => {
      active = false;
    };
  }, [navigate, notify, refresh, session]);

  if (!session) {
    return null;
  }

  const handleLinkGoogle = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await authService.linkGoogleAccount(
        isFirebaseConfigured() ? {} : { googleEmail: demoGoogleEmail },
      );
      if (res?.redirected) return;
      await refresh();
      notify("Google recovery account linked successfully.", "success");
      const nextHome = homeFor({ ...session, googleLinked: true });
      navigate(nextHome, { replace: true });
    } catch (err) {
      setError(
        err?.message ||
          "Could not link Google account. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    navigate("/teacher/login", { replace: true });
  };

  return (
    <main className="portal-placeholder">
      <header className="portal-placeholder-bar">
        <Brand />
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <ThemeToggle />
          <button
            type="button"
            className="btn ghost"
            onClick={handleLogout}
            disabled={busy}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </header>
      <section className="portal-placeholder-body">
        <Panel className="portal-placeholder-card" style={{ maxWidth: 480 }}>
          <form className="padded portal-placeholder-content" onSubmit={handleLinkGoogle}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.5rem" }}>
              <ShieldCheck size={28} />
              <h1 style={{ margin: 0 }}>Secure Your Account</h1>
            </div>
            <p className="muted" style={{ marginBottom: "1rem" }}>
              Welcome{session.name ? `, ${session.name}` : ""}. Link a Google
              account once so you can recover your password anytime without OTP
              or SMS.
            </p>

            {!isFirebaseConfigured() && (
              <div className="field" style={{ marginBottom: "1rem" }}>
                <label htmlFor="demo-google-email">
                  Google Account Email (Local / Test Mode)
                </label>
                <input
                  id="demo-google-email"
                  type="email"
                  required
                  placeholder="parent.or.student@gmail.com"
                  value={demoGoogleEmail}
                  onChange={(e) => setDemoGoogleEmail(e.target.value)}
                  disabled={busy}
                />
              </div>
            )}

            {error && (
              <div
                className="alert error"
                role="alert"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  marginBottom: "1rem",
                }}
              >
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
              {busy ? "Linking Google Account..." : "Continue with Google"}
            </button>

            <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
              Privacy note: Your Google account is used solely for identity
              verification during password recovery. Your ERP mobile login
              remains unchanged.
            </p>
          </form>
        </Panel>
      </section>
    </main>
  );
}
