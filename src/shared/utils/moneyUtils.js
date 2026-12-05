/**
 * Exact integer currency utilities using minor units (paise).
 * All ledger totals, balances, discounts and receipts MUST operate on integers.
 */

export function rupeesToPaise(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw Error("Enter a valid numeric fee amount.");
    }
    return Math.round(value * 100);
  }
  const str = String(value).trim().replace(/[₹,\s]/g, "");
  if (!str) return 0;
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(str)) {
    throw Error("Enter a valid fee amount (up to 2 decimal places).");
  }
  const neg = str.startsWith("-");
  const clean = neg ? str.slice(1) : str;
  const [whole, frac = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return neg ? -paise : paise;
}

export function paiseToRupeesNumber(paise) {
  const n = Number(paise || 0);
  return Math.round(n) / 100;
}

export function formatINR(paise, { showPaise = false } = {}) {
  const n = Math.round(Number(paise || 0));
  const abs = Math.abs(n);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedWhole = whole.toLocaleString("en-IN");
  const sign = n < 0 ? "-" : "";
  if (!showPaise && rem === 0) return `${sign}₹${formattedWhole}`;
  return `${sign}₹${formattedWhole}.${String(rem).padStart(2, "0")}`;
}

export function formatINRAscii(paise, { showPaise = true } = {}) {
  const n = Math.round(Number(paise || 0));
  const abs = Math.abs(n);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedWhole = whole.toLocaleString("en-IN");
  const sign = n < 0 ? "-" : "";
  if (!showPaise && rem === 0) return `${sign}INR ${formattedWhole}`;
  return `${sign}INR ${formattedWhole}.${String(rem).padStart(2, "0")}`;
}

export function ensurePositivePaise(paise, label = "amount") {
  const n = Number(paise);
  if (!Number.isInteger(n) || n <= 0) {
    throw Error(`Enter a valid positive ${label}.`);
  }
  return n;
}
