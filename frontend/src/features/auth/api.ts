import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { queryClient } from "../../lib/queryClient";
import { readSession, SESSION_KEY, type SessionStatus, type SignInConfig } from "../../lib/session";

/** The signed-in person. The name is null until they give it (USER-1). */
export type Me = { id: number; name: string | null; email: string | null };

/** Someone who added or last changed a record, by their name as it is now (USER-4). */
export type Person = { id: number; name: string | null };

/** Who added an organization, contact, deal or activity and who last changed it, and when (USER-3). */
export type Recorded = { created_at: string; updated_at: string; created_by: Person; updated_by: Person };

export function useConfig() {
  return useQuery({ queryKey: ["config"], queryFn: () => api<SignInConfig>("/config"), staleTime: Infinity });
}

export function useSession(config: SignInConfig | undefined) {
  return useQuery<SessionStatus>({
    queryKey: SESSION_KEY,
    queryFn: () => readSession(config!),
    enabled: config !== undefined,
    staleTime: Infinity,
  });
}

export function useMe(signedIn = true) {
  // Only the person changes it, and saving puts the new name straight in the cache.
  return useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/me"), enabled: signedIn, staleTime: Infinity });
}

export function useSaveName() {
  return useMutation({
    mutationFn: (name: string) => api<Me>("/me", "PATCH", { name }),
    // At once, so the name screen gives way without waiting for the refetch.
    onSuccess: (me) => queryClient.setQueryData(["me"], me),
  });
}
