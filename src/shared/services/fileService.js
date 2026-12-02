const previews = new Map();

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;
export const ALLOWED_ATTACHMENT_EXTENSIONS =
  /\.(pdf|png|jpe?g|webp|gif|docx?|odt)$/i;

export const getPreview = (id) => previews.get(id);

export function fileMetadata(file, imageOnly = false) {
  const extensions = imageOnly
    ? ALLOWED_IMAGE_EXTENSIONS
    : ALLOWED_ATTACHMENT_EXTENSIONS;
  if (
    !extensions.test(file.name) ||
    file.size > MAX_FILE_SIZE_BYTES ||
    file.size === 0
  ) {
    throw Error("Choose a supported, nonempty file up to 5 MB.");
  }
  const id = crypto.randomUUID();
  if (/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(file.type)) {
    previews.set(id, URL.createObjectURL(file));
  }
  return { id, name: file.name, type: file.type, size: file.size };
}
