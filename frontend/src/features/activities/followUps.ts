// The follow-up rules, matching the backend's (ACT-5, DASH-6).
import { addDays, differenceInCalendarDays } from "date-fns";
import { parseDay, todayIso } from "../../lib/format";

export type FollowUpBucket = "overdue" | "today" | "next_7_days" | "later";

export const BUCKET_NAMES: Record<FollowUpBucket, string> = {
  overdue: "Overdue",
  today: "Today",
  next_7_days: "Next 7 days",
  later: "Later",
};

export function followUpBucket(date: string, today: string = todayIso()): FollowUpBucket {
  const due = parseDay(date);
  const now = parseDay(today);
  if (due < now) return "overdue";
  if (due.getTime() === now.getTime()) return "today";
  if (due <= addDays(now, 7)) return "next_7_days";
  return "later";
}

export function daysOverdue(date: string, today: string = todayIso()): number {
  return Math.max(0, differenceInCalendarDays(parseDay(today), parseDay(date)));
}

/** "1 day overdue", "3 days overdue". */
export function overdueLabel(days: number): string {
  return `${days} ${days === 1 ? "day" : "days"} overdue`;
}
