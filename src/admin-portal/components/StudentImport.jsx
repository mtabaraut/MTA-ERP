import { useState } from "react";
import { Modal, Field, Button } from "../../shared/components/ui/index.jsx";
import { classLabel } from "../catalog.js";
import { registerPerson } from "../../shared/services/adminService.js";
import { exportToCsv } from "../../shared/utils/exportUtils.js";

function csvRows(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (!quoted && c === "\n") {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("Unclosed CSV quotation mark.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
export function StudentImport({ db, onClose }) {
  const [cls, setCls] = useState(""),
    [rows, setRows] = useState([]),
    [accounts, setAccounts] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function preview(file) {
    setError("");
    setRows([]);
    try {
      if (!file) return;
      const [head, ...lines] = csvRows(
        (await file.text()).replace(/^\uFEFF/, ""),
      );
      if (!head?.includes("name")) throw Error("Include a name column.");
      const admissions = new Set(
        db.students.map((s) => s.admission.toLowerCase()),
      );
      const parsed = lines.map((line, i) => {
        const r = Object.fromEntries(head.map((c, j) => [c, line[j] || ""]));
        if (!r.name || line.length !== head.length)
          throw Error("Check row " + (i + 2) + ".");
        if (r.admission) {
          if (admissions.has(r.admission.toLowerCase()))
            throw Error("Duplicate admission in row " + (i + 2));
          admissions.add(r.admission.toLowerCase());
        }
        return {
          name: r.name,
          admission: r.admission,
          guardianName: r.guardianName,
          roll: r.roll,
        };
      });
      setRows(parsed);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <Modal title="Import student registrations" onClose={onClose}>
      <p>
        Use a CSV with a name column. Optional columns are admission, roll and
        guardianName.
      </p>
      <Field label="Destination class">
        <select value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">Select class</option>
          {db.classes
            .filter((c) => c.status !== "Archived")
            .map((c) => (
              <option key={c.id} value={c.id}>
                {classLabel(db, c.id)}
              </option>
            ))}
        </select>
      </Field>
      <Field label="CSV file">
        <input
          type="file"
          accept=".csv"
          onChange={(e) => preview(e.target.files[0])}
        />
      </Field>
      {rows.length > 0 && (
        <>
          <h3>Preview · {rows.length} students</h3>
          {rows.slice(0, 12).map((r, i) => (
            <p key={i}>
              {r.name} · {r.admission || "Auto-generated admission"}
            </p>
          ))}
        </>
      )}
      {error && <p className="error">{error}</p>}
      {accounts.length > 0 && (
        <div className="callout">
          <p>
            {accounts.length} accounts created. Save these one-time credentials
            before closing.
          </p>
          <Button
            onClick={() =>
              exportToCsv(
                "temporary-demo-credentials.csv",
                ["Login ID", "Temporary password"],
                accounts.map((a) => [a.loginId, a.temporaryPassword]),
              )
            }
          >
            Save temporary credentials
          </Button>
        </div>
      )}
      <footer className="form-actions">
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
        <Button
          kind="primary"
          disabled={!cls || !rows.length || busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              for (const r of rows) {
                const a = await registerPerson("student", {
                  ...r,
                  classId: cls,
                });
                setAccounts((v) => [...v, a]);
                setRows((v) => v.slice(1));
              }
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Confirm import
        </Button>
      </footer>
    </Modal>
  );
}
