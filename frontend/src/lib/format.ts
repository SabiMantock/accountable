// Money, dates and counts, written the way the spec asks (UI-2, UI-3).
import { format, parseISO } from "date-fns";

// One formatter for every call: toLocaleString builds a new one each time, which shows
// when the pipeline formats hundreds of cards at once (PERF-3).
const wholeNumber = new Intl.NumberFormat("en-US");

/** $48,000: whole dollars, always with the currency. */
export function money(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${wholeNumber.format(Math.abs(rounded))}`;
}

/** $48K and $1.2M, for chart axes and labels. */
export function moneyShort(amount: number): string {
  const abs = Math.abs(amount);
  const trim = (n: number) => String(Number(n.toFixed(1)));
  if (abs >= 1_000_000) return `$${trim(amount / 1_000_000)}M`;
  if (abs >= 1_000) return `$${trim(amount / 1_000)}K`;
  return money(amount);
}

/** The largest value a deal can have: the largest whole number a browser holds exactly. The backend has the same limit. */
export const MONEY_MAX = Number.MAX_SAFE_INTEGER;

/** True when the text is written as whole dollars, such as 48000, 48,000 or $48,000, whatever its size. */
export function looksLikeDollars(text: string): boolean {
  return /^\d[\d,]*$/.test(text.trim().replace(/^\$\s*/, ""));
}

/**
 * Reads what the user typed in a money field: 48000, 48,000 and $48,000 all give 48000.
 * Anything that isn't a whole number of dollars from 0 to MONEY_MAX gives null.
 */
export function parseMoney(text: string): number | null {
  if (!looksLikeDollars(text)) return null;
  const value = Number(
    text
      .trim()
      .replace(/^\$\s*/, "")
      .replaceAll(",", ""),
  );
  return Number.isSafeInteger(value) ? value : null;
}

/** Reads a plain date such as 2026-11-14 as local midnight, so it never shifts a day. */
export function parseDay(iso: string): Date {
  return parseISO(iso);
}

/** The plain date of a Date in local time: 2026-11-14. */
export function isoDay(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function todayIso(): string {
  return isoDay(new Date());
}

/** 14 Nov 2026. date-fns writes "Sep", where Chrome's Intl writes "Sept". */
export function formatDate(value: string | Date): string {
  return format(typeof value === "string" ? parseDay(value) : value, "d MMM yyyy");
}

/** 14 Nov 2026, 15:30, in the computer's own time zone, 24-hour. */
export function formatDateTime(value: string | Date): string {
  return format(typeof value === "string" ? parseISO(value) : value, "d MMM yyyy, HH:mm");
}

/** Sunday, 15 Nov 2026. */
export function formatLongDate(value: string | Date): string {
  return format(typeof value === "string" ? parseDay(value) : value, "EEEE, d MMM yyyy");
}

/** "2026-10" as Oct, or as October 2026 when `long`. */
export function formatMonth(month: string, long = false): string {
  return format(parseISO(`${month}-01`), long ? "MMMM yyyy" : "MMM");
}

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

/** 1 deal, 3 deals. */
export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}
