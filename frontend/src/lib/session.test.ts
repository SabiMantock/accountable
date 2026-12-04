// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  LOCAL_CONFIG,
  serve,
  status,
  SUPABASE_CONFIG,
  SUPABASE_SIGN_IN,
  SUPABASE_SIGN_OUT,
  supabaseSession,
} from "../test/server";
import { queryClient } from "./queryClient";
import {
  currentToken,
  isLocalMode,
  LOCAL_SESSION_STORAGE,
  readSession,
  SESSION_KEY,
  SIGN_IN_UNREACHABLE,
  signInLocally,
  signInWithPassword,
  signOut,
  WRONG_PASSWORD,
} from "./session";

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
});

describe("the local session", () => {
  it("is stored in this browser and read back", async () => {
    expect(await readSession(LOCAL_CONFIG)).toBe("signedOut");
    expect(await currentToken()).toBeNull();
    expect(isLocalMode()).toBe(true);

    signInLocally();
    expect(localStorage.getItem(LOCAL_SESSION_STORAGE)).toBe("local");
    expect(queryClient.getQueryData(SESSION_KEY)).toBe("signedIn");
    // As after a reload or in a new tab (AUTH-3).
    expect(await readSession(LOCAL_CONFIG)).toBe("signedIn");
    expect(await currentToken()).toBe("local");
  });

  it("ignores anything else stored under its name", async () => {
    localStorage.setItem(LOCAL_SESSION_STORAGE, "someone-else");
    expect(await readSession(LOCAL_CONFIG)).toBe("signedOut");
  });

  it("signs out, dropping everything loaded but the sign-in settings (AUTH-6)", async () => {
    await readSession(LOCAL_CONFIG);
    signInLocally();
    queryClient.setQueryData(["deals"], [{ id: 1 }]);
    queryClient.setQueryData(["me"], { id: 9, name: "Local user", email: null });
    queryClient.setQueryData(["config"], LOCAL_CONFIG);

    await signOut();
    expect(localStorage.getItem(LOCAL_SESSION_STORAGE)).toBeNull();
    expect(await currentToken()).toBeNull();
    expect(queryClient.getQueryData(SESSION_KEY)).toBe("signedOut");
    expect(queryClient.getQueryData(["deals"])).toBeUndefined();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
    expect(queryClient.getQueryData(["config"])).toEqual(LOCAL_CONFIG);
  });
});

describe("a Supabase session", () => {
  it("signs in through Supabase with the email and password, and keeps the token", async () => {
    const server = serve({ [SUPABASE_SIGN_IN]: supabaseSession() });
    expect(await readSession(SUPABASE_CONFIG)).toBe("signedOut");
    expect(isLocalMode()).toBe(false);

    await signInWithPassword("ana@team.example", "correct horse");
    expect(server.calls).toEqual([
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({ email: "ana@team.example", password: "correct horse" }),
      }),
    ]);
    expect(queryClient.getQueryData(SESSION_KEY)).toBe("signedIn");
    expect(await currentToken()).toBe("token-for-ana");
    expect(await readSession(SUPABASE_CONFIG)).toBe("signedIn");
    // The local session means nothing to the built app (AUTH-8).
    expect(localStorage.getItem(LOCAL_SESSION_STORAGE)).toBeNull();
  });

  it("says when the email and password don't match", async () => {
    serve({ [SUPABASE_SIGN_IN]: status(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }) });
    await readSession(SUPABASE_CONFIG);
    await expect(signInWithPassword("ana@team.example", "wrong")).rejects.toThrow(WRONG_PASSWORD);
    expect(await currentToken()).toBeNull();
  });

  it("says when Supabase can't be reached", async () => {
    serve({
      [SUPABASE_SIGN_IN]: () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await readSession(SUPABASE_CONFIG);
    await expect(signInWithPassword("ana@team.example", "correct horse")).rejects.toThrow(SIGN_IN_UNREACHABLE);
  });

  it("signs out of this browser, and tells Supabase", async () => {
    const server = serve({ [SUPABASE_SIGN_IN]: supabaseSession(), [SUPABASE_SIGN_OUT]: undefined });
    await readSession(SUPABASE_CONFIG);
    await signInWithPassword("ana@team.example", "correct horse");
    queryClient.setQueryData(["organizations"], [{ id: 1 }]);

    await signOut();
    expect(await currentToken()).toBeNull();
    expect(await readSession(SUPABASE_CONFIG)).toBe("signedOut");
    expect(queryClient.getQueryData(["organizations"])).toBeUndefined();
    expect(server.calls.map((c) => c.method + " " + c.path)).toContain(SUPABASE_SIGN_OUT);
  });
});
