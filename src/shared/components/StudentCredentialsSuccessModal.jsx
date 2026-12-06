import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Printer,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import {
  Button,
  Modal,
  StatusBadge,
  StudentAvatar,
} from "./ui/index.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { downloadStudentCredentialSlipPdf } from "../services/studentAccountService.js";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function StudentCredentialsSuccessModal({
  data,
  onClose,
  onViewProfile,
  onRegisterAnother,
  title = "Account credentials",
}) {
  const { notify } = useToast();
  if (!data) return null;

  const studentId = data.studentId || data.loginId || "—";
  const portalUrl =
    (typeof window !== "undefined" ? window.location.origin : "") +
    (data.studentPortalUrl || "/student/login");
  const classText =
    [data.className, data.sectionName].filter(Boolean).join(" · ") || "—";

  async function copyText(label, value) {
    try {
      await navigator.clipboard.writeText(String(value || ""));
      notify(`${label} copied`);
    } catch {
      notify("Select and copy the value manually.", true);
    }
  }

  function copyBundle() {
    const text = [
      "CONFIDENTIAL — MOTHER TERESA ACADEMY STUDENT PORTAL LOGIN",
      `Student Name: ${data.studentName || "—"}`,
      `Class & Section: ${classText}`,
      `Admission No: ${data.admission || "—"}`,
      `Student ID: ${studentId}`,
      `Temporary Password: ${data.temporaryPassword || "One-time already issued"}`,
      `Student Portal URL: ${portalUrl}`,
      "Note: Change this temporary password immediately on first sign-in.",
    ].join("\n");
    copyText("Login credentials", text);
  }

  function handlePrint() {
    const win = window.open("", "_blank");
    if (!win) {
      notify("Allow pop-up windows to print credentials.", true);
      return;
    }
    const d = win.document;
    d.title = `Confidential Credential Slip — ${studentId}`;
    d.body.innerHTML = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:28px auto;padding:24px;border:1px solid #cbd5e1;border-radius:12px;">
        <h2 style="margin:0 0 4px;color:#144a9e;">Mother Teresa Academy</h2>
        <p style="margin:0 0 14px;color:#475569;font-size:13px;">Student Portal Login Credential Slip</p>
        <div style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:10px 12px;border-radius:8px;font-size:12px;margin-bottom:16px;">
          <strong>CONFIDENTIAL:</strong> Intended solely for the student or authorised guardian.
          Change this temporary password immediately upon first login.
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:8px 0;color:#64748b;">Student Name</td><td style="padding:8px 0;font-weight:600;">${escapeHtml(data.studentName || "—")}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Class & Section</td><td style="padding:8px 0;">${escapeHtml(classText)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Admission Number</td><td style="padding:8px 0;">${escapeHtml(data.admission || "—")}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Student ID (Mobile No.)</td><td style="padding:8px 0;font-family:monospace;font-size:15px;font-weight:700;">${escapeHtml(studentId)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Temporary Password</td><td style="padding:8px 0;font-family:monospace;font-size:15px;font-weight:700;">${escapeHtml(data.temporaryPassword || "One-time already viewed")}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Student Portal URL</td><td style="padding:8px 0;">${escapeHtml(portalUrl)}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Account Status</td><td style="padding:8px 0;">${escapeHtml(data.accountStatus || "Password Setup Pending")}</td></tr>
        </table>
      </div>
    `;
    win.focus();
    win.print();
  }

  return (
    <Modal title={title} onClose={onClose} variant="admin-form">
      <div style={{ display: "grid", gap: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            padding: 12,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "var(--surface)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <StudentAvatar
              name={data.studentName || "Student"}
              photo={data.photo}
            />
            <div>
              <strong style={{ display: "block", fontSize: 15 }}>
                {data.studentName || "Registered Student"}
              </strong>
              <small className="muted">
                {classText} · Adm {data.admission || "—"}
              </small>
            </div>
          </div>
          <StatusBadge tone="blue">
            <CheckCircle2 size={13} /> {data.accountStatus || "Password Setup Pending"}
          </StatusBadge>
        </div>

        <div className="callout" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 13 }}>
            <strong>Confidential one-time credentials:</strong> Save, print, or download the
            credential slip now. For security, this temporary password cannot be retrieved
            again after closing this dialog.
          </div>
        </div>

        {[
          ["Student ID (Mobile No.)", studentId],
          ["Temporary password", data.temporaryPassword || "Already issued"],
          ["Student Portal Login URL", portalUrl],
        ].map(([label, value]) => (
          <div className="credential-line" key={label}>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <small>{label}</small>
              <strong style={{ fontFamily: label === "Student Portal Login URL" ? undefined : "monospace" }}>
                {value}
              </strong>
            </div>
            <Button
              icon={Copy}
              aria-label={`Copy ${label}`}
              onClick={() => copyText(label, value)}
            >
              Copy
            </Button>
          </div>
        ))}

        <div className="actions" style={{ flexWrap: "wrap" }}>
          <Button icon={KeyRound} onClick={copyBundle}>
            Copy Login Credentials
          </Button>
          <Button icon={Printer} onClick={handlePrint}>
            Print Login Credentials
          </Button>
          <Button
            icon={Download}
            onClick={() => {
              downloadStudentCredentialSlipPdf(data);
              notify("Confidential credential slip downloaded");
            }}
          >
            Download Credential Slip
          </Button>
        </div>

        <div className="actions between" style={{ borderTop: "1px solid var(--border)", paddingTop: 12, flexWrap: "wrap" }}>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            {onViewProfile && (
              <Button icon={ExternalLink} onClick={onViewProfile}>
                View Student Profile
              </Button>
            )}
            {onRegisterAnother && (
              <Button icon={UserPlus} onClick={onRegisterAnother}>
                Register Another Student
              </Button>
            )}
          </div>
          <Button kind="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
}
