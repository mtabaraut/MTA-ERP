import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  UserRound,
  Pencil,
  Camera,
  Settings2,
  Mail,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Bell,
  KeyRound,
  Globe,
} from "lucide-react";
import {
  PageHeader,
  Panel,
  Button,
  Modal,
  FormInput,
  SelectInput,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { displayDate } from "../../shared/utils/dates.js";
import { uploadImage } from "../../shared/services/fileService.js";
import { isCloudinaryConfigured } from "../../config/cloudinary/index.js";
import { useTeacherPortal } from "../hooks/useTeacherPortal.js";
import { classInfo } from "../utils/records.js";
import { teacherService } from "../services/teacherService.js";

export default function Profile() {
  const { db, photo, setPhoto, run, notify } = useTeacherPortal(),
    t = db.teachers[0],
    [edit, setEdit] = useState(false),
    [email, setEmail] = useState(t.email),
    [phone, setPhone] = useState(t.phone),
    [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader
        title="My profile"
        subtitle="Your teaching profile and school contact details."
      >
        <Link className="btn" to="/teacher/settings">
          <Settings2 size={16} />
          Account settings
        </Link>
      </PageHeader>
      <div className="profile-banner">
        <img src={photo || t.photo} alt={t.name} />
        <div>
          <span className="hero-label">FACULTY PROFILE</span>
          <h2>{t.name}</h2>
          <p>{t.designation}</p>
          <small>
            {t.employeeId} · {t.department}
          </small>
        </div>
      </div>
      <div className="dashboard-grid">
        <Panel
          title="Employment details"
          icon={UserRound}
          action={<StatusBadge>Read-only</StatusBadge>}
        >
          <dl className="details padded">
            {[
              ["Employee ID", t.employeeId],
              ["Designation", t.designation],
              ["Department", t.department],
              ["Qualifications", t.qualifications],
              ["Experience", t.experience],
              [
                "Joining date",
                displayDate(t.joined, {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <div>
          <Panel
            title="Contact information"
            icon={Mail}
            action={
              <button
                className="text-btn"
                onClick={() => {
                  setEmail(t.email);
                  setPhone(t.phone);
                  setEdit(true);
                }}
              >
                <Pencil size={14} />
                Edit
              </button>
            }
          >
            <dl className="details padded">
              <div>
                <dt>Email</dt>
                <dd>{t.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{t.phone}</dd>
              </div>
            </dl>
          </Panel>
          <Panel title="Profile photograph" icon={Camera}>
            <div className="padded">
              <label className="file-pick">
                <Camera size={16} />
                {busy ? "Uploading image…" : "Upload profile image"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={busy}
                  onChange={async (e) => {
                    const f = e.target.files[0];
                    e.target.value = "";
                    if (!f) return;
                    setBusy(true);
                    try {
                      const uploaded = await uploadImage(f, {
                        folder: "mta-erp/profiles",
                      });
                      const url = uploaded.secureUrl || uploaded.url;
                      if (!url) throw Error("Choose a supported image.");
                      setPhoto(url);
                      await run(
                        teacherService.updatePhoto(url),
                        isCloudinaryConfigured()
                          ? "Profile image uploaded to Cloudinary"
                          : "Profile image preview updated",
                      );
                    } catch (err) {
                      notify(err.message, true);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
              <small>
                {isCloudinaryConfigured()
                  ? "Images are uploaded to Cloudinary and saved to your profile."
                  : "Local preview for this session. Configure Cloudinary in .env.local for permanent uploads."}
              </small>
            </div>
          </Panel>
        </div>
        <Panel title="Teaching assignments" icon={BookOpen}>
          {db.classes.map((x) => {
            const c = classInfo(db, x.id);
            return (
              <Link
                className="mini-row"
                to={"/teacher/classes/" + c.id}
                key={c.id}
              >
                <strong>{c.label}</strong>
                <small>{c.subject.name}</small>
              </Link>
            );
          })}
        </Panel>
      </div>
      {edit && (
        <Modal title="Edit contact information" onClose={() => setEdit(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              if (
                await run(
                  teacherService.updateContact(email, phone),
                  "Contact details saved",
                )
              )
                setEdit(false);
              setBusy(false);
            }}
          >
            <FormInput
              label="Contact email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <FormInput
              label="Phone number"
              type="tel"
              pattern="[+]?[0-9\s\(\)\-]{7,20}"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <small>Your demo sign-in ID stays the same.</small>
            <Button type="submit" kind="primary" disabled={busy}>
              Save contact details
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Settings() {
  const { db, run, theme, setTheme } = useTeacherPortal(),
    [params, setParams] = useSearchParams();
  const teacher = db.teachers[0];

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Manage appearance, language architecture, notifications and demo session details."
      />
      <Panel title="Appearance" icon={Sun}>
        <div className="setting-row">
          <div>
            <h3>Workspace theme</h3>
            <small>
              Choose Light, Dark, or follow your operating system preference.
            </small>
          </div>
          <div className="segmented">
            {[
              [Sun, "light", "Light"],
              [Moon, "dark", "Dark"],
              [Monitor, "system", "System"],
            ].map(([Icon, t, label]) => (
              <button
                key={t}
                aria-pressed={theme === t}
                onClick={() => setTheme(t)}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <div>
            <h3>
              <Globe size={15} style={{ display: "inline", marginRight: 6 }} />
              Interface language
            </h3>
            <small>
              Preference saved locally; multi-language packs require Phase 4
              localization setup.
            </small>
          </div>
          <SelectInput
            label="Interface language"
            value={db.preferences.language || "en-IN"}
            onChange={(val) =>
              run(
                teacherService.preference("language", val),
                "Language preference saved",
              )
            }
            options={[
              ["en-IN", "English (India)"],
              ["en-US", "English (International)"],
              ["hi-IN", "Hindi (Planned)"],
            ]}
          />
        </div>
      </Panel>

      <Panel title="Notification preferences" icon={Bell}>
        {[
          ["school", "School notices"],
          ["attendance", "Student attendance reminders"],
          ["homework", "Homework deadlines"],
          ["timetable", "Timetable updates"],
          ["syllabus", "Syllabus progress & delays"],
          ["examinations", "Examination & marks deadlines"],
          ["calendar", "Academic calendar reminders"],
          ["tasks", "Assigned tasks & deadlines"],
          ["leave", "Leave approval updates"],
          ["communication", "Parent messages & PTMs"],
          ["staffAttendance", "Staff attendance corrections"],
        ].map(([k, label]) => (
          <div className="setting-row" key={k}>
            <span>{label}</span>
            <button
              role="switch"
              aria-checked={db.preferences[k] !== false}
              aria-label={label}
              className="switch"
              onClick={() =>
                run(
                  teacherService.preference(k, !(db.preferences[k] !== false)),
                  "Notification preference saved",
                )
              }
            >
              <i />
            </button>
          </div>
        ))}
      </Panel>

      <Panel title="Account & session" icon={ShieldCheck}>
        <div className="setting-row">
          <div>
            <h3>Active demo session</h3>
            <small>
              Signed in as {teacher.name} ({teacher.employeeId}) · Session{" "}
              {db.academicSessions[0].name}. Sign-in is simulated locally until
              Firebase Auth is connected.
            </small>
          </div>
          <Button icon={KeyRound} onClick={() => setParams({ password: "1" })}>
            Change password
          </Button>
        </div>
        <div className="setting-row">
          <div>
            <h3>Personal contact information</h3>
            <small>
              {teacher.email} · {teacher.phone}
            </small>
          </div>
          <Link className="text-btn" to="/teacher/profile">
            Manage profile
          </Link>
        </div>
      </Panel>

      {params.has("password") && (
        <Modal title="Change password" onClose={() => setParams({})}>
          <p>
            This workspace uses a shared demo password. Personal password
            changes and email recovery will be enabled when the school connects
            Firebase Authentication.
          </p>
          <Button kind="primary" onClick={() => setParams({})}>
            Got it
          </Button>
        </Modal>
      )}
    </>
  );
}
