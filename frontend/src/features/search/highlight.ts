/** A name cut around the first part that matches the query, ignoring case (SEARCH-4). */
export type Highlighted = { before: string; match: string; after: string };

/**
 * Where `query` is in `name`, ignoring case, accented capitals included. Each place is
 * compared in the name's own letters, so when lowercasing changes a word's length, as
 * "ß" against "ss", it finds nothing rather than the wrong part.
 */
export function highlight(name: string, query: string): Highlighted | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;
  for (let at = 0; at + needle.length <= name.length; at++) {
    const part = name.slice(at, at + needle.length);
    if (part.toLowerCase() === needle) {
      return { before: name.slice(0, at), match: part, after: name.slice(at + needle.length) };
    }
  }
  return null;
}
