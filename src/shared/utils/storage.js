export function getStorageItem(key, fallback = null) {
  return localStorage.getItem(key) ?? fallback;
}

export function setStorageItem(key, value) {
  localStorage.setItem(key, String(value));
}

export function removeStorageItem(key) {
  localStorage.removeItem(key);
}

export function readJsonStore(key) {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}

export function writeJsonStore(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

const pendingWrites = new Map();
export function withStoreLock(key, task) {
  if (typeof window !== "undefined" && navigator.locks)
    return navigator.locks.request(key, task);
  const previous = pendingWrites.get(key) || Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  pendingWrites.set(key, next);
  return next.finally(() => { if(pendingWrites.get(key)===next)pendingWrites.delete(key); });
}
