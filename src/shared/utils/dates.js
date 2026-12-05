export const zone = "Asia/Kolkata";

export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export const dayOffset = (offset, from = today()) => {
  const date = new Date(from + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};

export const displayDate = (
  value,
  options = { day: "numeric", month: "short" },
) => {
  if (!value) return "—";
  const str = String(value);
  const d = new Date(str.length === 10 ? str + "T12:00:00Z" : str);
  return Number.isNaN(d.getTime())
    ? str
    : new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone }).format(d);
};

export const weekday = (date = today()) =>
  new Date(date + "T12:00:00Z").getUTCDay();

export const schoolTime = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());

export const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const isDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  dayOffset(0, value) === value;

export const monthKey = (date = today()) => date.slice(0, 7);

export function addMonths(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1, 12));
  return d.toISOString().slice(0, 7);
}

export function formatMonthYear(ym) {
  return displayDate(ym + "-01", { month: "long", year: "numeric" });
}

export function startOfWeek(date = today()) {
  const dow = weekday(date);
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  return dayOffset(mondayOffset, date);
}

export function weekDates(date = today()) {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => dayOffset(i, start));
}

export function monthDaysGrid(ym) {
  const firstDay = ym + "-01";
  const start = startOfWeek(firstDay);
  return Array.from({ length: 42 }, (_, i) => {
    const date = dayOffset(i, start);
    return { date, inMonth: date.startsWith(ym) };
  });
}

// Weekday names are accepted as a range or comma-separated list in school settings.
export function parseWorkingDays(value) {
  if (Array.isArray(value))
    return [...new Set(value.map(Number))].filter(
      (n) => Number.isInteger(n) && n >= 0 && n <= 6,
    );
  const names = days.map((d) => d.slice(0, 3).toLowerCase());
  const number = (v) => names.indexOf(v.trim().slice(0, 3).toLowerCase());
  const range = String(value || "Monday–Saturday").split(/\s*[–—-]\s*/);
  if (range.length === 2) {
    const start = number(range[0]),
      end = number(range[1]);
    if (start < 0 || end < 0) return [];
    return Array.from(
      { length: ((end - start + 7) % 7) + 1 },
      (_, i) => (start + i) % 7,
    );
  }
  return [...new Set(range[0].split(",").map(number))].filter((n) => n >= 0);
}
export function schoolWorkingDay(db, date, sessionId = db.sessionId) {
  const term = db.academicSessions.find((s) => s.id === sessionId);
  const working = parseWorkingDays(
    term?.workingDays ||
      db.settings?.workingDays ||
      db.staffAttendancePolicy?.workingDays,
  );
  return (
    working.includes(weekday(date)) &&
    !(
      term?.vacationStart &&
      date >= term.vacationStart &&
      date <= term.vacationEnd
    ) &&
    !db.academicEvents.some(
      (e) =>
        e.category === "Holidays" &&
        e.status !== "Archived" &&
        (!e.sessionId || e.sessionId === sessionId) &&
        e.date === date,
    )
  );
}
