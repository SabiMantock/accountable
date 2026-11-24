// A stand-in for the backend in component tests: it answers fetch from a list of routes
// and remembers each request. A request no route matches fails the test that made it.
import { afterEach, expect, vi } from "vitest";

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
  const table: Routes = { ...routes };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = (init.method ?? "GET") as Method;
    const path = url.replace(/^\/api/, "");
    const call: Call = { method, path, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const key = `${method} ${path}`;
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
