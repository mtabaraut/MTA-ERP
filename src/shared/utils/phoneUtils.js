/**
 * Normalise and validate a parent/guardian mobile number without inventing numbers.
 * - Valid 10-digit Indian mobile numbers (or 11 digits with leading 0) default to +91.
 * - Explicit international prefixes (+ or 00) preserve their registered country code.
 * - WhatsApp URLs strip +, spaces, and punctuation (https://wa.me/<digits>).
 */
export function normalizeParentPhone(rawPhone) {
  const raw = rawPhone == null ? "" : String(rawPhone).trim();
  if (!raw) {
    return {
      raw: "",
      status: "missing",
      display: "Contact number not available",
      telHref: null,
      whatsappNumber: null,
      whatsappUrl: null,
      warning: "Ask school administration to update parent contact details.",
    };
  }

  const compact = raw.replace(/[\s\-().]/g, "");
  if (!/^(?:\+|00)?\d+$/.test(compact)) {
    return {
      raw,
      status: "invalid",
      display: raw,
      telHref: null,
      whatsappNumber: null,
      whatsappUrl: null,
      warning: "Invalid phone number — ask school administration to verify.",
    };
  }

  const hasIntlPrefix = compact.startsWith("+") || compact.startsWith("00");
  let e164Digits = "";

  if (hasIntlPrefix) {
    const stripped = compact.replace(/^\+|^00/, "");
    if (stripped.startsWith("91")) {
      if (!/^91[6-9]\d{9}$/.test(stripped)) {
        return {
          raw,
          status: "invalid",
          display: raw,
          telHref: null,
          whatsappNumber: null,
          whatsappUrl: null,
          warning: "Invalid Indian mobile number — check 10-digit number.",
        };
      }
      e164Digits = stripped;
    } else if (/^[1-9]\d{7,14}$/.test(stripped)) {
      e164Digits = stripped;
    } else {
      return {
        raw,
        status: "invalid",
        display: raw,
        telHref: null,
        whatsappNumber: null,
        whatsappUrl: null,
        warning: "Invalid international phone number format.",
      };
    }
  } else {
    let local = compact;
    if (/^0[6-9]\d{9}$/.test(local)) {
      local = local.slice(1);
    }
    if (/^[6-9]\d{9}$/.test(local)) {
      e164Digits = "91" + local;
    } else if (/^91[6-9]\d{9}$/.test(local)) {
      e164Digits = local;
    } else {
      return {
        raw,
        status: "invalid",
        display: raw,
        telHref: null,
        whatsappNumber: null,
        whatsappUrl: null,
        warning: "Registered mobile number is invalid — update via Admin Portal.",
      };
    }
  }

  const display =
    e164Digits.startsWith("91") && e164Digits.length === 12
      ? `+91 ${e164Digits.slice(2, 7)} ${e164Digits.slice(7)}`
      : `+${e164Digits}`;

  return {
    raw,
    status: "valid",
    display,
    telHref: `tel:+${e164Digits}`,
    whatsappNumber: e164Digits,
    whatsappUrl: `https://wa.me/${e164Digits}`,
    warning: "",
  };
}
