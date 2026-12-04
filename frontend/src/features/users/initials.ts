/** "AR" for Ana Ruiz: the first letters of the first and last words, or one for a one-word name. */
export function initials(name: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return "";
  const last = words.length > 1 ? words[words.length - 1]! : "";
  // Array.from keeps a letter outside the Basic Multilingual Plane whole.
  return (Array.from(first)[0]! + (Array.from(last)[0] ?? "")).toUpperCase();
}
