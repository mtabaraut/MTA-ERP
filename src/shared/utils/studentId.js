/**
 * Normalizes a student mobile number into its canonical unique Student ID format.
 * Strips spaces, hyphens, parentheses, and optional leading +91/91 country code
 * for standard 10-digit Indian mobile numbers (starting 6–9).
 */
export function normalizeStudentMobile(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "";
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidStudentMobile(value) {
  const digits = normalizeStudentMobile(value);
  if (!digits) return false;
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidStudentId(value) {
  return isValidStudentMobile(value);
}

/**
 * Generates deterministic internal authentication identifier for Firebase Email/Password auth
 * keyed by the normalized unique student mobile number.
 */
export function studentIdToAuthEmail(mobileId, domain = "students.mta.internal") {
  const normalized = normalizeStudentMobile(mobileId);
  if (!normalized) throw Error("Student mobile number is required.");
  return `${normalized}@${domain}`;
}
