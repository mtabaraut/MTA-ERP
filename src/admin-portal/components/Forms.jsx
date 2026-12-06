import { useState } from "react";
import { Check, Copy, Plus, ChevronLeft } from "lucide-react";
import { Button, Field, Modal } from "../../shared/components/ui/index.jsx";
import { today, days } from "../../shared/utils/dates.js";
import { uploadFiles, uploadImage } from "../../shared/services/fileService.js";
import { isFirebaseConfigured } from "../../config/firebase/index.js";
import {
  CLERK_PERMISSION_LABELS,
  DEFAULT_CLERK_PERMISSIONS,
} from "../../shared/constants/permissions.js";
import {
  forms,
  registration,
  roleFor,
  recordLabel,
  permissionOptions,
  teachingPermissions,
  createLabels,
  collections,
} from "../catalog.js";
import {
  registerPerson,
  editPerson,
  saveRecord,
  assignMany,
} from "../../shared/services/adminService.js";
import { StudentCredentialsSuccessModal } from "../../shared/components/StudentCredentialsSuccessModal.jsx";
import { useToast } from "../../shared/context/ToastContext.jsx";

export function FieldEditor({ spec, form, set, db, role }) {
  const [uploadGroup] = useState(() => crypto.randomUUID());
  const { key, label, type, required } = spec,
    val = form[key] ?? "",
    props = {
      name: key,
      "aria-label": label,
      required,
      value: val,
      onChange: (e) => set(key, e.target.value),
    };
  const [query, setQuery] = useState(""),
    [uploading, setUploading] = useState(false),
    { notify } = useToast();
  if (typeof type === "string" && type.startsWith("@")) {
    const table = type.slice(1);
    const rows = db[table]
      .filter((r) => r.status !== "Archived" || r.id === val)
      .filter(
        (r) =>
          table !== "classes" ||
          !form.sessionId ||
          r.sessionId === form.sessionId,
      );
    const options = rows.filter(
      (r) =>
        r.id === val ||
        recordLabel(db, table, r).toLowerCase().includes(query.toLowerCase()),
    );
    return (
      <div className="field">
        {rows.length > 12 && (
          <input
            aria-label={"Find " + label}
            placeholder={"Find " + label.toLowerCase()}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <Field label={label}>
          <select
            {...props}
            required={
              required &&
              !(
                ["Break", "Free"].includes(form.kind) &&
                ["classId", "subjectId"].includes(key)
              )
            }
          >
            <option value="">Select {label.toLowerCase()}</option>
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {recordLabel(db, table, r)}
              </option>
            ))}
          </select>
        </Field>
      </div>
    );
  }
  if (["classChoices", "subjectChoices"].includes(type)) {
    const table = type === "classChoices" ? "classes" : "subjects";
    const rows = db[table].filter(
      (r) =>
        r.status !== "Archived" &&
        (type === "classChoices" || r.optional) &&
        (!r.classIds?.length || r.classIds.includes(form.classId)),
    );
    return (
      <fieldset className="field span2">
        <legend>{label}</legend>
        <div className="permission-grid">
          {rows.map((r) => (
            <label key={r.id} className="check-label">
              <input
                type="checkbox"
                checked={(val || []).includes(r.id)}
                onChange={(e) =>
                  set(
                    key,
                    e.target.checked
                      ? [...(val || []), r.id]
                      : val.filter((id) => id !== r.id),
                  )
                }
              />
              {recordLabel(db, table, r)}
            </label>
          ))}
        </div>
        {!rows.length && (
          <small>No elective subjects configured for this class.</small>
        )}
      </fieldset>
    );
  }
  if (type === "workweek") {
    const selected = Array.isArray(val) ? val : [1, 2, 3, 4, 5, 6];
    return (
      <fieldset className="field span2">
        <legend>{label}</legend>
        <div className="permission-grid">
          {days.map((day, i) => (
            <label className="check-label" key={day}>
              <input
                type="checkbox"
                checked={selected.includes(i)}
                onChange={(e) =>
                  set(
                    key,
                    e.target.checked
                      ? [...selected, i]
                      : selected.filter((d) => d !== i),
                  )
                }
              />
              {day}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (type === "departments")
    return (
      <Field label={label}>
        <select {...props}>
          <option value="">Choose department (optional)</option>
          {[
            ...new Set(db.teachers.map((t) => t.department).filter(Boolean)),
          ].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </Field>
    );
  if (type === "teachersMultiple")
    return (
      <fieldset className="field span2">
        <legend>{label}</legend>
        <div className="permission-grid">
          {db.teachers
            .filter((t) => t.status !== "Archived")
            .map((t) => (
              <label className="check-label" key={t.id}>
                <input
                  type="checkbox"
                  checked={(val || []).includes(t.id)}
                  onChange={(e) =>
                    set(
                      key,
                      e.target.checked
                        ? [...(val || []), t.id]
                        : val.filter((id) => id !== t.id),
                    )
                  }
                />
                {t.name}
              </label>
            ))}
        </div>
      </fieldset>
    );
  if (type === "permissions") {
    const list = role === "teacher" ? teachingPermissions : permissionOptions;
    return (
      <fieldset className="field span2">
        <legend>{label}</legend>
        {role === "clerk" && (
          <div className="actions" style={{ marginBottom: 8 }}>
            <Button
              type="button"
              onClick={() => set(key, [...DEFAULT_CLERK_PERMISSIONS])}
            >
              Default clerk set
            </Button>
            <Button type="button" onClick={() => set(key, [...list])}>
              Select all
            </Button>
            <Button type="button" onClick={() => set(key, [])}>
              Clear
            </Button>
          </div>
        )}
        <div className="permission-grid">
          {list.map((p) => (
            <label className="check-label" key={p} title={p}>
              <input
                type="checkbox"
                checked={(val || []).includes(p)}
                onChange={(e) =>
                  set(
                    key,
                    e.target.checked
                      ? [...(val || []), p]
                      : val.filter((x) => x !== p),
                  )
                }
              />
              {role === "teacher" ? p : CLERK_PERMISSION_LABELS[p] || p}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (type === "components" || type === "bands") {
    const bands = type === "bands",
      keys = bands ? ["grade", "min", "max"] : ["name", "maxMarks"];
    const rows = val || [];
    return (
      <fieldset className="field span2">
        <legend>{label}</legend>
        {rows.map((row, i) => (
          <div className="component-inputs" key={i}>
            {keys.map((k, j) => (
              <input
                key={k}
                aria-label={k + " " + (i + 1)}
                placeholder={k}
                type={j ? "number" : "text"}
                min="0"
                required
                value={row[k] ?? ""}
                onChange={(e) =>
                  set(
                    key,
                    rows.map((r, n) =>
                      i === n
                        ? {
                            ...r,
                            [k]: j ? Number(e.target.value) : e.target.value,
                          }
                        : r,
                    ),
                  )
                }
              />
            ))}
            <Button
              aria-label={"Remove row " + (i + 1)}
              onClick={() =>
                set(
                  key,
                  rows.filter((_, n) => n !== i),
                )
              }
            >
              ×
            </Button>
          </div>
        ))}
        <Button icon={Plus} onClick={() => set(key, [...rows, {}])}>
          Add {bands ? "grade band" : "component"}
        </Button>
      </fieldset>
    );
  }
  if (type === "checkbox")
    return (
      <label className="check-label">
        <input
          type="checkbox"
          checked={!!val}
          onChange={(e) => set(key, e.target.checked)}
        />
        {label}
      </label>
    );
  if (type === "photo" || type === "files")
    return (
      <Field label={label}>
        <input
          type="file"
          disabled={uploading}
          accept={
            type === "photo" ? "image/jpeg,image/png,image/webp" : undefined
          }
          multiple={type === "files"}
          onChange={async (e) => {
            const files = [...e.target.files];
            e.target.value = "";
            if (!files.length) return;
            setUploading(true);
            try {
              if (type === "files") {
                const uploaded = await uploadFiles(files, {
                  folder: "mta-erp/admin", kind:"office", recordId:form.id || uploadGroup,
                });
                set(key, uploaded);
              } else if (isFirebaseConfigured()) {
                const uploaded = await uploadImage(files[0], {
                  folder: "mta-erp/profiles",kind:"office",recordId:form.id || uploadGroup,
                });
                set(key, uploaded.secureUrl || uploaded.url);
                notify("Photograph uploaded to Cloudinary");
              } else {
                if (files[0].size > 150000)
                  throw Error(
                    "Choose a photograph under 150 KB for this local workspace.",
                  );
                const reader = new FileReader();
                reader.onload = () => set(key, reader.result);
                reader.readAsDataURL(files[0]);
              }
            } catch (err) {
              notify(err.message, true);
            } finally {
              setUploading(false);
            }
          }}
        />
      </Field>
    );
  return (
    <Field label={label} wide={type === "textarea"}>
      {Array.isArray(type) ? (
        <select {...props}>
          {type.map((v) => (
            <option key={v} value={v}>
              {v || "Select"}
            </option>
          ))}
        </select>
      ) : type === "weekday" ? (
        <select {...props}>
          {days.slice(1).map((d, i) => (
            <option key={d} value={i + 1}>
              {d}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...props} rows="3" />
      ) : type === "className" ? (
        <>
          <input
            {...props}
            type="text"
            list={`roman-numerals-${key}`}
            autoComplete="off"
          />
          <datalist id={`roman-numerals-${key}`}>
            {["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"].map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </>
      ) : (
        <input
          type={type}
          {...props}
          min={type === "number" ? 0 : undefined}
          minLength={type === "password" ? 8 : undefined}
          autoComplete={type === "password" ? "new-password" : "off"}
        />
      )}
    </Field>
  );
}
function defaults(fields, sessionId) {
  const out = { sessionId };
  for (const { key, type, required } of fields) {
    if (Array.isArray(type)) out[key] = type[0];
    if (type === "date" && required) out[key] = today();
    if (type === "weekday") out[key] = "1";
    if (type === "workweek") out[key] = [1, 2, 3, 4, 5, 6];
    if (type === "components") out[key] = [{ name: "Theory", maxMarks: 100 }];
    if (type === "bands")
      out[key] = [
        { grade: "A", min: 75, max: 100 },
        { grade: "B", min: 50, max: 74 },
        { grade: "C", min: 0, max: 49 },
      ];
  }
  return out;
}
export function Credentials({ data, onClose, onViewProfile, onRegisterAnother }) {
  const { notify } = useToast();
  if (data?.role === "student" && data?.studentId) {
    return (
      <StudentCredentialsSuccessModal
        data={data}
        onClose={onClose}
        onViewProfile={onViewProfile}
        onRegisterAnother={onRegisterAnother}
      />
    );
  }
  return (
    <Modal title="Account credentials" onClose={onClose}>
      <p>Copy these temporary credentials before closing this dialog.</p>
      {[
        ["Login ID", data.loginId],
        ["Temporary password", data.temporaryPassword],
      ].map(([label, v]) => (
        <div className="credential-line" key={label}>
          <div>
            <small>{label}</small>
            <strong>{v}</strong>
          </div>
          <Button
            icon={Copy}
            aria-label={"Copy " + label}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(v);
                notify(label + " copied");
              } catch {
                notify("Select and copy the value manually.", true);
              }
            }}
          >
            Copy
          </Button>
        </div>
      ))}
      <p className="muted">{data.role} · School account authentication</p>
      <Button kind="primary" onClick={onClose}>
        Done
      </Button>
    </Modal>
  );
}
export function RecordForm({ page, db, sessionId, row, onClose, onSaved }) {
  const person = roleFor[page],
    type = collections[page];
  const steps = person
    ? row
      ? registration[page].filter(
          ([label]) =>
            !["Login account", "Academic responsibilities"].includes(label),
        )
      : registration[page]
    : [[createLabels[page], forms[type]]];
  const all = steps.flatMap((x) => x[1]),
    [step, setStep] = useState(0),
    [form, setForm] = useState(() => ({
      ...defaults(all, sessionId),
      permissions: person === "teacher" ? teachingPermissions : [],
      ...(row || {}),
      ...(row && type === "examinations" ? { components: [] } : {}),
      ...(row && type === "payrollRecords"
        ? {
            basic: row.basic ?? row.earnings[0].amount,
            allowances: row.totalAllowances,
            deduction: row.totalDeductions,
          }
        : {}),
    })),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [idempotencyKey] = useState(
      () => `adm-reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    );
  const confirm = step === steps.length,
    set = (k, v) =>
      setForm((f) => {
        const updated = { ...f, [k]: v };
        if (k === "sessionId") updated.classId = "";
        if (k === "teacherId" && type === "payrollRecords" && !row) {
          const last = db.payrollRecords
            .filter((p) => p.teacherId === v)
            .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
          if (last)
            Object.assign(updated, {
              basic: last.basic ?? last.earnings[0].amount,
              allowances: last.totalAllowances,
              deduction: last.totalDeductions,
              workingDays: last.workingDays,
              paidDays: last.paidDays,
            });
        }
        return updated;
      });
  const { notify } = useToast();
  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!confirm) {
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      let result;
      if (person)
        result = row
          ? await editPerson(person, row.id, form, reason)
          : await registerPerson(person, {
              ...form,
              idempotencyKey,
              requireMobile: person === "student",
            });
      else if (type === "tasks" && !row) {
        const ids = [
          ...new Set(
            [
              form.teacherId,
              ...(form.teacherIds || []),
              ...db.teachers
                .filter(
                  (t) =>
                    form.targetDepartment &&
                    t.department === form.targetDepartment &&
                    t.status !== "Archived",
                )
                .map((t) => t.id),
            ].filter(Boolean),
          ),
        ];
        await assignMany({
          type,
          items: ids.map((teacherId) => ({ ...form, teacherId })),
        });
      } else await saveRecord(type, form, row?.id, reason);
      notify(row ? "Changes saved" : "Record created");
      onSaved(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        row ? "Edit " + (row.name || row.title || "record") : createLabels[page]
      }
      onClose={onClose}
      variant="admin-form"
    >
      <form onSubmit={submit}>
        <div className="step-progress">
          {[...steps, ["Review"]].map(([n], i) => (
            <i key={n} className={i <= step ? "done" : ""} />
          ))}
        </div>
        <small className="muted">
          Step {step + 1} of {steps.length + 1}
        </small>
        <h3>{confirm ? "Review and confirm" : steps[step][0]}</h3>
        {confirm ? (
          <>
            <dl className="admin-details">
              {all
                .filter(
                  (f) =>
                    f.key !== "temporaryPassword" &&
                    form[f.key] &&
                    !["photo", "files"].includes(f.type),
                )
                .map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>{formatValue(db, f.key, form[f.key], f.type)}</dd>
                  </div>
                ))}
            </dl>
            {row && (
              <Field label="Reason for change">
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
          </>
        ) : (
          <div className="form-grid">
            {steps[step][1]
              .filter(
                (spec) =>
                  !row ||
                  !["targetDepartment", "teacherIds"].includes(spec.key),
              )
              .map((spec) => (
                <FieldEditor
                  key={spec.key}
                  role={person}
                  {...{ spec, form, set, db }}
                />
              ))}
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <footer className="form-actions">
          <Button
            icon={ChevronLeft}
            onClick={() => (step ? setStep(step - 1) : onClose())}
          >
            {step ? "Back" : "Cancel"}
          </Button>
          <Button
            kind="primary"
            type="submit"
            disabled={busy}
            icon={confirm ? Check : null}
          >
            {busy
              ? "Saving…"
              : confirm
                ? row
                  ? "Confirm changes"
                  : "Confirm and create"
                : "Continue"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
export function formatValue(db, key, value, type) {
  const refs = {
    teacherId: "teachers",
    subjectId: "subjects",
    classId: "classes",
    sessionId: "academicSessions",
    academicSessionId: "academicSessions",
    sectionId: "sections",
    studentId: "students",
    leaveTypeId: "leaveTypes",
    chapterId: "syllabusChapters",
    syllabusId: "syllabi",
    actorId: "users",
    actingTeacherId: "teachers",
    examId: "examinations",
    gradingSchemeId: "gradingSchemes",
  };
  const table =
    typeof type === "string" && type.startsWith("@")
      ? type.slice(1)
      : refs[key];
  if (table && value) {
    const row = db[table]?.find((x) => x.id === value);
    if (row) return recordLabel(db, table, row);
  }
  if (Array.isArray(value))
    return (
      value
        .map((v) =>
          typeof v === "object" ? v.name || v.grade || v.label || v.id : v,
        )
        .join(", ") || "—"
    );
  if (typeof value === "object")
    return Object.entries(value || {})
      .map(
        ([k, v]) =>
          (db.students.find((s) => s.id === k)?.name || k) +
          " · " +
          (typeof v === "object" ? JSON.stringify(v) : v),
      )
      .join(", ");
  return typeof value === "boolean"
    ? value
      ? "Yes"
      : "No"
    : value == null || value === ""
      ? "—"
      : String(value);
}
