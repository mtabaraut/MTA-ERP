import { schoolConfiguration } from "../../shared/database/defaults.js";
import { useState } from "react";
import AccountSecuritySection from "@/shared/components/auth/AccountSecuritySection.jsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, ShieldCheck, GraduationCap, FileSpreadsheet } from "lucide-react";
import { authService } from "../../shared/services/authService.js";
import { schoolSettings } from "../../shared/services/adminService.js";
import {
  Button,
  Field,
  PageHeader,
  Panel,
} from "../../shared/components/ui/index.jsx";
import { PasswordForm } from "../../shared/components/PasswordForm.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
export function PortalAccess({ db }) {
  const [params] = useSearchParams(),
    [id, setId] = useState(params.get("teacher") || db.teachers[0]?.id || ""),
    [mode, setMode] = useState("Preview"),
    [clerkId, setClerkId] = useState(
      params.get("clerk") || db.clerks?.[0]?.id || "",
    ),
    [clerkMode, setClerkMode] = useState("Preview"),
    [error, setError] = useState(""),
    go = useNavigate();
  return (
    <>
      <PageHeader
        title="Portal access"
        subtitle="Open teacher or clerk workspaces using your administrator account."
      />
      <Panel title="Teacher workspace" icon={GraduationCap}>
        <form
          className="padded"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await authService.openTeacher(id, mode);
              go("/teacher/dashboard");
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <Field label="Select teacher">
            <select value={id} onChange={(e) => setId(e.target.value)} required>
              {db.teachers.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.name} · {t.employeeId}
                </option>
              ))}
            </select>
          </Field>
          <div className="access-modes">
            {[
              [
                "Preview",
                Eye,
                "View assigned classes, submissions and records in read-only mode.",
              ],
              [
                "Administrative",
                ShieldCheck,
                "Make authorised changes with your identity recorded in the audit log.",
              ],
            ].map(([m, Icon, desc]) => (
              <label key={m} className={mode === m ? "selected" : ""}>
                <Icon size={22} />
                <input
                  type="radio"
                  name="mode"
                  checked={mode === m}
                  onChange={() => setMode(m)}
                />
                <strong>{m} Mode</strong>
                <small>{desc}</small>
              </label>
            ))}
          </div>
          {error && <p className="error">{error}</p>}
          <Button kind="primary" type="submit">
            Open Teacher Portal
          </Button>
        </form>
      </Panel>
      <Panel title="Clerk workspace" icon={FileSpreadsheet}>
        <form
          className="padded"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await authService.openClerk(clerkId, clerkMode);
              go("/clerk/dashboard");
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <Field label="Select clerk">
            <select
              value={clerkId}
              onChange={(e) => setClerkId(e.target.value)}
              required
            >
              {(db.clerks || [])
                .filter((c) => c.status !== "Archived")
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name} · {c.employeeId}
                  </option>
                ))}
            </select>
          </Field>
          <div className="access-modes">
            {[
              [
                "Preview",
                Eye,
                "Inspect student records, fee ledgers, timetables and notices in read-only mode.",
              ],
              [
                "Administrative",
                ShieldCheck,
                "Operate Clerk modules within configured clerk permissions and record actions in the audit log.",
              ],
            ].map(([m, Icon, desc]) => (
              <label key={m} className={clerkMode === m ? "selected" : ""}>
                <Icon size={22} />
                <input
                  type="radio"
                  name="clerkMode"
                  checked={clerkMode === m}
                  onChange={() => setClerkMode(m)}
                />
                <strong>{m} Mode</strong>
                <small>{desc}</small>
              </label>
            ))}
          </div>
          {error && <p className="error">{error}</p>}
          <Button kind="primary" type="submit" disabled={!clerkId}>
            Open Clerk Portal
          </Button>
        </form>
      </Panel>
      <Panel title="Student and clerk previews">
        <form
          className="form-grid padded"
          onSubmit={async (e) => {
            e.preventDefault();
            const choice = new FormData(e.currentTarget).get("profile");
            const [role, id] = choice.split("/");
            try {
              await authService.openPlaceholder(role, id);
              go("/" + role);
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <Field label="Student or clerk">
            <select name="profile" required>
              <option value="">Select a profile</option>
              {["clerk", "student"].map((role) => (
                <optgroup
                  key={role}
                  label={role === "student" ? "Students" : "Clerks"}
                >
                  {db[role === "student" ? "students" : "clerks"].map((r) => (
                    <option key={r.id} value={role + "/" + r.id}>
                      {r.name} · {r.employeeId || r.admission}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Button type="submit">Preview portal</Button>
        </form>
      </Panel>
      <AccountSecuritySection />
    </>
  );
}
export function Settings({ db, account }) {
  const { settings, staffAttendancePolicy } = schoolConfiguration(db);
  const { notify } = useToast(),
    [error, setError] = useState("");
  return (
    <>
      <PageHeader title={account ? "Account settings" : "School settings"} />
      <Panel
        title={account ? "Change your password" : "School configuration"}
      >
        <div className="padded">
          {account ? (
            <PasswordForm />
          ) : (
            <form
              className="form-grid"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.currentTarget)),
                  reason = f.reason;
                delete f.reason;
                try {
                  await schoolSettings(f, reason);
                  notify("School settings updated");
                  setError("");
                } catch (ex) {
                  setError(ex.message);
                }
              }}
            >
              {[
                ["schoolName", "School name", "text"],
                ["workingDays", "Working week", "text"],
                ["scheduledStart", "Staff start time", "time"],
                ["scheduledEnd", "Staff end time", "time"],
              ].map(([k, l, t]) => (
                <Field label={l} key={k}>
                  <input
                    name={k}
                    type={t}
                    defaultValue={db.settings?.[k] ?? db.staffAttendancePolicy?.[k] ?? settings[k] ?? staffAttendancePolicy[k] ?? ""}
                    required
                  />
                </Field>
              ))}
              <Field label="School timezone">
                <input readOnly value={settings.timeZone} />
              </Field>
              <Field label="Reason for change">
                <input name="reason" required />
              </Field>
              {error && <p className="error">{error}</p>}
              <Button type="submit" kind="primary">
                Confirm settings
              </Button>
            </form>
          )}
        </div>
      </Panel>
      {account && <AccountSecuritySection />}
    </>
  );
}
