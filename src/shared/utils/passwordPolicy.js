export const MIN_STUDENT_PASSWORD_LENGTH = 12;

const COMMON_PASSWORDS = new Set([
  "123456789012",
  "1234567890123",
  "password1234",
  "password12345",
  "qwertyuiop12",
  "qwerty123456",
  "admin1234567",
  "motherteresa",
  "motherteresa1",
  "welcome12345",
  "student12345",
  "abcdefghijkl",
  "111111111111",
  "000000000000",
]);

function randomIndex(max) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

/**
 * Generates a high-entropy, policy-compliant temporary password using CSPRNG.
 */
export function generateTemporaryPassword(length = 14) {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;

  const targetLen = Math.max(MIN_STUDENT_PASSWORD_LENGTH, length);
  const chars = [
    upper[randomIndex(upper.length)],
    lower[randomIndex(lower.length)],
    digits[randomIndex(digits.length)],
    symbols[randomIndex(symbols.length)],
  ];
  while (chars.length < targetLen) {
    chars.push(all[randomIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

export function evaluatePasswordStrength(
  password,
  { minLength = MIN_STUDENT_PASSWORD_LENGTH, currentPassword = "", forbidValues = [] } = {},
) {
  const value = String(password || "");
  const lowered = value.trim().toLowerCase();

  const hasMinLength = value.length >= minLength;
  const hasLetter = /[a-zA-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasSymbol = /[^A-Za-z0-9]/.test(value);
  const notCommon =
    !COMMON_PASSWORDS.has(lowered) &&
    !forbidValues
      .filter(Boolean)
      .some((v) => lowered.includes(String(v).trim().toLowerCase()));
  const notReused = !currentPassword || value !== currentPassword;

  let score = 0;
  if (hasMinLength) score += 2;
  if (value.length >= 16) score += 1;
  if (hasUpper && hasLower) score += 1;
  if (hasDigit) score += 1;
  if (hasSymbol) score += 1;
  if (!notCommon || !notReused) score = Math.min(score, 1);

  const label =
    score >= 5 ? "Strong" : score >= 3 ? "Good" : score >= 2 ? "Fair" : "Weak";

  return {
    score,
    label,
    checks: {
      hasMinLength,
      hasLetter,
      hasDigitOrSymbol: hasDigit || hasSymbol,
      notCommon,
      notReused,
    },
    valid: hasMinLength && hasLetter && (hasDigit || hasSymbol) && notCommon && notReused,
  };
}

export function assertPasswordPolicy(
  password,
  { minLength = MIN_STUDENT_PASSWORD_LENGTH, currentPassword = "", forbidValues = [] } = {},
) {
  const value = String(password || "");
  const evaluation = evaluatePasswordStrength(value, {
    minLength,
    currentPassword,
    forbidValues,
  });
  if (!evaluation.checks.hasMinLength) {
    throw Error(`Use at least ${minLength} characters for your password.`);
  }
  if (!evaluation.checks.notReused) {
    throw Error("Choose a new password that differs from your current temporary password.");
  }
  if (!evaluation.checks.notCommon) {
    throw Error("This password is too common or contains restricted words. Choose a stronger passphrase.");
  }
  if (!evaluation.checks.hasLetter || !evaluation.checks.hasDigitOrSymbol) {
    throw Error("Include both letters and at least one number or symbol.");
  }
  return evaluation;
}
