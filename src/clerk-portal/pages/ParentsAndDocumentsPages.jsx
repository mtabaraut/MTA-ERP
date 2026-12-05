import { useMemo, useState } from "react";
import { CheckCircle2, Edit3, MessageSquare, Phone, Plus } from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Panel,
  SearchBar,
  StatusBadge,
} from "../../shared/components/ui/index.jsx";
import { updateGuardianViaClerk } from "../../shared/services/clerkAdmissionsService.js";
import {
  saveStudentDocument,
  verifyStudentDocument,
} from "../../shared/services/clerkOperationsService.js";
import { normalizeParentPhone } from "../../shared/utils/phoneUtils.js";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { classLabel } from "../hooks/useClerkWorkspace.js";

export function ParentDirectoryPage({ workspace }) {
  const { db, can, isPreview } = workspace;
  const { notify } = useToast();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({
    guardianName: "",
    relationship: "Father",
    phone: "",
    email: "",
  });

  const contacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (db.students || [])
      .filter((s) => s.status !== "Archived")
      .filter((s) => !classFilter || s.classId === classFilter)
      .map((s) => {
        const rel = (db.guardianRelationships || []).find(
          (g) => g.studentId === s.id && g.isPrimary,
        );
        const guardianName =
          rel?.guardianName || s.guardianName || s.fatherName || s.motherName || "Guardian";
        const relationship = rel?.relationship || s.relationship || "Guardian";
        const phoneInfo = normalizeParentPhone(rel?.phone || s.phone);
        return {
          student: s,
          guardianId: rel?.id || "",
          guardianName,
          relationship,
          phoneInfo,
          email: rel?.email || s.email || "",
          className: classLabel(db, s.classId),
        };
      })
      .filter((item) => {
        if (!q) return true;
        return [
          item.student.name,
          item.student.admission,
          item.guardianName,
          item.phoneInfo.raw,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [db, classFilter, search]);

  return (
    <>
      <PageHeader
        title="Parent & Guardian Directory"
        subtitle="Cross-class verified parent contacts synchronized live with Student and Teacher portals."
      />

      <Panel title="Guardian Contacts">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search student, guardian name or phone"
            />
            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">All classes</option>
              {(db.classes || [])
                .filter((c) => c.status !== "Archived")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {classLabel(db, c.id)}
                  </option>
                ))}
            </select>
          </div>

          {!contacts.length ? (
            <EmptyState title="No contacts found" body="Adjust class or search filter." />
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {contacts.map((c) => (
                <div
                  key={c.student.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    padding: 12,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <div>
                    <strong>
                      {c.guardianName} ({c.relationship})
                    </strong>
                    <div className="muted" style={{ fontSize: 13 }}>
                      Student: {c.student.name} ({c.student.admission}) · {c.className}
                    </div>
                    <div style={{ fontSize: 13, marginTop: 2 }}>
                      Phone: <strong>{c.phoneInfo.display}</strong>
                      {c.phoneInfo.warning && (
                        <small className="muted"> · {c.phoneInfo.warning}</small>
                      )}
                    </div>
                  </div>
                  <div className="actions">
                    {!isPreview && c.phoneInfo.telHref && (
                      <a href={c.phoneInfo.telHref} className="btn">
                        <Phone size={15} /> Call
                      </a>
                    )}
                    {!isPreview && c.phoneInfo.whatsappUrl && (
                      <a
                        href={c.phoneInfo.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn"
                      >
                        <MessageSquare size={15} /> WhatsApp
                      </a>
                    )}
                    {can("guardians.edit") && !isPreview && (
                      <Button
                        icon={Edit3}
                        onClick={() => {
                          setEditTarget(c);
                          setForm({
                            guardianId: c.guardianId,
                            guardianName: c.guardianName,
                            relationship: c.relationship,
                            phone: c.phoneInfo.raw,
                            email: c.email,
                          });
                        }}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {editTarget && (
        <Modal
          title={`Edit Guardian · ${editTarget.student.name}`}
          onClose={() => setEditTarget(null)}
        >
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateGuardianViaClerk(editTarget.student.id, form);
                notify("Guardian contact updated across portals");
                setEditTarget(null);
              } catch (err) {
                notify(err.message, true);
              }
            }}
          >
            <Field label="Guardian Name">
              <input
                required
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
              />
            </Field>
            <Field label="Relationship">
              <select
                value={form.relationship}
                onChange={(e) => setForm({ ...form, relationship: e.target.value })}
              >
                <option>Father</option>
                <option>Mother</option>
                <option>Guardian</option>
              </select>
            </Field>
            <Field label="Phone">
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Button type="submit" kind="primary">
              Save Contact
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function DocumentsPage({ workspace }) {
  const { db, isPreview } = workspace;
  const { notify } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    studentId: db.students?.[0]?.id || "",
    documentType: "Birth Certificate",
    fileName: "",
    status: "Pending",
    notes: "",
  });

  const docs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (db.studentDocuments || []).filter((d) => {
      if (statusFilter && d.status !== statusFilter) return false;
      if (q) {
        const stu = db.students.find((s) => s.id === d.studentId);
        const hay = [stu?.name, stu?.admission, d.documentType, d.fileName]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [db, search, statusFilter]);

  return (
    <>
      <PageHeader
        title="Student Documents & Verification"
        subtitle="Track birth certificates, transfer certificates and address proof metadata."
        action={
          !isPreview && (
            <Button kind="primary" icon={Plus} onClick={() => setModalOpen(true)}>
              Record Document
            </Button>
          )
        }
      />
      <Panel title="Document Verification Checklist">
        <div className="padded" style={{ display: "grid", gap: 12 }}>
          <div className="clerk-form-grid">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search student or document type"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="Verified">Verified</option>
              <option value="Pending">Pending</option>
              <option value="Incomplete">Incomplete</option>
            </select>
          </div>
          {docs.map((d) => {
            const stu = db.students.find((s) => s.id === d.studentId);
            return (
              <div
                key={d.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <strong>
                    {stu?.name || "Student"} ({stu?.admission || "—"}) ·{" "}
                    {d.documentType}
                  </strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    File: {d.fileName} · {d.notes || "No remarks"}
                  </div>
                </div>
                <div className="actions">
                  <StatusBadge status={d.status} />
                  {!isPreview && d.status !== "Verified" && (
                    <Button
                      icon={CheckCircle2}
                      onClick={async () => {
                        await verifyStudentDocument(d.id, "Verified", "Verified at office");
                        notify("Marked verified");
                      }}
                    >
                      Verify
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {modalOpen && (
        <Modal title="Record Student Document" onClose={() => setModalOpen(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await saveStudentDocument(form.studentId, form);
              notify("Document saved");
              setModalOpen(false);
            }}
          >
            <Field label="Student">
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              >
                {(db.students || [])
                  .filter((s) => s.status !== "Archived")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.admission})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Document Type">
              <select
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value })}
              >
                <option>Birth Certificate</option>
                <option>Transfer Certificate</option>
                <option>Passport Photograph</option>
                <option>Address Proof</option>
                <option>Previous Academic Marksheet</option>
              </select>
            </Field>
            <Field label="File Name / Label">
              <input
                required
                value={form.fileName}
                onChange={(e) => setForm({ ...form, fileName: e.target.value })}
                placeholder="e.g. tc_adm_101.pdf"
              />
            </Field>
            <Button type="submit" kind="primary">
              Save Record
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
