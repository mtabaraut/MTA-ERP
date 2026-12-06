import { useMemo, useState } from "react";
import { CheckCircle2, Download, ShieldAlert, UserCheck } from "lucide-react";
import { Button, Field, Modal, StatusBadge } from "./ui/index.jsx";
import {
  bulkProvisionStudents,
  downloadStudentCredentialSlipPdf,
  previewBulkStudentProvisioning,
} from "../services/studentAccountService.js";
import { useToast } from "../context/ToastContext.jsx";

export function BulkStudentProvisioningModal({ db, onClose, onCompleted }) {
  const { notify } = useToast();
  const preview = useMemo(() => previewBulkStudentProvisioning(db), [db]);
  const [reason, setReason] = useState(
    "Provision Student IDs and portal accounts for legacy records",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState(null);

  async function runBulkProvision(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const targetIds = preview.needsProvisioning.map((item) => item.student.id);
      const res = await bulkProvisionStudents(targetIds, reason);
      setReport(res);
      notify(`Provisioned ${res.provisioned.length} student account(s)`);
      onCompleted?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Bulk Student Account Provisioning"
      onClose={onClose}
      variant="admin-form"
    >
      {!report ? (
        <form onSubmit={runBulkProvision} style={{ display: "grid", gap: 14 }}>
          <div className="callout" style={{ display: "flex", gap: 10 }}>
            <ShieldAlert size={18} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: 13 }}>
              Existing active student accounts, passwords, and Firebase UIDs are
              <strong> automatically preserved</strong> and never reset. Students with a
              valid registered mobile number missing a portal account will be provisioned
              with their mobile number as their unique Student ID.
            </div>
          </div>

          <div className="actions" style={{ gap: 16 }}>
            <StatusBadge tone="blue">
              Pending Provisioning: {preview.needsProvisioning.length}
            </StatusBadge>
            <StatusBadge tone="green">
              Already Active / Preserved: {preview.alreadyProvisioned.length}
            </StatusBadge>
          </div>

          {preview.needsProvisioning.length > 0 ? (
            <div
              style={{
                maxHeight: 220,
                overflowY: "auto",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 10,
                display: "grid",
                gap: 6,
                fontSize: 13,
              }}
            >
              {preview.needsProvisioning.map(({ student, missingMobile, missingStudentId, missingAccount }) => (
                <div key={student.id} className="actions between">
                  <span>
                    <strong>{student.name}</strong> ({student.phone || student.admission || student.id})
                  </span>
                  <span className="muted">
                    {missingMobile
                      ? "Add mobile number on student profile first"
                      : [
                          missingStudentId && "Assign Mobile Student ID",
                          missingAccount && "Create Account",
                        ]
                          .filter(Boolean)
                          .join(" + ")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="callout">
              <CheckCircle2 size={16} style={{ display: "inline", marginRight: 6 }} />
              Every student record already has a valid Student ID and portal account.
            </div>
          )}

          {preview.needsProvisioning.length > 0 && (
            <Field label="Migration Audit Reason *">
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          )}

          {error && <p className="error">{error}</p>}

          <div className="actions between">
            <Button onClick={onClose} disabled={busy}>
              Close
            </Button>
            {preview.needsProvisioning.length > 0 && (
              <Button kind="primary" type="submit" icon={UserCheck} disabled={busy}>
                {busy
                  ? "Provisioning…"
                  : `Provision ${preview.needsProvisioning.length} Student(s)`}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="callout">
            <strong>Migration Complete:</strong> Provisioned {report.provisioned.length}{" "}
            account(s). Preserved {report.preservedCount} existing account(s) untouched.
          </div>

          {report.provisioned.length > 0 && (
            <div
              style={{
                maxHeight: 260,
                overflowY: "auto",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 10,
                display: "grid",
                gap: 8,
                fontSize: 13,
              }}
            >
              {report.provisioned.map((item) => (
                <div
                  key={item.profileId}
                  className="actions between"
                  style={{
                    borderBottom: "1px solid var(--border)",
                    paddingBottom: 8,
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div>
                    <strong>{item.studentName}</strong> ·{" "}
                    <code style={{ fontWeight: 700 }}>{item.studentId}</code>
                    <div className="muted">
                      Temp password:{" "}
                      <code>{item.temporaryPassword || "Existing password kept"}</code>
                    </div>
                  </div>
                  {item.temporaryPassword && (
                    <Button
                      icon={Download}
                      onClick={() => downloadStudentCredentialSlipPdf(item)}
                    >
                      Slip PDF
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="actions between">
            <span className="muted" style={{ fontSize: 12 }}>
              Temporary passwords are only displayed once during provisioning.
            </span>
            <Button kind="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
