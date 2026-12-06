import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  MapPin,
  BookOpen,
  Building2,
} from "lucide-react";
import { authService, homeFor } from "../../shared/services/authService.js";
import { isFirebaseConfigured } from "../../config/firebase/index.js";
import { requestStudentPasswordReset } from "../../shared/services/studentAccountService.js";
import {
  Brand,
  ThemeToggle,
  Field,
  Button,
  IconButton,
  Modal,
} from "../../shared/components/ui/index.jsx";
import { ASSETS } from "../../assets/index.js";
import { PortalSwitcher } from "../../shared/components/PortalSwitcher.jsx";
import { useAuth } from "../../shared/context/AuthContext.jsx";

export default function Login({ role = "teacher" }) {
  const { auth, setAuth, session } = useAuth(),
    loc = useLocation(),
    [id, setId] = useState(""),
    [pw, setPw] = useState(""),
    [show, setShow] = useState(false),
    [remember, setRemember] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [forgot, setForgot] = useState(false),
    [officeOpen, setOfficeOpen] = useState(false),
    [recoveryId, setRecoveryId] = useState(""),
    [recoveryBusy, setRecoveryBusy] = useState(false),
    [recoveryMessage, setRecoveryMessage] = useState(""),
    [recoveryError, setRecoveryError] = useState(""),
    [setupOpen, setSetupOpen] = useState(false),
    [setupName, setSetupName] = useState("Super Admin"),
    [setupMobile, setSetupMobile] = useState(""),
    [setupPassword, setSetupPassword] = useState(""),
    [setupError, setSetupError] = useState(""),
    [setupBusy, setSetupBusy] = useState(false);

  const isAdmin = role === "admin";
  const isClerk = role === "clerk";
  const isStudent = role === "student";
  if (auth)
    return (
      <Navigate
        to={
          loc.state?.from?.startsWith("/" + session.role + "/")
            ? loc.state.from
            : homeFor(session)
        }
        replace
      />
    );

  async function login() {
    setBusy(true);
    setError("");
    try {
      await authService.login(id, pw, remember);
      setAuth(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="login-art">
        <Brand />
        <div className="login-intro">
          <div className="login-eyebrow">
            <i />{" "}
            {isAdmin
              ? "SUPER ADMIN"
              : isClerk
                ? "CLERK OFFICE"
                : isStudent
                  ? "STUDENT"
                  : "TEACHER"}{" "}
            PORTAL
          </div>
          <h1>
            {isAdmin
              ? "School operations"
              : isClerk
                ? "Daily administration"
                : isStudent
                  ? "Your learning"
                  : "Your teaching"}
            <br />
            workspace<span>.</span>
          </h1>
          <p>
            {isAdmin
              ? "Manage people, academics and approvals,"
              : isClerk
                ? "Admissions, fees, timetables and certificates,"
                : isStudent
                  ? "Attendance, assignments, results and fees,"
                  : "Classes, attendance and assignments,"}
            <br className="desktop-only" /> together in one place.
          </p>
        </div>
        <figure className="campus-figure">
          <img
            className="campus-art"
            src={ASSETS.campus}
            alt="The academy’s palm-lined entrance and blue-windowed facade in Baraut"
            width="1855"
            height="848"
          />
          <figcaption className="campus-caption">
            <MapPin size={15} /> Mother Teresa Academy <span>•</span> Baraut
          </figcaption>
        </figure>
      </section>
      <section className="login-form-side">
        <div className="login-top">
          <PortalSwitcher />
          <ThemeToggle />
        </div>
        <div className="login-form">
          <span className="login-icon">
            <BookOpen size={24} />
          </span>
          <h2>{isStudent ? "Student Portal" : "Welcome back"}</h2>
          <p>
            {isAdmin
              ? "Sign in to your Super Admin workspace."
              : isClerk
                ? "Sign in with your Clerk Office login ID or employee ID."
                : isStudent
                  ? "Mother Teresa Academy · Sign in using your registered mobile number and password."
                  : "Sign in with your email address or employee ID."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              login();
            }}
          >
            <Field
              label={
                isAdmin
                  ? "Login ID"
                  : isStudent
                    ? "Mobile number"
                    : "Email or employee ID"
              }
            >
              <span className="input-icon">
                <Mail size={17} />
                <input
                  required
                  autoComplete="username"
                  inputMode={isStudent ? "tel" : undefined}
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  placeholder={
                    isStudent
                      ? "e.g. 9810112233"
                      : "Enter your email or employee ID"
                  }
                />
              </span>
            </Field>
            <Field label="Password">
              <span className="input-icon">
                <LockKeyhole size={17} />
                <input
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  placeholder="Enter your password"
                />
                <IconButton
                  label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </IconButton>
              </span>
            </Field>
            <div className="actions between">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Remember me
              </label>
              <a
                href="/forgot-password"
                className="text-btn"
              >
                Forgot password?
              </a>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" kind="primary full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          {isAdmin && isFirebaseConfigured() && (
            <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setSetupError("");
                  setSetupOpen(true);
                }}
              >
                First-time setup? Initialize Super Admin
              </button>
            </div>
          )}
          {isStudent && (
            <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                className="text-btn"
                onClick={() => setOfficeOpen(true)}
              >
                <Building2 size={15} style={{ display: "inline", marginRight: 6 }} />
                Contact School Office
              </button>
            </div>
          )}
        </div>
        <div className="login-footer">
          Mother Teresa Academy{" "}
          <span>
            {isAdmin
              ? "Administration"
              : isClerk
                ? "Clerk office"
                : isStudent
                  ? "Student portal"
                  : "Teacher workspace"}
          </span>
        </div>
      </section>
      {forgot && (
        <Modal
          title="Password recovery"
          onClose={() => {
            setForgot(false);
            setRecoveryMessage("");
            setRecoveryError("");
          }}
        >
          {isStudent ? (
            <div style={{ display: "grid", gap: 12 }}>
              <p>
                Enter your registered mobile number to check for a verified recovery
                email, or visit the Mother Teresa Academy School Office with your
                parent or guardian for an identity-verified password reset.
              </p>
              <form
                style={{ display: "grid", gap: 10 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  setRecoveryBusy(true);
                  setRecoveryError("");
                  setRecoveryMessage("");
                  try {
                    const res = await requestStudentPasswordReset(recoveryId);
                    setRecoveryMessage(res.message);
                  } catch (err) {
                    setRecoveryError(err.message);
                  } finally {
                    setRecoveryBusy(false);
                  }
                }}
              >
                <Field label="Registered Mobile Number">
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    value={recoveryId}
                    onChange={(e) => setRecoveryId(e.target.value)}
                    placeholder="e.g. 9810112233"
                  />
                </Field>
                {recoveryError && (
                  <p className="error" role="alert">
                    {recoveryError}
                  </p>
                )}
                {recoveryMessage && (
                  <div className="callout">{recoveryMessage}</div>
                )}
                <div className="actions between">
                  <Button type="submit" kind="primary" disabled={recoveryBusy}>
                    {recoveryBusy ? "Checking…" : "Send Recovery Instructions"}
                  </Button>
                  <Button onClick={() => setForgot(false)}>Back to sign in</Button>
                </div>
              </form>
            </div>
          ) : (
            <>
              <p>
                {isAdmin
                  ? "Use the Google-verified Forgot Password flow or contact technical support if you need Super Admin access restored."
                  : "Contact the School Administrator to reset your staff account credentials or issue new login details."}
              </p>
              <Button onClick={() => setForgot(false)}>Back to sign in</Button>
            </>
          )}
        </Modal>
      )}
      {officeOpen && (
        <Modal
          title="Contact School Office"
          onClose={() => setOfficeOpen(false)}
        >
          <div style={{ display: "grid", gap: 10 }}>
            <p>
              Mother Teresa Academy Student Portal accounts are provisioned by the
              Administrative Office during admission.
            </p>
            <div className="callout">
              <strong>School-Assisted Password Reset:</strong> If you forgot your
              password or do not have a verified recovery email, please visit the
              School Office with your parent/guardian and School ID Card. Only
              Super Admin or authorised Office Clerks can issue new temporary
              login credentials after verifying your identity.
            </div>
            <Button kind="primary" onClick={() => setOfficeOpen(false)}>
              Back to Student Login
            </Button>
          </div>
        </Modal>
      )}
      {setupOpen && (
        <Modal
          title="Initialize Super Admin"
          onClose={() => setSetupOpen(false)}
        >
          <form
            style={{ display: "grid", gap: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setSetupError("");
              setSetupBusy(true);
              try {
                await authService.bootstrapSuperAdmin({
                  name: setupName,
                  loginId: "admin",
                  mobile: setupMobile,
                  password: setupPassword,
                });
                setAuth(true);
                setSetupOpen(false);
              } catch (err) {
                setSetupError(err?.message || "Failed to initialize Super Admin.");
              } finally {
                setSetupBusy(false);
              }
            }}
          >
            <p className="muted">
              Only available once on an empty Firebase project. Login ID will be{" "}
              <b>admin</b>. After creation, you will link your Google account
              for recovery.
            </p>
            <Field label="Full Name">
              <input
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                required
              />
            </Field>
            <Field label="Admin Mobile Number (10 digits, for Google recovery)">
              <input
                type="tel"
                placeholder="10-digit mobile e.g. 9810112233"
                value={setupMobile}
                onChange={(e) => setSetupMobile(e.target.value)}
                required
              />
            </Field>
            <Field label="Super Admin Password (min 8 chars)">
              <input
                type="password"
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                required
              />
            </Field>
            {setupError && <p className="error">{setupError}</p>}
            <Button type="submit" kind="primary" disabled={setupBusy}>
              {setupBusy ? "Creating..." : "Create Super Admin"}
            </Button>
          </form>
        </Modal>
      )}
    </main>
  );
}
