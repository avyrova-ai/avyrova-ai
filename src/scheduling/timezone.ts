/**
 * Timezone math built on Intl only — no date library, safe on Cloudflare Workers.
 * Business availability is stored as local wall-clock times in the organization's
 * timezone; these helpers convert between those and UTC instants.
 */

export interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number; weekday: number; }

const partFormatters = new Map<string, Intl.DateTimeFormat>();
const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = partFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short" });
    partFormatters.set(timeZone, formatter);
  }
  return formatter;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Wall-clock parts of a UTC instant in the given timezone. */
export function zonedParts(at: Date, timeZone: string): ZonedParts {
  const parts = Object.fromEntries(formatterFor(timeZone).formatToParts(at).map(part => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: parts.hour === "24" ? 0 : Number(parts.hour), minute: Number(parts.minute), weekday: WEEKDAYS.indexOf(parts.weekday) };
}

/** Offset (ms) of the timezone at a given instant: local wall time = UTC + offset. */
function timezoneOffset(at: Date, timeZone: string): number {
  const parts = zonedParts(at, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, at.getUTCSeconds());
  return asUtc - at.getTime();
}

/**
 * The UTC instant for a wall-clock date + "HH:MM" in a timezone.
 * Two-pass correction handles DST transitions around the target time.
 */
export function utcInstant(date: { year: number; month: number; day: number }, time: string, timeZone: string): Date {
  const [hour, minute] = time.split(":").map(Number);
  const naive = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
  let offset = timezoneOffset(new Date(naive), timeZone);
  offset = timezoneOffset(new Date(naive - offset), timeZone);
  return new Date(naive - offset);
}

/** Calendar date `daysAhead` days after the given instant, in the timezone. */
export function zonedDatePlusDays(from: Date, daysAhead: number, timeZone: string): { year: number; month: number; day: number; weekday: number } {
  // Noon anchor avoids day-shift artifacts across DST boundaries.
  const today = zonedParts(from, timeZone);
  const anchor = new Date(Date.UTC(today.year, today.month - 1, today.day, 12) + daysAhead * 86_400_000);
  const parts = zonedParts(anchor, timeZone);
  return { year: parts.year, month: parts.month, day: parts.day, weekday: parts.weekday };
}

/** Human-readable slot label in the organization's timezone, e.g. "Mon, Jul 20 at 10:00 AM". */
export function formatSlotLabel(at: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(at);
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(at);
  return `${day} at ${time}`;
}
