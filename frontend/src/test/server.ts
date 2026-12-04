// A stand-in for the backend in component tests: it answers fetch from a list of routes
// and remembers each request. A request no route matches fails the test that made it.
// Unless a test answers them itself, GET /config and GET /me answer as local mode's
// signed-in local user, and they aren't listed in `calls`.
import { afterEach, expect, vi } from "vitest";
import type { Me } from "../features/auth/api";
import type { SignInConfig } from "../lib/session";

export const LOCAL_CONFIG: SignInConfig = { signIn: "local" };
export const LOCAL_USER: Me = { id: 9, name: "Local user", email: null };
const SIGNED_IN: Routes = { "GET /config": LOCAL_CONFIG, "GET /me": LOCAL_USER };

// The built app's sign-in, through supabase-js to a stand-in for Supabase Auth.
export const SUPABASE_CONFIG: SignInConfig = {
  signIn: "supabase",
  supabaseUrl: "https://team-project.supabase.co",
  publishableKey: "sb_publishable_stand_in",
};
export const SUPABASE_SIGN_IN = `POST ${SUPABASE_CONFIG.supabaseUrl}/auth/v1/token?grant_type=password`;
export const SUPABASE_SIGN_OUT = `POST ${SUPABASE_CONFIG.supabaseUrl}/auth/v1/logout?scope=local`;

/** What Supabase Auth answers a correct email and password with. */
export function supabaseSession(email = "ana@team.example", accessToken = "token-for-ana") {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: "refresh-for-ana",
    user: {
      id: "person-a",
      aud: "authenticated",
      role: "authenticated",
      email,
      app_metadata: { provider: "email" },
      user_metadata: {},
      created_at: "2026-11-01T09:00:00Z",
    },
  };
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";
export type Call = { method: Method; path: string; body: unknown };
type Answer = unknown | ((call: Call) => unknown);
/** Such as { "GET /deals": [deal()], "POST /deals": (call) => deal() }. */
export type Routes = Record<string, Answer>;

/** An answer that isn't a 200, such as status(404), or status(422, { errors: { name: "Enter a name" } }). */
export function status(code: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status: code });
}

// lib/api.ts shows a failed fetch as "server down", so throwing alone could go unnoticed.
const unanswered: string[] = [];
afterEach(() => {
  expect(unanswered.splice(0), "requests the test has no answer for").toEqual([]);
});

export function serve(routes: Routes) {
  const calls: Call[] = [];
  const table: Routes = { ...SIGNED_IN, ...routes };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? "GET") as Method;
    const path = url.replace(/^\/api/, "");
    const call: Call = { method, path, body: init.body ? JSON.parse(String(init.body)) : undefined };
    const key = `${method} ${path}`;
    if (!(key in SIGNED_IN) || table[key] !== SIGNED_IN[key]) calls.push(call);
    if (!(key in table)) {
      unanswered.push(key);
      throw new Error(`No answer for ${key}`);
    }
    const route = table[key];
    const answer = typeof route === "function" ? await (route as (call: Call) => unknown)(call) : route;
    if (answer instanceof Response) return answer.clone();
    if (answer === undefined) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  return {
    calls,
    /** Changes answers part-way through a test. */
    use: (more: Routes) => Object.assign(table, more),
    /** The requests that change data. */
    writes: () => calls.filter((c) => c.method !== "GET"),
  };
}
