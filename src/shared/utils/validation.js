export function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPhone(phone) {
  return (
    typeof phone === "string" &&
    /^\+?[\d ()-]{7,20}$/.test(phone) &&
    /^\d{7,15}$/.test(phone.replace(/\D/g, ""))
  );
}

export function isNonEmptyText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function normalizeGoogleDriveLink(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw Error(
      "Enter a valid Google Drive URL starting with https://drive.google.com/ or https://docs.google.com/.",
    );
  }
  const host = parsed.hostname.toLowerCase();
  if (
    parsed.protocol !== "https:" ||
    (host !== "drive.google.com" &&
      host !== "docs.google.com" &&
      !host.endsWith(".drive.google.com"))
  ) {
    throw Error(
      "Only https://drive.google.com/ or https://docs.google.com/ links are permitted.",
    );
  }
  return parsed.toString();
}
