/**
 * Browser-local binary storage backed by IndexedDB (`mta.erp.blobs.v1`) with an
 * in-memory fallback for Node/test environments where IndexedDB is unavailable.
 * Avoids storing large binary files or images directly inside localStorage.
 */

const DB_NAME = "mta.erp.blobs.v1";
const STORE_NAME = "files";

const memoryStore = new Map();
const objectUrls = new Map();

function hasIndexedDb() {
  return typeof indexedDB !== "undefined";
}

function openBlobDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalBlob(key, blob) {
  if (!key || !blob) throw Error("Specify storage key and binary blob.");
  memoryStore.set(key, blob);
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    try {
      const prev = objectUrls.get(key);
      if (prev) URL.revokeObjectURL(prev);
      objectUrls.set(key, URL.createObjectURL(blob));
    } catch {
      // ignore in non-DOM runtimes
    }
  }
  if (!hasIndexedDb()) return key;
  try {
    const db = await openBlobDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback remains active in memoryStore
  }
  return key;
}

export async function getLocalBlob(key) {
  if (!key) return null;
  if (memoryStore.has(key)) return memoryStore.get(key);
  if (!hasIndexedDb()) return null;
  try {
    const db = await openBlobDb();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) memoryStore.set(key, result);
    return result;
  } catch {
    return null;
  }
}

export async function getLocalBlobUrl(key) {
  if (!key) return "";
  if (objectUrls.has(key)) return objectUrls.get(key);
  const blob = await getLocalBlob(key);
  if (!blob) return "";
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    try {
      const url = URL.createObjectURL(blob);
      objectUrls.set(key, url);
      return url;
    } catch {
      return "";
    }
  }
  return "";
}

export async function deleteLocalBlob(key) {
  if (!key) return;
  memoryStore.delete(key);
  if (objectUrls.has(key)) {
    try {
      URL.revokeObjectURL(objectUrls.get(key));
    } catch {
      // ignore
    }
    objectUrls.delete(key);
  }
  if (!hasIndexedDb()) return;
  try {
    const db = await openBlobDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup error
  }
}
