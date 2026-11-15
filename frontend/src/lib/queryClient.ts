import { MutationCache, QueryClient, type QueryKey } from "@tanstack/react-query";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      /** A deleted record's key, such as ["deals", 12]: dropped from the cache, not refetched. */
      deleted?: QueryKey;
      /** The move on the pipeline handles its own cache (phase 8). */
      skipRefresh?: boolean;
    };
  }
}

function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, i) => key[i] === part);
}

/**
 * After any successful change, every cached query is refreshed, so each screen
 * shows the change on its next look. At a few hundred records on a local server
 * that costs nothing noticeable, and it needs no list of which change touches what.
 */
export const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
  mutationCache: new MutationCache({
    onSuccess: (_data, _variables, _context, mutation) => {
      const deleted = mutation.meta?.deleted;
      if (deleted) queryClient.removeQueries({ queryKey: deleted });
      return queryClient.invalidateQueries({
        predicate: (query) => !deleted || !startsWith(query.queryKey, deleted),
      });
    },
  }),
});
