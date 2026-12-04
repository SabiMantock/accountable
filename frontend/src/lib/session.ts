// Who is signed in on this browser: the local user (AUTH-7), or a person signed in through
// Supabase, whose client keeps the session in localStorage and renews it (AUTH-3).
import { createClient, isAuthApiError, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { queryClient } from "./queryClient";

/** How the browser signs in, from GET /api/config. */
export type SignInConfig = { signIn: "local" } | { signIn: "supabase"; supabaseUrl: string; publishableKey: string };

/** "ended" is signed out because the API refused the sign-in (AUTH-5). */
export type SessionStatus = "signedIn" | "signedOut" | "ended";

export const SESSION_KEY = ["session"] as const;
export const LOCAL_SESSION_STORAGE = "accountable-session";
export const LOCAL_TOKEN = "local";

export const WRONG_PASSWORD = "That email and password don't match. Try again.";
export const SIGN_IN_UNREACHABLE =
  "Accountable can't reach its sign-in service. Check your internet connection, then try again.";

let config: SignInConfig | undefined;
let supabase: SupabaseClient | undefined;

/** Whether this is local mode, once the backend has said. Before then, the dev server always is. */
export function isLocalMode(): boolean {
  return config ? config.signIn === "local" : import.meta.env.DEV;
}

/** Takes the backend's sign-in settings and reads the session stored in this browser. */
export async function readSession(next: SignInConfig): Promise<SessionStatus> {
  if (JSON.stringify(next) !== JSON.stringify(config)) {
    config = next;
    supabase =
      next.signIn === "supabase"
        ? createClient(next.supabaseUrl, next.publishableKey, { auth: { detectSessionInUrl: false } })
        : undefined;
  }
  return (await currentToken()) ? "signedIn" : "signedOut";
}

/** The token the API checks, or null when nobody is signed in. */
export async function currentToken(): Promise<string | null> {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }
  const local = config?.signIn === "local" && localStorage.getItem(LOCAL_SESSION_STORAGE) === LOCAL_TOKEN;
  return local ? LOCAL_TOKEN : null;
}

export function signInLocally(): void {
  localStorage.setItem(LOCAL_SESSION_STORAGE, LOCAL_TOKEN);
  queryClient.setQueryData(SESSION_KEY, "signedIn");
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error("Sign-in with a password needs Supabase");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (isAuthRetryableFetchError(error)) throw new Error(SIGN_IN_UNREACHABLE);
  if (isAuthApiError(error) && (error.code === "invalid_credentials" || error.status === 400)) {
    throw new Error(WRONG_PASSWORD);
  }
  if (error) throw new Error(`Supabase refused the sign-in: ${error.message}`);
  queryClient.setQueryData(SESSION_KEY, "signedIn");
}

/**
 * Ends the sign-in in this browser and shows the sign-in screen at once. Everything the
 * browser had loaded is dropped, so whoever signs in next sees none of it (AUTH-6).
 */
/**
 * The API refused the sign-in, so the sign-in screen shows "Your sign-in has ended" (AUTH-5).
 * A refusal that comes back after the person has signed out leaves that sign-out as it is.
 */
export async function signInEnded(): Promise<void> {
  if (queryClient.getQueryData(SESSION_KEY) !== "signedOut") await signOut("ended");
}

export async function signOut(status: "signedOut" | "ended" = "signedOut"): Promise<void> {
  localStorage.removeItem(LOCAL_SESSION_STORAGE);
  queryClient.setQueryData(SESSION_KEY, status);
  queryClient.removeQueries({ predicate: (query) => !["session", "config"].includes(String(query.queryKey[0])) });
  // The stored session goes first, then Supabase is told, so this works offline too.
  await supabase?.auth.signOut({ scope: "local" });
}
