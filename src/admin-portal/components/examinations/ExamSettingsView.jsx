import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import {
  Button,
  Field,
  Modal,
  Panel,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { resolveExaminationSettings } from "../../../shared/utils/examinationUtils.js";
import {
  saveGradingScheme,
  updateExaminationSettings,
} from "../../../shared/services/examinationService.js";
import { useToast } from "../../../shared/context/ToastContext.jsx";

export function ExamSettingsView({ db }) {
  const { notify } = useToast();
  const current = resolveExaminationSettings(db);
  const [settings, setSettings] = useState(current);
  const [newType, setNewType] = useState("");
  const [busy, setBusy] = useState(false);

  const [schemeModal, setSchemeModal] = useState(null); // null | schemeObj
  const [schemeName, setSchemeName] = useState("");
  const [schemePassPct, setSchemePassPct] = useState(33);
  const [schemeBands, setSchemeBands] = useState([]);

  async function saveGeneralSettings(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateExaminationSettings(settings, "Updated examination settings");
      notify("Examination settings saved");
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  function openSchemeEditor(scheme = null) {
    if (scheme) {
      setSchemeModal(scheme);
      setSchemeName(scheme.name);
      setSchemePassPct(scheme.passPercentage ?? 33);
      setSchemeBands(scheme.bands.map((b) => ({ ...b })));
    } else {
      setSchemeModal({ id: null });
      setSchemeName("");
      setSchemePassPct(33);
      setSchemeBands([
        { grade: "A", min: 75, max: 100, label: "Distinction" },
        { grade: "B", min: 60, max: 74, label: "First Division" },
        { grade: "C", min: 33, max: 59, label: "Pass" },
        { grade: "D", min: 0, max: 32, label: "Needs Support" },
      ]);
    }
  }

  async function handleSaveScheme(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveGradingScheme(
        {
          name: schemeName,
          passPercentage: Number(schemePassPct),
          bands: schemeBands,
        },
        schemeModal?.id || null,
        schemeModal?.id ? "Updated grading scheme" : "Created grading scheme",
      );
      notify("Grading scheme saved");
      setSchemeModal(null);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="exam-settings-grid">
      <Panel title="Configurable examination types & defaults">
        <form className="padded form-grid" onSubmit={saveGeneralSettings}>
          <div className="field span2">
            <span>Configured examination types</span>
            <div className="chip-list">
              {settings.examTypes.map((type) => (
                <span className="exam-type-chip" key={type}>
                  {type}
                  {settings.examTypes.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${type}`}
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          examTypes: s.examTypes.filter((t) => t !== type),
                        }))
                      }
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="actions" style={{ marginTop: 8 }}>
              <input
                placeholder="Add examination type (e.g. Pre-Midterm)"
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                style={{ flex: 1 }}
              />
              <Button
                icon={Plus}
                onClick={() => {
                  const clean = newType.trim();
                  if (!clean) return;
                  if (settings.examTypes.includes(clean)) {
                    notify("This examination type already exists.", true);
                    return;
                  }
                  setSettings((s) => ({
                    ...s,
                    examTypes: [...s.examTypes, clean],
                  }));
                  setNewType("");
                }}
              >
                Add type
              </Button>
            </div>
          </div>

          <Field label="Default grading scheme">
            <select
              value={settings.defaultGradingSchemeId}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  defaultGradingSchemeId: e.target.value,
                }))
              }
            >
              {(db.gradingSchemes || []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Default maximum marks">
            <input
              type="number"
              min="1"
              value={settings.defaultMaxMarks}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  defaultMaxMarks: Number(e.target.value),
                }))
              }
            />
          </Field>

          <Field label="Default passing percentage (%)">
            <input
              type="number"
              min="0"
              max="100"
              value={settings.defaultPassingPercentage}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  defaultPassingPercentage: Number(e.target.value),
                }))
              }
            />
          </Field>

          <Field label="Default passing criteria">
            <select
              value={settings.defaultPassingCriteria}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  defaultPassingCriteria: e.target.value,
                }))
              }
            >
              <option value="subject-and-overall">
                Pass every subject & overall %
              </option>
              <option value="overall">Overall percentage only</option>
            </select>
          </Field>

          <Field label="Default tie-handling for ranks">
            <select
              value={settings.defaultTieHandling}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  defaultTieHandling: e.target.value,
                }))
              }
            >
              <option value="competition">Standard competition (1, 1, 3)</option>
              <option value="dense">Dense ranking (1, 1, 2)</option>
              <option value="none">Do not assign ranks</option>
            </select>
          </Field>

          <div className="field span2">
            <div className="permission-grid">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={!!settings.allowDecimalsByDefault}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      allowDecimalsByDefault: e.target.checked,
                    }))
                  }
                />
                Allow decimal marks by default
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={!!settings.rankingEnabledByDefault}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      rankingEnabledByDefault: e.target.checked,
                    }))
                  }
                />
                Enable student ranking by default
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={settings.showClassTeacherSignature !== false}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      showClassTeacherSignature: e.target.checked,
                    }))
                  }
                />
                Show Class Teacher signature line on Report Cards
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={settings.showPrincipalSignature !== false}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      showPrincipalSignature: e.target.checked,
                    }))
                  }
                />
                Show Principal signature line on Report Cards
              </label>
            </div>
          </div>

          <Field wide label="Report card footer note (optional)">
            <input
              value={settings.reportCardFooterNote || ""}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  reportCardFooterNote: e.target.value,
                }))
              }
              placeholder="e.g. Results generated by Examination Cell"
            />
          </Field>

          <div className="actions end span2">
            <Button
              kind="primary"
              type="submit"
              icon={Save}
              disabled={busy}
            >
              {busy ? "Saving…" : "Save examination settings"}
            </Button>
          </div>
        </form>
      </Panel>

      <Panel
        title="Grading schemes"
        action={
          <Button icon={Plus} onClick={() => openSchemeEditor(null)}>
            New grading scheme
          </Button>
        }
      >
        <div className="padded">
          {(db.gradingSchemes || []).map((scheme) => (
            <div className="scheme-card" key={scheme.id}>
              <div className="actions between">
                <div>
                  <strong>{scheme.name}</strong>
                  <small className="muted">
                    Pass threshold: {scheme.passPercentage}% ·{" "}
                    {scheme.bands.length} bands
                  </small>
                </div>
                <Button onClick={() => openSchemeEditor(scheme)}>Edit</Button>
              </div>
              <div className="chip-list" style={{ marginTop: 8 }}>
                {scheme.bands.map((b) => (
                  <StatusBadge key={b.grade} tone="neutral">
                    {b.grade}: {b.min}–{b.max}%
                  </StatusBadge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {schemeModal && (
        <Modal
          title={schemeModal.id ? "Edit grading scheme" : "Create grading scheme"}
          onClose={() => setSchemeModal(null)}
          variant="admin-form"
        >
          <form onSubmit={handleSaveScheme}>
            <div className="form-grid">
              <Field label="Scheme name">
                <input
                  required
                  value={schemeName}
                  onChange={(e) => setSchemeName(e.target.value)}
                />
              </Field>
              <Field label="Pass percentage (%)">
                <input
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={schemePassPct}
                  onChange={(e) => setSchemePassPct(e.target.value)}
                />
              </Field>
            </div>
            <div style={{ marginTop: 14 }}>
              <strong>Grade bands (must cover 0–100 cleanly)</strong>
              <div className="band-rows">
                {schemeBands.map((band, idx) => (
                  <div className="component-inputs" key={idx}>
                    <input
                      aria-label="Grade"
                      placeholder="Grade"
                      required
                      value={band.grade}
                      onChange={(e) =>
                        setSchemeBands((prev) =>
                          prev.map((b, i) =>
                            i === idx ? { ...b, grade: e.target.value } : b,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label="Min %"
                      type="number"
                      min="0"
                      max="100"
                      required
                      value={band.min}
                      onChange={(e) =>
                        setSchemeBands((prev) =>
                          prev.map((b, i) =>
                            i === idx
                              ? { ...b, min: Number(e.target.value) }
                              : b,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label="Max %"
                      type="number"
                      min="0"
                      max="100"
                      required
                      value={band.max}
                      onChange={(e) =>
                        setSchemeBands((prev) =>
                          prev.map((b, i) =>
                            i === idx
                              ? { ...b, max: Number(e.target.value) }
                              : b,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label="Label"
                      placeholder="Label"
                      value={band.label || ""}
                      onChange={(e) =>
                        setSchemeBands((prev) =>
                          prev.map((b, i) =>
                            i === idx ? { ...b, label: e.target.value } : b,
                          ),
                        )
                      }
                    />
                    <Button
                      icon={Trash2}
                      aria-label="Remove band"
                      onClick={() =>
                        setSchemeBands((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
              <Button
                icon={Plus}
                onClick={() =>
                  setSchemeBands((prev) => [
                    ...prev,
                    { grade: "", min: 0, max: 0, label: "" },
                  ])
                }
              >
                Add band
              </Button>
            </div>
            <div className="actions end" style={{ marginTop: 14 }}>
              <Button onClick={() => setSchemeModal(null)}>Cancel</Button>
              <Button kind="primary" type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save grading scheme"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
