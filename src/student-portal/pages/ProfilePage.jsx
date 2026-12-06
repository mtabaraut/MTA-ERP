import { useState } from "react";
import { Link } from "react-router-dom";
import { FileEdit, KeyRound } from "lucide-react";
import {
  Button,
  Field,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
  StudentAvatar,
  Tabs,
} from "../../shared/components/ui/index.jsx";
import { submitProfileCorrectionRequest } from "../../shared/services/studentPortalService.js";
import { displayDate } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";

export default function ProfilePage({ workspace }) {
  const {
    student,
    studentClass,
    studentSection,
    activeSession,
    enrollments,
    guardians,
    teachers,
    teacherAssignments,
    subjects,
    classes,
    profileCorrectionRequests,
    isPreview,
  } = workspace;
  const { notify } = useToast();
  const [tab, setTab] = useState("Personal");
  const [reqOpen, setReqOpen] = useState(false);
  const [form, setForm] = useState({
    field: "phone",
    requestedValue: "",
    reason: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const classTeacherAssignment = teacherAssignments.find((a) => a.classTeacher);
  const classTeacher = classTeacherAssignment
    ? teachers.find((t) => t.id === classTeacherAssignment.teacherId)
    : null;

  const subjectNames = [
    ...new Set(
      teacherAssignments
        .map((a) => subjects.find((s) => s.id === a.subjectId)?.name)
        .filter(Boolean),
    ),
  ];

  return (
    <>
      <PageHeader
        title="My Student Profile"
        subtitle="Official school profile records managed by the administrative office."
        action={
          !isPreview && (
            <div className="actions">
              <Link to="/student/change-password">
                <Button icon={KeyRound}>Change Password</Button>
              </Link>
              <Button
                kind="primary"
                icon={FileEdit}
                onClick={() => {
                  setError("");
                  setReqOpen(true);
                }}
              >
                Request Profile Correction
              </Button>
            </div>
          )
        }
      />

      <Panel>
        <div
          className="padded"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <StudentAvatar
              name={student.name}
              index={student.roll || 0}
              photo={student.photo}
              photoId={student.photoId}
            />
            <div>
              <h2 style={{ margin: 0 }}>{student.name}</h2>
              <div className="muted" style={{ fontSize: 13 }}>
                Student ID (Mobile): <strong>{student.studentId || student.phone || "Pending"}</strong> ·
                Admission: <strong>{student.admission}</strong> · Roll{" "}
                {student.roll || "—"}
              </div>
              <div className="muted" style={{ fontSize: 13 }}>
                {studentClass?.name || "Class"}
                {studentSection?.name ? ` · Section ${studentSection.name}` : ""} ·
                Session {activeSession?.name || "—"}
              </div>
              <small className="muted">
                Official school photographs are managed solely by Admin or Office Clerk.
              </small>
            </div>
          </div>
          <StatusBadge status={student.status} />
        </div>
      </Panel>

      <Tabs
        items={["Personal", "Academic", "Parents & Guardians", "Correction Requests"]}
        value={tab}
        onChange={setTab}
      />

      {tab === "Personal" && (
        <Panel title="Personal Information">
          <div className="padded">
            <dl className="admin-details">
              <div><dt>Full Name</dt><dd>{student.name}</dd></div>
              <div><dt>Student ID (Mobile No.)</dt><dd style={{ fontFamily: "monospace", fontWeight: 700 }}>{student.studentId || student.phone || "—"}</dd></div>
              <div><dt>Admission Number</dt><dd>{student.admission}</dd></div>
              <div><dt>Admission Date</dt><dd>{student.admissionDate ? displayDate(student.admissionDate) : "—"}</dd></div>
              <div><dt>Date of Birth</dt><dd>{student.dob ? displayDate(student.dob) : "—"}</dd></div>
              <div><dt>Gender</dt><dd>{student.gender || "—"}</dd></div>
              <div><dt>Blood Group</dt><dd>{student.bloodGroup || "—"}</dd></div>
              <div><dt>House</dt><dd>{student.house || "—"}</dd></div>
              <div><dt>Registered Email</dt><dd>{student.email || "—"}</dd></div>
              <div><dt>Address</dt><dd>{student.address || "—"}</dd></div>
            </dl>
          </div>
        </Panel>
      )}

      {tab === "Academic" && (
        <Panel title="Academic Information & Enrolment History">
          <div className="padded" style={{ display: "grid", gap: 14 }}>
            <dl className="admin-details">
              <div><dt>Current Class</dt><dd>{studentClass?.name || "—"}</dd></div>
              <div><dt>Section</dt><dd>{studentSection?.name || "—"}</dd></div>
              <div><dt>Roll Number</dt><dd>{student.roll || "—"}</dd></div>
              <div><dt>Academic Session</dt><dd>{activeSession?.name || "—"}</dd></div>
              <div><dt>Class Teacher</dt><dd>{classTeacher?.name || "—"}</dd></div>
              <div><dt>Assigned Subjects</dt><dd>{subjectNames.join(", ") || "All core subjects"}</dd></div>
            </dl>

            <div>
              <strong>Enrolment History</strong>
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                {enrollments.map((en) => {
                  const cls = classes.find((c) => c.id === en.classId);
                  return (
                    <div
                      key={en.id}
                      style={{
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: 10,
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        {cls?.name || en.classId} · Roll {en.roll || "—"}
                      </span>
                      <StatusBadge status={en.status} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Panel>
      )}

      {tab === "Parents & Guardians" && (
        <Panel title="Parent & Guardian Details">
          <div className="padded" style={{ display: "grid", gap: 12 }}>
            <dl className="admin-details">
              <div><dt>Father&apos;s Name</dt><dd>{student.fatherName || "—"}</dd></div>
              <div><dt>Mother&apos;s Name</dt><dd>{student.motherName || "—"}</dd></div>
              <div><dt>Primary Guardian</dt><dd>{student.guardianName || "—"}</dd></div>
              <div><dt>Relationship</dt><dd>{student.relationship || "—"}</dd></div>
              <div><dt>Registered Contact</dt><dd>{student.phone || "—"}</dd></div>
            </dl>
            {guardians.map((g) => (
              <div
                key={g.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <strong>{g.guardianName}</strong> ({g.relationship}) ·{" "}
                {g.phone || "No phone"}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === "Correction Requests" && (
        <Panel title="Profile Correction Requests">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {profileCorrectionRequests.map((req) => (
              <div
                key={req.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>
                    {req.field} → {req.requestedValue}
                  </strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Submitted {displayDate(req.submittedAt)} · {req.reason}
                  </div>
                  {req.reviewRemarks && (
                    <small>
                      <strong>Office Response:</strong> {req.reviewRemarks}
                    </small>
                  )}
                </div>
                <StatusBadge status={req.status} />
              </div>
            ))}
            {!profileCorrectionRequests.length && (
              <p className="muted">No profile correction requests submitted yet.</p>
            )}
          </div>
        </Panel>
      )}

      {reqOpen && (
        <Modal
          title="Request Official Profile Correction"
          onClose={() => setReqOpen(false)}
        >
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await submitProfileCorrectionRequest(form);
                notify("Correction request sent to School Administration");
                setReqOpen(false);
                setTab("Correction Requests");
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Field Requiring Correction">
              <select
                value={form.field}
                onChange={(e) => setForm({ ...form, field: e.target.value })}
              >
                <option value="phone">Registered Contact Number</option>
                <option value="address">Residential Address</option>
                <option value="dob">Date of Birth</option>
                <option value="guardianName">Guardian Name</option>
                <option value="bloodGroup">Blood Group</option>
                <option value="other">Other Official Field</option>
              </select>
            </Field>
            <Field label="Requested Correct Value *">
              <input
                required
                value={form.requestedValue}
                onChange={(e) =>
                  setForm({ ...form, requestedValue: e.target.value })
                }
                placeholder="Enter accurate value"
              />
            </Field>
            <Field label="Reason / Supporting Details *">
              <textarea
                required
                rows={3}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Explain what needs updating"
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary" disabled={busy}>
              Submit Correction Request
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
