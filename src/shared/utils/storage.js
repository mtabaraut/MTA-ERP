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

export function withStoreLock(key, task) {
  return typeof window !== "undefined" && navigator.locks
    ? navigator.locks.request(key, async () => task())
    : task();
}
