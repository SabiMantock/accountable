import { formatMonth } from "../../lib/format";
import type { Dashboard } from "./api";

export type MonthPoint = Dashboard["months"][number] & { short: string; full: string; year: string };

export function monthPoints(months: Dashboard["months"]): MonthPoint[] {
  return months.map((m) => ({
    ...m,
    short: formatMonth(m.month),
    full: formatMonth(m.month, true),
    year: m.month.slice(0, 4),
  }));
}

/** The year goes under January and under the first month shown. */
export function showsYear(points: MonthPoint[], index: number, firstShown = 0): boolean {
  return index === firstShown || points[index].month.endsWith("-01");
}
