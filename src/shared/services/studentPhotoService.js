import { isFirebaseConfigured, callBackend } from "../../config/firebase/index.js";
import { uploadPrivateAsset } from "./privateAssets.js";
import { audit, readDatabase, transaction, uid } from "../database/database.js";
import { requireAdmin, requireClerk, sessionFor } from "./authService.js";
import { deleteLocalBlob, saveLocalBlob } from "../storage/localBlobStore.js";
import { isCloudinaryConfigured, uploadToCloudinary } from "../../config/cloudinary/index.js";

export const MAX_STUDENT_PHOTO_BYTES = 1024 * 1024; // 1 MB cropped upload limit
export const ALLOWED_PHOTO_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function requirePhotoManager(db) {
  const actor = sessionFor(db);
  if (actor?.role === "admin" && !actor.actingTeacherId && !actor.actingProfileId) {
    return requireAdmin(db);
  }
  return requireClerk(db, "students.edit");
}

/**
 * Updates or removes a student's official profile photograph.
 * Strictly restricted to Super Admin and Clerks with `students.edit`.
 * Students and teachers are always rejected at the service boundary.
 */
export async function updateOfficialStudentPhoto(
  studentId,
  { blob = null, remove = false, reason = "Updated official student photograph" } = {},
) {
  requirePhotoManager(readDatabase());
  if(isFirebaseConfigured()){
    const asset=remove ? null : await uploadPrivateAsset(blob,{kind:"student-photo",recordId:studentId});
    return callBackend("setStudentPhoto",{studentId,assetId:asset?.id||""});
  }
  let uploadedUrl = "";
  let newStorageKey = "";

  if (!remove) {
    if (!blob) throw Error("Choose a cropped student photograph to upload.");
    if (blob.size <= 0 || blob.size > MAX_STUDENT_PHOTO_BYTES) {
      throw Error("Student photograph must be non-empty and under 1 MB.");
    }
    if (blob.type && !ALLOWED_PHOTO_TYPES.has(blob.type)) {
      throw Error("Supported student photograph formats: JPEG, PNG, or WebP.");
    }

    if (isCloudinaryConfigured()) {
      const uploaded = await uploadToCloudinary(blob, {
        imageOnly: true,
        folder: "mta-erp/student-photos",
      });
      uploadedUrl = uploaded.secureUrl || uploaded.url;
    } else {
      newStorageKey = `student-photo-${studentId}-${uid().slice(0, 8)}`;
      await saveLocalBlob(newStorageKey, blob);
      uploadedUrl = `idb://${newStorageKey}`;
    }
  }

  return transaction(async (db) => {
    const actor = requirePhotoManager(db);
    const stu = (db.students || []).find((s) => s.id === studentId);
    if (!stu) throw Error("Student record not found.");
    const before = {
      photo: stu.photo || "",
      photoId: stu.photoId || "",
    };
    const oldPhotoId = stu.photoId || "";

    if (remove) {
      stu.photo = "";
      stu.photoId = "";
      stu.photoProvider = "";
    } else {
      stu.photo = uploadedUrl;
      stu.photoId = newStorageKey || "";
      stu.photoProvider = newStorageKey ? "indexeddb" : "cloudinary";
    }
    stu.photoUpdatedAt = new Date().toISOString();
    stu.photoUpdatedBy = actor.role === "admin" ? "Super Admin" : "Office Clerk";

    audit(
      db,
      actor,
      remove ? "Removed official student photo" : "Updated official student photo",
      "students",
      stu.id,
      before,
      { photo: stu.photo, photoId: stu.photoId },
      reason,
    );

    if (oldPhotoId && oldPhotoId !== newStorageKey) {
      await deleteLocalBlob(oldPhotoId);
    }

    return stu;
  });
}
