import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { StageKey } from "../deals/stages";

/** How long the box waits after the last key before it asks the server. */
export const SEARCH_WAIT_MS = 150;

type Group<T> = { total: number; results: T[] };

export type SearchAnswer = {
  organizations: Group<{ id: number; name: string; industry: string | null }>;
  contacts: Group<{ id: number; name: string; organization_name: string | null }>;
  deals: Group<{ id: number; name: string; stage: StageKey; value: number }>;
};

/** An answer, with the text it answers. */
export type Found = SearchAnswer & { query: string };

/** The text once it has stopped changing for SEARCH_WAIT_MS. An empty box is empty at once. */
function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), text ? SEARCH_WAIT_MS : 0);
    return () => clearTimeout(timer);
  }, [text]);
  return text ? settled : "";
}

/** One answer leads on to the other, as while typing or deleting a letter at a time. */
function related(a: string, b: string): boolean {
  return a.startsWith(b) || b.startsWith(a);
}

/**
 * The top bar's search (SEARCH-3). Each answer is cached under its own text, so a slow
 * answer to earlier text never replaces a later one. While the next answer is on its way,
 * the last one stays on screen if the text has only grown or shrunk since.
 */
export function useSearch(text: string): Found | undefined {
  const typed = text.trim();
  const query = useSettled(typed);
  const { data } = useQuery({
    queryKey: ["search", query],
    queryFn: async (): Promise<Found> => ({
      query,
      ...(await api<SearchAnswer>(`/search?q=${encodeURIComponent(query)}`)),
    }),
    enabled: query !== "",
    placeholderData: keepPreviousData,
  });
  return data && typed && related(data.query, typed) ? data : undefined;
}
