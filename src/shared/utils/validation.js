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
