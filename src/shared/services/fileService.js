import {
  isCloudinaryConfigured,
  uploadToCloudinary,
} from "../../config/cloudinary/index.js";

const previews = new Map();

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;
export const ALLOWED_ATTACHMENT_EXTENSIONS =
  /\.(pdf|png|jpe?g|webp|gif|docx?|odt)$/i;

export function getPreview(fileOrId) {
  if (!fileOrId) return undefined;
  if (typeof fileOrId === "object") {
    return fileOrId.secureUrl || fileOrId.url || previews.get(fileOrId.id);
  }
  return previews.get(fileOrId);
}

export function fileMetadata(file, imageOnly = false) {
  const extensions = imageOnly
    ? ALLOWED_IMAGE_EXTENSIONS
    : ALLOWED_ATTACHMENT_EXTENSIONS;
  if (
    !file ||
    !extensions.test(file.name || "") ||
    file.size > MAX_FILE_SIZE_BYTES ||
    file.size === 0
  ) {
    throw Error("Choose a supported, nonempty file up to 5 MB.");
  }
  const id = crypto.randomUUID();
  if (
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function" &&
    /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(file.type)
  ) {
    previews.set(id, URL.createObjectURL(file));
  }
  return { id, name: file.name, type: file.type, size: file.size };
}

/**
 * Validates and uploads a single file or image.
 * Uses Cloudinary when configured, otherwise falls back to local session metadata.
 */
export async function uploadFile(
  file,
  { imageOnly = false, folder, tags, fetchImpl } = {},
) {
  const meta = fileMetadata(file, imageOnly);
  if (!isCloudinaryConfigured()) {
    const localUrl = previews.get(meta.id) || "";
    return {
      ...meta,
      url: localUrl,
      secureUrl: localUrl,
      provider: "local",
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
