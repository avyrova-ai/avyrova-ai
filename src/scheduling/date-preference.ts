import { zonedDatePlusDays } from "./timezone";

/**
 * Interprets a customer's natural-language date preference ("tomorrow",
 * "Friday", "next week", "2026-07-21") as a search window in the business's
 * timezone. Unrecognized input falls back to the next 7 days — the engine
 * offers real availability rather than guessing a specific day.
 */
export interface DateWindow { startOffsetDays: number; days: number; }

const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function parseDatePreference(preference: string | undefined, now: Date, timeZone: string): DateWindow {
  const normalized = (preference ?? "").trim().toLowerCase();
  if (!normalized) return { startOffsetDays: 0, days: 7 };
  if (/\btoday\b/.test(normalized)) return { startOffsetDays: 0, days: 1 };
  if (/\btomorrow\b/.test(normalized)) return { startOffsetDays: 1, days: 1 };
  if (/\bnext week\b/.test(normalized)) return { startOffsetDays: 7, days: 7 };
  if (/\bthis week\b/.test(normalized)) return { startOffsetDays: 0, days: 7 };
  if (/\bweekend\b/.test(normalized)) {
    const today = zonedDatePlusDays(now, 0, timeZone).weekday;
    const untilSaturday = (6 - today + 7) % 7 || 7;
    return { startOffsetDays: untilSaturday, days: 2 };
  }
  const weekdayIndex = WEEKDAY_NAMES.findIndex(name => normalized.includes(name));
  if (weekdayIndex >= 0) {
    const today = zonedDatePlusDays(now, 0, timeZone).weekday;
    const offset = (weekdayIndex - today + 7) % 7 || 7;
    return { startOffsetDays: /\bnext\b/.test(normalized) && offset <= 7 ? offset + (offset === 7 ? 0 : 7) : offset, days: 1 };
  }
  const isoMatch = normalized.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const target = Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]), 12);
    const today = zonedDatePlusDays(now, 0, timeZone);
    const anchor = Date.UTC(today.year, today.month - 1, today.day, 12);
    const offset = Math.round((target - anchor) / 86_400_000);
    if (offset >= 0 && offset <= 60) return { startOffsetDays: offset, days: 1 };
  }
  return { startOffsetDays: 0, days: 7 };
}
