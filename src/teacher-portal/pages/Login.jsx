import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  MonitorPlay,
  MapPin,
  BookOpen,
} from "lucide-react";
import { authService, homeFor } from "../../shared/services/authService.js";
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
import {
  DEMO_CLERK_IDENTITY,
  DEMO_STUDENT_IDENTITY,
} from "../../shared/constants/demoAuth.js";
import { demoIdentity } from "../data/seed.js";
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
    [forgot, setForgot] = useState(false);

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

  async function login(demo) {
    setBusy(true);
    setError("");
    try {
      const demoArg =
        demo && !isAdmin
          ? isClerk
            ? "clerk"
            : isStudent
              ? "student"
              : true
          : false;
      await authService.login(
        demo && isAdmin ? "admin" : id,
        demo && isAdmin ? "AdminDemo1" : pw,
        remember,
        demoArg,
      );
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
          <h2>Welcome back</h2>
          <p>
            {isAdmin
              ? "Sign in to your Super Admin workspace."
              : isClerk
                ? "Sign in with your Clerk Office login ID or employee ID."
                : isStudent
                  ? "Sign in with your Admission Number or student login ID."
                  : "Sign in with your school demo account."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              login(false);
            }}
          >
            <Field
              label={
                isAdmin
                  ? "Login ID"
                  : isStudent
                    ? "Admission number or login ID"
                    : "Email or employee ID"
              }
            >
              <span className="input-icon">
                <Mail size={17} />
                <input
                  required
                  autoComplete="username"
                  value={id}
                  onChange={(e) => setId(e.target.value)}
                  placeholder={
                    isStudent
                      ? "Enter admission number or login ID"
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
              <button
                type="button"
                className="text-btn"
                onClick={() => setForgot(true)}
              >
                Forgot password?
              </button>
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
          <div className="divider-label">
            <i />
            or explore the demo
            <i />
          </div>
          <Button
            kind="full"
            icon={MonitorPlay}
            disabled={busy}
            onClick={() => login(true)}
          >
            Open demo dashboard
          </Button>
          <small className="demo-note">
            Prototype authentication · Synthetic records saved in this browser.
          </small>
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
        <Modal title="Password recovery" onClose={() => setForgot(false)}>
          <p>
            {isStudent
              ? "Contact the school office or class teacher to reset your prototype student credentials. Public self-registration is disabled."
              : "School password recovery will be available after Firebase Authentication is connected."}
          </p>
          <div className="callout">
            Demo login ID{" "}
            <b>
              {isAdmin
                ? "admin"
                : isClerk
                  ? DEMO_CLERK_IDENTITY.loginId
                  : isStudent
                    ? DEMO_STUDENT_IDENTITY.loginId
                    : demoIdentity.employeeId}
            </b>
            <br />
            Demo password{" "}
            <b>
              {isAdmin
                ? "AdminDemo1"
                : isClerk
                  ? DEMO_CLERK_IDENTITY.password
                  : isStudent
                    ? DEMO_STUDENT_IDENTITY.password
                    : demoIdentity.password}
            </b>
          </div>
          <Button onClick={() => setForgot(false)}>Back to sign in</Button>
        </Modal>
      )}
    </main>
  );
}
