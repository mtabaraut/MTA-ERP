import { readEnv } from "../../shared/utils/env.js";

export const REQUIRED_CLOUDINARY_KEYS = Object.freeze([
  "cloudName",
  "uploadPreset",
]);

export function getCloudinaryConfig() {
  return Object.freeze({
    cloudName: readEnv("VITE_CLOUDINARY_CLOUD_NAME"),
    uploadPreset: readEnv("VITE_CLOUDINARY_UPLOAD_PRESET"),
    folder: readEnv("VITE_CLOUDINARY_FOLDER", "mta-erp"),
  });
}

export const cloudinaryConfig = getCloudinaryConfig();

export function isCloudinaryConfigured(config = getCloudinaryConfig()) {
  return REQUIRED_CLOUDINARY_KEYS.every((key) => Boolean(config[key]));
}
