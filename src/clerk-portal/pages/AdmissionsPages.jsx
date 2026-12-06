import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, UserCheck } from "lucide-react";
import {
  Button,
  Field,
  Modal,
  PageHeader,
  Panel,
  StatusBadge,
  Tabs,
} from "../../shared/components/ui/index.jsx";
import {
  convertApplicationToStudent,
  saveAdmissionApplication,
  saveAdmissionEnquiry,
} from "../../shared/services/clerkAdmissionsService.js";
import { displayDate } from "../../shared/utils/dates.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel } from "../hooks/useClerkWorkspace.js";
import { StudentCredentialsSuccessModal } from "../../shared/components/StudentCredentialsSuccessModal.jsx";

export default function AdmissionsPage({ workspace }) {
  const { db, sessionId, isPreview } = workspace;
  const navigate = useNavigate();
  const { notify } = useToast();
  const [tab, setTab] = useState("Applications");
  const [enqModal, setEnqModal] = useState(false);
  const [appModal, setAppModal] = useState(false);
  const [convertedCredentials, setConvertedCredentials] = useState(null);
  const [error, setError] = useState("");
  const [enqForm, setEnqForm] = useState({
    applicantName: "",
    guardianName: "",
    guardianPhone: "",
    targetClassId: db.classes?.[0]?.id || "",
    source: "Walk-in",
    notes: "",
  });
  const [appForm, setAppForm] = useState({
    applicantName: "",
    guardianName: "",
    phone: "",
    dob: "",
    gender: "Female",
    targetClassId: db.classes?.[0]?.id || "",
    previousSchool: "",
    submitForReview: true,
    remarks: "",
  });

  async function submitEnquiry(e) {
    e.preventDefault();
    setError("");
    try {
      await saveAdmissionEnquiry({ ...enqForm, sessionId });
      notify("Admission enquiry logged");
      setEnqModal(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitApplication(e) {
    e.preventDefault();
    setError("");
    try {
      await saveAdmissionApplication({ ...appForm, sessionId });
      notify("Admission application saved");
      setAppModal(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function convert(app) {
    try {
      const stu = await convertApplicationToStudent(app.id);
      notify(`Enrolled ${stu.name} (${stu.studentId || stu.admission})`);
      if (stu._credentials) {
        setConvertedCredentials(stu._credentials);
      } else {
        navigate(`/clerk/students/${stu.id}`);
      }
    } catch (err) {
      notify(err.message, true);
    }
  }

  return (
    <>
      <PageHeader
        title="Admissions & Enquiries"
        subtitle="Manage enquiries, verify documents and convert approved applicants into active student accounts."
        action={
          !isPreview && (
            <div className="actions">
              <Button icon={Plus} onClick={() => setEnqModal(true)}>
                New Enquiry
              </Button>
              <Button kind="primary" icon={Plus} onClick={() => setAppModal(true)}>
                New Application
              </Button>
            </div>
          )
        }
      />

      <Tabs items={["Applications", "Enquiries"]} value={tab} onChange={setTab} />

      {tab === "Applications" && (
        <Panel title="Admission Applications">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {(db.admissionApplications || []).map((app) => (
              <div
                key={app.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 14,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong>
                    {app.applicantName} ({app.applicationNo})
                  </strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    Target: {classLabel(db, app.targetClassId)} · Guardian:{" "}
                    {app.guardianName} ({app.phone || "No phone"}) · Submitted{" "}
                    {displayDate(app.submittedDate)}
                  </div>
                  {app.remarks && (
                    <small className="muted">{app.remarks}</small>
                  )}
                </div>
                <div className="actions">
                  <StatusBadge status={app.status} />
                  {!isPreview &&
                    app.status === "Approved" &&
                    !app.convertedStudentId && (
                      <Button
                        kind="primary"
                        icon={UserCheck}
                        onClick={() => convert(app)}
                      >
                        Convert to Student
                      </Button>
                    )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {tab === "Enquiries" && (
        <Panel title="Admission Enquiries">
          <div className="padded" style={{ display: "grid", gap: 10 }}>
            {(db.admissionEnquiries || []).map((enq) => (
              <div
                key={enq.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 14,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong>
                    {enq.applicantName} ({enq.enquiryNo})
                  </strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    Guardian: {enq.guardianName} ({enq.guardianPhone || "—"}) ·{" "}
                    {classLabel(db, enq.targetClassId)} · Source: {enq.source}
                  </div>
                  {enq.notes && <small className="muted">{enq.notes}</small>}
                </div>
                <div className="actions">
                  <StatusBadge status={enq.status} />
                  {!isPreview && enq.status !== "Converted" && (
                    <Button
                      onClick={() => {
                        setAppForm({
                          applicantName: enq.applicantName,
                          guardianName: enq.guardianName,
                          phone: enq.guardianPhone,
                          dob: "",
                          gender: "Female",
                          targetClassId: enq.targetClassId,
                          previousSchool: "",
                          submitForReview: true,
                          remarks: `From ${enq.enquiryNo}`,
                        });
                        setAppModal(true);
                      }}
                    >
                      Create Application
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {enqModal && (
        <Modal title="Log Admission Enquiry" onClose={() => setEnqModal(false)}>
          <form onSubmit={submitEnquiry} style={{ display: "grid", gap: 10 }}>
            <Field label="Applicant Name">
              <input
                required
                value={enqForm.applicantName}
                onChange={(e) =>
                  setEnqForm({ ...enqForm, applicantName: e.target.value })
                }
              />
            </Field>
            <Field label="Guardian Name">
              <input
                required
                value={enqForm.guardianName}
                onChange={(e) =>
                  setEnqForm({ ...enqForm, guardianName: e.target.value })
                }
              />
            </Field>
            <Field label="Guardian Phone">
              <input
                value={enqForm.guardianPhone}
                onChange={(e) =>
                  setEnqForm({ ...enqForm, guardianPhone: e.target.value })
                }
              />
            </Field>
            <Field label="Target Class">
              <select
                value={enqForm.targetClassId}
                onChange={(e) =>
                  setEnqForm({ ...enqForm, targetClassId: e.target.value })
                }
              >
                {(db.classes || [])
                  .filter((c) => c.status !== "Archived")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(db, c.id)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Notes">
              <textarea
                rows={2}
                value={enqForm.notes}
                onChange={(e) =>
                  setEnqForm({ ...enqForm, notes: e.target.value })
                }
              />
            </Field>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary">
              Save Enquiry
            </Button>
          </form>
        </Modal>
      )}

      {appModal && (
        <Modal title="New Admission Application" onClose={() => setAppModal(false)}>
          <form onSubmit={submitApplication} style={{ display: "grid", gap: 10 }}>
            <Field label="Applicant Name">
              <input
                required
                value={appForm.applicantName}
                onChange={(e) =>
                  setAppForm({ ...appForm, applicantName: e.target.value })
                }
              />
            </Field>
            <Field label="Guardian Name">
              <input
                required
                value={appForm.guardianName}
                onChange={(e) =>
                  setAppForm({ ...appForm, guardianName: e.target.value })
                }
              />
            </Field>
            <Field label="Phone">
              <input
                value={appForm.phone}
                onChange={(e) =>
                  setAppForm({ ...appForm, phone: e.target.value })
                }
              />
            </Field>
            <Field label="Target Class & Section">
              <select
                required
                value={appForm.targetClassId}
                onChange={(e) =>
                  setAppForm({ ...appForm, targetClassId: e.target.value })
                }
              >
                {(db.classes || [])
                  .filter((c) => c.status !== "Archived")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(db, c.id)}
                    </option>
                  ))}
              </select>
            </Field>
            <label className="check-label">
              <input
                type="checkbox"
                checked={appForm.submitForReview}
                onChange={(e) =>
                  setAppForm({ ...appForm, submitForReview: e.target.checked })
                }
              />
              Route to Super Admin Approval Centre (uncheck only for pre-approved entry)
            </label>
            {error && <p className="error">{error}</p>}
            <Button type="submit" kind="primary">
              Submit Application
            </Button>
          </form>
        </Modal>
      )}
      {convertedCredentials && (
        <StudentCredentialsSuccessModal
          data={convertedCredentials}
          title="Applicant Enrolled & Student Account Created"
          onClose={() => {
            const targetId = convertedCredentials.profileId;
            setConvertedCredentials(null);
            navigate(`/clerk/students/${targetId}`);
          }}
          onViewProfile={() => {
            const targetId = convertedCredentials.profileId;
            setConvertedCredentials(null);
            navigate(`/clerk/students/${targetId}`);
          }}
        />
      )}
    </>
  );
}
