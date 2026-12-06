import { callBackend } from "../../config/firebase/index.js";
export async function uploadPrivateAsset(file, { kind, recordId }) {
  if (!kind || !recordId)
    throw Error("Choose the record that will own this attachment.");
  if (file.size > 5242880 || !file.size)
    throw Error("Choose a nonempty file up to 5 MB.");
  const bytes = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(Error("The selected file could not be read."));
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(file);
  });
  return callBackend("uploadSchoolAsset", {
    bytes,
    name: file.name || "photograph",
    kind,
    recordId,
  });
}
export async function privateAssetUrl(id) {
  return (await callBackend("deliverSchoolAsset", { id })).url;
}
