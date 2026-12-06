import { isFirebaseConfigured } from "../../config/firebase/index.js";
import { privateAssetUrl, uploadPrivateAsset } from "./privateAssets.js";
import {
  isCloudinaryConfigured,
  uploadToCloudinary,
} from "../../config/cloudinary/index.js";
import {
  getLocalBlob,
  getLocalBlobUrl,
  saveLocalBlob,
} from "../storage/localBlobStore.js";

const previews = new Map();

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;
export const ALLOWED_ATTACHMENT_EXTENSIONS =
  /\.(pdf|png|jpe?g|webp|gif|docx?|odt|txt|pptx?)$/i;
export const FORBIDDEN_EXECUTABLE_EXTENSIONS =
  /\.(exe|msi|bat|cmd|sh|bash|zsh|com|scr|vbs|js|mjs|cjs|app|dmg)$/i;

export function getPreview(fileOrId) {
  if (!fileOrId) return undefined;
  if (typeof fileOrId === "object") {
    return (
      fileOrId.secureUrl ||
      fileOrId.url ||
      previews.get(fileOrId.storageKey || fileOrId.id)
    );
  }
  return previews.get(fileOrId);
}

export async function resolveFilePreviewUrl(fileMeta) {
  if (!fileMeta) return "";
  const ref = typeof fileMeta==="string" ? fileMeta : fileMeta.url;
  if (ref?.startsWith("asset://") || (fileMeta.provider==="cloudinary" && !fileMeta.secureUrl && fileMeta.id)) return privateAssetUrl(ref?.slice(8) || fileMeta.id);
  if (typeof fileMeta === "string") {
    if (fileMeta.startsWith("idb://")) {
      return getLocalBlobUrl(fileMeta.slice(6));
    }
    return fileMeta;
  }
  if (fileMeta.secureUrl && !fileMeta.secureUrl.startsWith("blob:")) {
    return fileMeta.secureUrl;
  }
  if (fileMeta.storageKey) {
    const url = await getLocalBlobUrl(fileMeta.storageKey);
    if (url) return url;
  }
  return fileMeta.url || previews.get(fileMeta.id) || "";
}

export async function downloadStoredFile(fileMeta) {
  if (!fileMeta) throw Error("Attachment is unavailable.");
  let blob = null;
  if (fileMeta.storageKey) {
    blob = await getLocalBlob(fileMeta.storageKey);
  }
  if (blob && typeof document !== "undefined") {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileMeta.name || "download";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return;
  }
  const url = await resolveFilePreviewUrl(fileMeta);
  if (url && typeof document !== "undefined") {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileMeta.name || "download";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }
  throw Error(
    "This file is unavailable in the current browser session. Local uploads do not sync across devices until Firebase Storage is connected.",
  );
}

export function fileMetadata(file, imageOnly = false) {
  const name = file?.name || "";
  if (FORBIDDEN_EXECUTABLE_EXTENSIONS.test(name)) {
    throw Error("Executable and script files are blocked for security.");
  }
  const extensions = imageOnly
    ? ALLOWED_IMAGE_EXTENSIONS
    : ALLOWED_ATTACHMENT_EXTENSIONS;
  if (
    !file ||
    !extensions.test(name) ||
    file.size > MAX_FILE_SIZE_BYTES ||
    file.size === 0
  ) {
    throw Error("Choose a supported, nonempty file up to 5 MB.");
  }
  const id = crypto.randomUUID();
  if (
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function" &&
    /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/plain)$/.test(
      file.type,
    )
  ) {
    previews.set(id, URL.createObjectURL(file));
  }
  return { id, name: file.name, type: file.type, size: file.size };
}

/**
 * Validates and stores a single file or image.
 * Uses Cloudinary when configured, otherwise saves bytes into local IndexedDB
 * (`localBlobStore`) and returns lightweight metadata suitable for localStorage.
 */
export async function uploadFile(
  file,
  { imageOnly = false, folder, tags, fetchImpl, kind, recordId } = {},
) {
  const meta = fileMetadata(file, imageOnly);
  if (isFirebaseConfigured()) return uploadPrivateAsset(file,{kind,recordId});
  if (!isCloudinaryConfigured()) {
    const storageKey = `file-${meta.id}`;
    await saveLocalBlob(storageKey, file);
    const localUrl = (await getLocalBlobUrl(storageKey)) || previews.get(meta.id) || "";
    if (localUrl) previews.set(storageKey, localUrl);
    return {
      ...meta,
      storageKey,
      storage: "indexeddb",
      provider: "local",
      url: localUrl,
    };
  }

  const uploaded = await uploadToCloudinary(file, {
    imageOnly,
    folder,
    tags,
    fetchImpl,
  });
  if (uploaded.secureUrl) {
    previews.set(uploaded.id, uploaded.secureUrl);
  }
  return uploaded;
}

export function uploadImage(file, options = {}) {
  return uploadFile(file, { ...options, imageOnly: true });
}

export function uploadFiles(fileList, options = {}) {
  const files = Array.from(fileList || []);
  return Promise.all(files.map((file) => uploadFile(file, options)));
}
