// The DATA rules, as the forms run them before saving. They match the
// backend's rules and messages, so an error reads the same wherever it's found.
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { errorMessage, FieldErrorsError } from "./api";
import { looksLikeDollars, money, MONEY_MAX, parseMoney } from "./format";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s.]+$/;
const WEBSITE = /^https?:\/\/[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

const tooLong = (max: number) => `Use ${max.toLocaleString("en-US")} characters or fewer`;

export const check = {
  name: (text: string) => {
    if (!text.trim()) return "Enter a name";
    return text.trim().length <= 200 || tooLong(200);
  },
  /** A person's own name (USER-1). */
  personName: (text: string) => {
    if (!text.trim()) return "Enter your name";
    return text.trim().length <= 100 || tooLong(100);
  },
  text: (max: number) => (text: string) => text.trim().length <= max || tooLong(max),
  description: (text: string) => {
    if (!text.trim()) return "Enter a description";
    return text.trim().length <= 5000 || tooLong(5000);
  },
  email: (text: string) => !text.trim() || EMAIL.test(text.trim()) || "Enter an email address like name@example.com",
  website: (text: string) => {
    const value = text.trim();
    if (!value) return true;
    const full = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return WEBSITE.test(full) || "Enter a website like northwind.com";
  },
  value: (text: string) => {
    if (!text.trim()) return "Enter a value";
    if (parseMoney(text) !== null) return true;
    if (looksLikeDollars(text)) return `Enter a value of ${money(MONEY_MAX)} or less`;
    return /^\s*\$?\s*-/.test(text) ? "Enter a value of $0 or more" : "Enter a whole number of dollars";
  },
  probability: (text: string) => {
    const ok = /^\d{1,3}$/.test(text.trim()) && Number(text) <= 100;
    return ok || "Enter a whole number from 0 to 100";
  },
  time: (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text.trim()) || "Enter a time like 15:30",
};

/** Blank optional text is sent as null. */
export function orNull(text: string): string | null {
  return text.trim() ? text.trim() : null;
}

/** Only the fields the user changed, for an edit (risk 9 in the plan). */
export function changedOnly<T extends Record<string, unknown>>(
  values: T,
  dirty: Partial<Record<keyof T, unknown>>,
): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([key]) => dirty[key as keyof T])) as Partial<T>;
}

/**
 * Puts the backend's 422 messages under their fields, focusing the first one
 * in form order. `rename` maps a backend field to the form's own, where they
 * differ. Anything it can't place is returned as a general message.
 */
export function showServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldsInOrder: readonly Path<T>[],
  rename: Record<string, Path<T>> = {},
): string | null {
  if (!(error instanceof FieldErrorsError)) return errorMessage(error);
  const errors = Object.fromEntries(
    Object.entries(error.errors).map(([key, message]) => [rename[key] ?? key, message]),
  );
  let focused = false;
  for (const field of fieldsInOrder) {
    const message = errors[field];
    if (!message) continue;
    setError(field, { type: "server", message }, { shouldFocus: !focused });
    focused = true;
  }
  const unplaced = Object.entries(errors).filter(([key]) => !fieldsInOrder.includes(key as Path<T>));
  return unplaced.length ? unplaced.map(([, message]) => message).join(" ") : null;
}
