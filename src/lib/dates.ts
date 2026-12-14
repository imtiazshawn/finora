/** Calendar-day helpers. Transaction dates are DATE columns, handled as UTC midnight. */

export function todayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function toDbDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function fromDbDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = toDbDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return fromDbDate(d);
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** Monday-based week start. */
export function startOfWeek(iso: string): string {
  const d = toDbDate(iso);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

export function formatDay(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }, locale = "en-GB") {
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(toDbDate(iso));
}

export function relativeDayLabel(iso: string, today: string, locale = "en-GB"): string {
  if (iso === today) return locale === "bn-BD" ? "আজ" : "Today";
  if (iso === addDays(today, -1)) return locale === "bn-BD" ? "গতকাল" : "Yesterday";
  return formatDay(iso, { weekday: "short", day: "numeric", month: "short" }, locale);
}
