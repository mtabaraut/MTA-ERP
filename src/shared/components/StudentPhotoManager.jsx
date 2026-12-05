import { useRef, useState } from "react";
import { Camera, Check, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { Button, Modal, StudentAvatar } from "./ui/index.jsx";
import { updateOfficialStudentPhoto } from "../services/studentPhotoService.js";
import { useToast } from "../context/ToastContext.jsx";

/**
 * Official Student Photograph uploader & square crop tool for Admin and
 * authorised Clerks ONLY. Stores compressed WebP/JPEG blobs in IndexedDB
 * (or Cloudinary if configured) without bloating localStorage.
 */
export function StudentPhotoManager({ student, readOnly = false, onUpdated }) {
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [imgSrc, setImgSrc] = useState("");
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const imgRef = useRef(null);

  if (!student) return null;

  function onFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setError("Select a JPEG, PNG, or WebP photograph.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Source image must be under 5 MB.");
      return;
    }
    setError("");
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setModalOpen(true);
  }

  async function saveCroppedPhoto() {
    const img = imgRef.current;
    if (!img) return;
    setBusy(true);
    setError("");
    try {
      const size = 320;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const iw = img.naturalWidth || 320;
      const ih = img.naturalHeight || 320;
      const baseScale = Math.max(size / iw, size / ih) * zoom;
      const drawW = iw * baseScale;
      const drawH = ih * baseScale;
      const dx = (size - drawW) / 2 + offsetX;
      const dy = (size - drawH) / 2 + offsetY;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(
          (b) => resolve(b),
          "image/jpeg",
          0.86,
        ),
      );
      if (!blob) throw Error("Could not encode cropped photograph.");
      await updateOfficialStudentPhoto(student.id, {
        blob,
        reason: "Updated official student photograph",
      });
      notify("Official student photograph updated across all portals");
      setModalOpen(false);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true);
    setError("");
    try {
      await updateOfficialStudentPhoto(student.id, {
        remove: true,
        reason: "Removed official student photograph",
      });
      notify("Official photograph removed");
      onUpdated?.();
    } catch (err) {
      notify(err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <StudentAvatar
        name={student.name}
        index={student.roll || 0}
        photo={student.photo}
        photoId={student.photoId}
      />
      <div style={{ display: "grid", gap: 4 }}>
        <strong>Official Photograph</strong>
        <small className="muted">
          {student.photo
            ? `Updated ${student.photoUpdatedAt ? student.photoUpdatedAt.slice(0, 10) : "on file"}`
            : "No photograph uploaded yet (initials shown)"}
        </small>
      </div>
      {!readOnly && (
        <div className="actions">
          <label className="btn" style={{ cursor: "pointer" }}>
            <Camera size={16} />
            {student.photo ? "Replace Photo" : "Upload Photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={onFileSelect}
            />
          </label>
          {student.photo && (
            <Button icon={Trash2} disabled={busy} onClick={removePhoto}>
              Remove
            </Button>
          )}
        </div>
      )}

      {modalOpen && (
        <Modal
          title={`Crop Official Photograph · ${student.name}`}
          onClose={() => setModalOpen(false)}
        >
          <div style={{ display: "grid", gap: 12, justifyItems: "center" }}>
            <div
              style={{
                width: 240,
                height: 240,
                borderRadius: 16,
                overflow: "hidden",
                border: "2px solid var(--accent)",
                position: "relative",
                background: "#0f172a",
              }}
            >
              <img
                ref={imgRef}
                src={imgSrc}
                alt="Crop preview"
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  transformOrigin: "center",
                }}
              />
            </div>
            <div className="actions" style={{ flexWrap: "wrap", justifyContent: "center" }}>
              <Button
                type="button"
                icon={ZoomOut}
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
              >
                Zoom Out
              </Button>
              <Button
                type="button"
                icon={ZoomIn}
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
              >
                Zoom In
              </Button>
            </div>
            <div style={{ display: "grid", gap: 6, width: "100%" }}>
              <label style={{ fontSize: 12 }}>
                Horizontal Position ({offsetX}px)
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </label>
              <label style={{ fontSize: 12 }}>
                Vertical Position ({offsetY}px)
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </label>
            </div>
            {error && <p className="error">{error}</p>}
            <Button
              type="button"
              kind="primary"
              icon={Check}
              disabled={busy}
              onClick={saveCroppedPhoto}
            >
              {busy ? "Uploading…" : "Confirm & Save Photograph"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
