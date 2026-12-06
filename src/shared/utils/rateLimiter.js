const buckets = new Map();

/**
 * Sliding-window client/service rate limiter to mitigate credential stuffing and
 * password reset abuse. Server-side Cloud Functions enforce matching limits.
 */
export function checkRateLimit(key, maxAttempts = 8, windowMs = 15 * 60 * 1000) {
  const recent = (buckets.get(key) || []).filter(ts => Date.now() - ts < windowMs);
  if (recent.length >= maxAttempts) throw Error("Too many attempts. Try again later.");
}

export function recordRateLimitAttempt(key, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entries = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
  entries.push(now);
  buckets.set(key, entries);
}

export function clearRateLimit(key) {
  buckets.delete(key);
}
