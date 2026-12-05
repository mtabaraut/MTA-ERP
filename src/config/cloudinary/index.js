import {
  REQUIRED_CLOUDINARY_KEYS,
  cloudinaryConfig,
  getCloudinaryConfig,
  isCloudinaryConfigured,
} from "./config.js";

/**
 * Returns live Cloudinary configuration readiness for all portals.
 */
export function getCloudinaryStatus() {
  const config = getCloudinaryConfig();
  const configured = isCloudinaryConfigured(config);
  return {
    configured,
    mode: configured ? "cloudinary-live" : "local-preview",
    cloudName: config.cloudName || null,
    folder: config.folder,
    missingKeys: REQUIRED_CLOUDINARY_KEYS.filter((key) => !config[key]),
  };
}

/**
 * Uploads a File/Blob to Cloudinary using an unsigned upload preset.
 * Uses `/image/upload` when `imageOnly` is true, or `/auto/upload` for general attachments.
 */
export async function uploadToCloudinary(
  file,
  { imageOnly = false, folder, tags, fetchImpl = globalThis.fetch } = {},
) {
  const config = getCloudinaryConfig();
  if (!isCloudinaryConfigured(config)) {
    throw new Error(
      "Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.local.",
    );
  }
  if (typeof fetchImpl !== "function") {
    throw new Error("Fetch API is unavailable for Cloudinary upload.");
  }

  const resourceType = imageOnly ? "image" : "auto";
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/upload`;
  const targetFolder = folder || config.folder || "mta-erp";

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", config.uploadPreset);
  if (targetFolder) {
    formData.append("folder", targetFolder);
  }
  if (Array.isArray(tags) && tags.length > 0) {
    formData.append("tags", tags.join(","));
  }

  const response = await fetchImpl(endpoint, {
    method: "POST",
    body: formData,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail = payload?.error?.message || `HTTP ${response.status}`;
    throw new Error(`Cloudinary upload failed: ${detail}`);
  }

  const secureUrl = payload.secure_url || payload.url || "";
  return {
    id: payload.asset_id || payload.public_id || crypto.randomUUID(),
    publicId: payload.public_id || "",
    url: secureUrl,
    secureUrl,
    name: file.name || payload.original_filename || "upload",
    type: file.type || "",
    size: Number(file.size ?? payload.bytes ?? 0),
    format: payload.format || "",
    resourceType: payload.resource_type || resourceType,
    width: payload.width ?? null,
    height: payload.height ?? null,
    provider: "cloudinary",
  };
}

/**
 * Builds a Cloudinary delivery URL with optional optimization transforms.
 */
export function buildCloudinaryImageUrl(
  publicIdOrUrl,
  { width, height, crop = "fill", quality = "auto", format = "auto" } = {},
) {
  if (!publicIdOrUrl) return "";
  const transforms = [
    `f_${format}`,
    `q_${quality}`,
    width ? `w_${width}` : "",
    height ? `h_${height}` : "",
    width || height ? `c_${crop}` : "",
  ]
    .filter(Boolean)
    .join(",");

  if (/^https?:\/\//i.test(publicIdOrUrl)) {
    return publicIdOrUrl.replace(
      /(\/image\/upload\/)(?!f_|q_|w_|h_|c_)/,
      `$1${transforms}/`,
    );
  }

  const { cloudName } = getCloudinaryConfig();
  if (!cloudName) return publicIdOrUrl;
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/${transforms}/${publicIdOrUrl}`;
}

export {
  REQUIRED_CLOUDINARY_KEYS,
  cloudinaryConfig,
  getCloudinaryConfig,
  isCloudinaryConfigured,
};
