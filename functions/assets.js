import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { fileTypeFromBuffer } from "file-type";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { throttle } from "./identity.js";

const opts = { secrets: ["CLOUDINARY_URL"], memory: "512MiB" };
const deny = () =>
  new HttpsError("permission-denied", "This file is unavailable.");
const allowed = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
async function caller(req) {
  if (!req.auth) throw deny();
  const u = (
    await getFirestore().collection("users").doc(req.auth.uid).get()
  ).data();
  if (
    u?.status !== "Active" ||
    u.accountStatus === "Disabled" ||
    (u.role === "student" && u.mustChangePassword)
  )
    throw deny();
  return { ...u, uid: req.auth.uid };
}
function office(u, p) {
  return (
    u.role === "admin" || (u.role === "clerk" && u.permissions?.includes(p))
  );
}
async function scope(u, kind, id, write) {
  if (!id || typeof id !== "string" || id.includes("/") || id.length > 180)
    throw deny();
  const db = getFirestore();
  if (kind === "student-photo") {
    const stu = (await db.collection("students").doc(id).get()).data();
    if (!stu) throw deny();
    if (
      write
        ? office(u, "students.edit")
        : office(u, "students.view") ||
          office(u, "students.edit") ||
          (u.role === "student" && u.profileId === id)
    )
      return;
    if (
      !write &&
      u.role === "teacher" &&
      (await db.collection("teacherAccess").doc(u.profileId).get())
        .data()
        ?.classIds?.includes(stu.classId)
    )
      return;
  } else if (kind === "homework" || kind === "submission") {
    const hw = (await db.collection("homework").doc(id).get()).data();
    if (
      u.role === "admin" ||
      (u.role === "teacher" &&
        u.permissions?.includes("Homework") &&
        (hw?.teacherId === u.profileId ||
          (write && kind === "homework" && !hw)))
    )
      return;
    if (
      u.role === "student" &&
      hw?.state === "Published" &&
      (kind === "submission" || !write)
    ) {
      const stu = (
        await db.collection("students").doc(u.profileId).get()
      ).data();
      if (stu?.classId === hw.classId) return;
    }
  } else if (kind === "office" && u.role === "admin") return;
  throw deny();
}
function client() {
  if (!process.env.CLOUDINARY_URL)
    throw new HttpsError(
      "failed-precondition",
      "Private file storage is not configured.",
    );
  cloudinary.config({ secure: true });
  return cloudinary;
}
export const uploadSchoolAsset = onCall(opts, async (req) => {
  const u = await caller(req),
    { kind, recordId, bytes, name } = req.data || {};
  await scope(u, kind, recordId, true);
  const cap =
    kind === "student-photo"
      ? 1048576
      : Math.min(
          5242880,
          Number(process.env.SCHOOL_UPLOAD_MAX_BYTES) || 5242880,
        );
  if (typeof bytes !== "string" || bytes.length > 4 * Math.ceil(cap / 3))
    throw new HttpsError("invalid-argument", "File exceeds the upload limit.");
  const buffer = Buffer.from(bytes, "base64"),
    type = await fileTypeFromBuffer(buffer);
  if (
    !buffer.length ||
    buffer.length > cap ||
    !allowed.has(type?.mime) ||
    (kind === "student-photo" && !type.mime.startsWith("image/"))
  )
    throw new HttpsError(
      "invalid-argument",
      "Choose a supported image, PDF or DOCX file.",
    );
  await throttle("upload:" + u.uid, 30, 60000);
  const db = getFirestore(),
    ref = db.collection("schoolAssets").doc(),
    publicId = "mta-erp/" + kind + "/" + ref.id;
  const api = client(),
    resourceType = type.mime.startsWith("image/") ? "image" : "raw";
  const meta = {
    id: ref.id,
    publicId,
    kind,
    recordId,
    uploadedBy: u.uid,
    resourceType,
    format: type.ext,
    name: String(name || "attachment").slice(0, 180),
    size: buffer.length,
    type: type.mime,
    classification: "private",
    provider: "cloudinary",
    createdAt: new Date().toISOString(),
  };
  await ref.create({ ...meta, status: "Uploading" });
  await new Promise((resolve, reject) =>
    api.uploader
      .upload_stream(
        {
          public_id: publicId,
          type: "authenticated",
          resource_type: resourceType,
          overwrite: false,
        },
        (err, res) =>
          err
            ? reject(new HttpsError("unavailable", "Private upload failed."))
            : resolve(res),
      )
      .end(buffer),
  );
  await ref.update({
    status: "Ready",
    uploadedAt: FieldValue.serverTimestamp(),
  });
  return { ...meta, url: "asset://" + ref.id };
});
export const deliverSchoolAsset = onCall(opts, async (req) => {
  const u = await caller(req),
    db = getFirestore();
  const asset = (
    await db.collection("schoolAssets").doc(String(req.data?.id)).get()
  ).data();
  if (asset?.status !== "Ready") throw deny();
  {
    await scope(u, asset.kind, asset.recordId, false);
    if (
      asset.kind === "submission" &&
      u.role === "student" &&
      asset.uploadedBy !== u.uid
    )
      throw deny();
    if (asset.kind === "homework" && u.role === "student") {
      const hw = (
        await db.collection("homework").doc(asset.recordId).get()
      ).data();
      if (!hw?.attachments?.some((a) => a.id === asset.id)) throw deny();
    }
  }
  const url = client().utils.private_download_url(
    asset.publicId,
    asset.resourceType === "raw" ? "" : asset.format,
    {
      resource_type: asset.resourceType,
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + 60,
    },
  );
  return { url };
});
export const setStudentPhoto = onCall(opts, async (req) => {
  const u = await caller(req),
    { studentId, assetId } = req.data || {};
  await scope(u, "student-photo", studentId, true);
  const db = getFirestore(),
    student = db.collection("students").doc(studentId);
  await db.runTransaction(async (tx) => {
    const old = (await tx.get(student)).data(),
      ref = assetId ? db.collection("schoolAssets").doc(assetId) : null;
    if (ref) {
      const a = (await tx.get(ref)).data();
      if (
        a?.uploadedBy !== u.uid ||
        a.recordId !== studentId ||
        a.kind !== "student-photo" ||
        a.status !== "Ready"
      )
        throw deny();
    }
    if (
      old.photoId &&
      old.photoProvider === "cloudinary" &&
      old.photoId !== assetId
    )
      tx.set(
        db.collection("schoolAssets").doc(old.photoId),
        { status: "Retired" },
        { merge: true },
      );
    tx.update(student, {
      photo: assetId ? "asset://" + assetId : "",
      photoId: assetId || "",
      photoProvider: assetId ? "cloudinary" : "",
      photoUpdatedAt: FieldValue.serverTimestamp(),
    });
    tx.create(db.collection("auditLogs").doc(crypto.randomUUID()), {
      entityType: "students",
      entityId: studentId,
      actorId: u.uid,
      action: "Updated official photograph",
      timestamp: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true };
});
