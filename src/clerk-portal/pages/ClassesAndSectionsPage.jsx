import { useState } from "react";
import { Plus } from "lucide-react";
import { forms } from "../../admin-portal/catalog.js";
import { FieldEditor } from "../../admin-portal/components/Forms.jsx";
import {
  Button,
  Modal,
  PageHeader,
  Panel,
} from "../../shared/components/ui/index.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";
import { createClassOrSectionViaClerk } from "../../shared/services/adminService.js";
import { classLabel } from "../hooks/useClerkWorkspace.js";

function CreateForm({ type, db, sessionId, onClose }) {
  const [form, setForm] = useState({ sessionId });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();
  const label = type === "classes" ? "class" : "section";

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await createClassOrSectionViaClerk(type, form);
      notify(label === "class" ? "Class created" : "Section created");
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Add ${label}`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="clerk-form-grid">
          {forms[type].map((spec) => (
            <FieldEditor
              key={spec.key}
              {...{ spec, form, db }}
              set={(key, value) =>
                setForm((prev) => ({ ...prev, [key]: value }))
              }
            />
          ))}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" disabled={busy}>
            Create {label}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export default function ClassesAndSectionsPage({ workspace }) {
  const { db, sessionId, isPreview, can } = workspace;
  const [editing, setEditing] = useState("");
  const classes = db.classes.filter(
    (c) => c.sessionId === sessionId && c.status !== "Archived",
  );
  const sections = db.sections.filter((s) => s.status !== "Archived");

  return (
    <>
      <PageHeader
        title="Classes & Sections"
        action={
          <div className="actions">
            {!isPreview && can("sections.create") && (
              <Button icon={Plus} onClick={() => setEditing("sections")}>
                Add section
              </Button>
            )}
            {!isPreview && can("classes.create") && (
              <Button
                kind="primary"
                icon={Plus}
                disabled={!sections.length}
                onClick={() => setEditing("classes")}
              >
                Add class
              </Button>
            )}
          </div>
        }
      />
      <Panel title="Classes in selected session">
        <div className="padded">
          {classes.length ? (
            <ul>
              {classes.map((c) => (
                <li key={c.id}>{classLabel(db, c.id)}</li>
              ))}
            </ul>
          ) : (
            <p>No classes in this session.</p>
          )}
        </div>
      </Panel>
      <Panel title="Available sections">
        <div className="padded">
          {sections.length ? (
            <ul>
              {sections.map((s) => (
                <li key={s.id}>{s.name}</li>
              ))}
            </ul>
          ) : (
            <p>A section must be created before adding a class.</p>
          )}
        </div>
      </Panel>
      {editing && !isPreview && can(editing + ".create") && (
        <CreateForm
          type={editing}
          db={db}
          sessionId={sessionId}
          onClose={() => setEditing("")}
        />
      )}
    </>
  );
}
