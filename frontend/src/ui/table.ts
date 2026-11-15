// Searching, sorting and paging rules shared by every table (TBL-2, TBL-3, TBL-1).

export type Cell = string | number | null | undefined;

export function isEmpty(value: Cell): boolean {
  return value === null || value === undefined || value === "";
}

/** A to Z ignoring case, numbers by size. Empty values aren't compared here. */
export function compareValues(a: Cell, b: Cell): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true });
}

/** Sorts a copy, with empty values last whichever way it's sorted. Ties keep their order. */
export function sortRows<T>(rows: T[], value: (row: T) => Cell, descending: boolean): T[] {
  return [...rows].sort((rowA, rowB) => {
    const a = value(rowA);
    const b = value(rowB);
    if (isEmpty(a) && isEmpty(b)) return 0;
    if (isEmpty(a)) return 1;
    if (isEmpty(b)) return -1;
    const order = compareValues(a, b);
    return descending ? -order : order;
  });
}

/** True when any searched field contains the query, ignoring case. An empty query matches everything. */
export function matchesSearch(fields: Cell[], query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => !isEmpty(field) && String(field).toLowerCase().includes(needle));
}

export const PAGE_SIZE = 25;

/** "26–50 of 132". */
export function pageLabel(pageIndex: number, total: number, pageSize = PAGE_SIZE): string {
  if (total === 0) return "0 of 0";
  const first = pageIndex * pageSize + 1;
  const last = Math.min(total, first + pageSize - 1);
  return `${first.toLocaleString("en-US")}–${last.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`;
}

export function pageCount(total: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
