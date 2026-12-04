import { parseISO } from "date-fns";
import { formatDate } from "../../lib/format";
import type { Person, Recorded } from "../auth/api";

/** A person as the app names them: by the name they gave, never their email (USER-2). */
export function personName(person: Person): string {
  return person.name ?? "No name yet";
}

/** "Ana Ruiz on 14 Nov 2026", for a record page's key facts (USER-4). */
export function addedBy(record: Recorded): string {
  return `${personName(record.created_by)} on ${formatDate(parseISO(record.created_at))}`;
}
