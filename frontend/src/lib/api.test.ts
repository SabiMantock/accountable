// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_CONFIG, SUPABASE_CONFIG } from "../test/server";
import {
  api,
  ApiError,
  BUILT_SERVER_DOWN_MESSAGE,
  errorMessage,
  FieldErrorsError,
  NotFoundError,
  SERVER_DOWN_MESSAGE,
  ServerDownError,
  SignInEndedError,
} from "./api";
import { queryClient } from "./queryClient";
import { LOCAL_SESSION_STORAGE, readSession, SESSION_KEY, signInLocally, signOut } from "./session";

function answer(status: number, body?: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
}

beforeEach(async () => {
  localStorage.clear();
  queryClient.clear();
  await readSession(LOCAL_CONFIG);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("returns the JSON on success, and nothing for a 204", async () => {
    answer(200, [{ id: 1 }]);
    await expect(api("/deals")).resolves.toEqual([{ id: 1 }]);
    answer(204);
    await expect(api("/deals/1", "DELETE")).resolves.toBeUndefined();
  });

  it("sends JSON bodies", async () => {
    answer(201, { id: 1 });
    await api("/organizations", "POST", { name: "Northwind" });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/organizations");
    expect(init).toMatchObject({ method: "POST", body: '{"name":"Northwind"}' });
  });

  it("turns a network failure into server down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = (await api("/deals").catch((e) => e)) as ServerDownError;
    expect(error).toBeInstanceOf(ServerDownError);
    expect(error.message).toBe(SERVER_DOWN_MESSAGE);
  });

  it.each([502, 503, 504])("turns a %i into server down", async (status) => {
    answer(status);
    await expect(api("/deals")).rejects.toBeInstanceOf(ServerDownError);
  });

  it("turns a 404 into not found", async () => {
    answer(404, { detail: "This deal doesn't exist" });
    await expect(api("/deals/99")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("turns a 422 into errors keyed by field", async () => {
    answer(422, { detail: "Check the fields", errors: { name: "Enter a name", value: "Enter a value" } });
    const error = (await api("/deals", "POST", {}).catch((e) => e)) as FieldErrorsError;
    expect(error).toBeInstanceOf(FieldErrorsError);
    expect(error.errors).toEqual({ name: "Enter a name", value: "Enter a value" });
  });

  it.each([
    ["without errors", new Response('{"detail":"Check the fields"}', { status: 422 })],
    ["that isn't JSON", new Response("Unprocessable", { status: 422 })],
  ])("takes a 422 %s as no field errors", async (_kind, response) => {
    vi.stubGlobal("fetch", async () => response);
    const error = (await api("/deals", "POST", {}).catch((e) => e)) as FieldErrorsError;
    expect(error).toBeInstanceOf(FieldErrorsError);
    expect(error.errors).toEqual({});
  });

  it("turns any other failure into a message with its status", async () => {
    answer(500, { detail: "Internal Server Error" });
    const error = (await api("/deals").catch((e) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(500);
    expect(errorMessage(error)).toBe("Something went wrong on the server (500). Try again.");
  });

  it("asks with GET and no body unless told otherwise", async () => {
    answer(200, []);
    await api("/deals");
    expect(vi.mocked(fetch).mock.calls[0]).toEqual(["/api/deals", { method: "GET", headers: {}, body: undefined }]);
  });
});

describe("signing in", () => {
  it("sends the token with every request", async () => {
    signInLocally();
    answer(201, { id: 1 });
    await api("/deals");
    await api("/organizations", "POST", { name: "Northwind" });
    const [[, get], [, post]] = vi.mocked(fetch).mock.calls;
    expect(get?.headers).toEqual({ Authorization: "Bearer local" });
    expect(post?.headers).toEqual({ Authorization: "Bearer local", "Content-Type": "application/json" });
  });

  it("ends the sign-in on a 401, dropping what was loaded (AUTH-5)", async () => {
    signInLocally();
    queryClient.setQueryData(["deals"], [{ id: 1 }]);
    answer(401, { detail: "Sign in to continue" });
    const error = (await api("/deals").catch((e) => e)) as SignInEndedError;
    expect(error).toBeInstanceOf(SignInEndedError);
    expect(errorMessage(error)).toBe("Your sign-in has ended. Sign in again.");
    expect(queryClient.getQueryData(SESSION_KEY)).toBe("ended");
    expect(queryClient.getQueryData(["deals"])).toBeUndefined();
    expect(localStorage.getItem(LOCAL_SESSION_STORAGE)).toBeNull();
  });

  it("leaves a sign-out as it is when a request sent before it comes back refused (AUTH-6)", async () => {
    signInLocally();
    await signOut();
    answer(401, { detail: "Sign in to continue" });
    expect(await api("/deals").catch((e) => e)).toBeInstanceOf(SignInEndedError);
    expect(queryClient.getQueryData(SESSION_KEY)).toBe("signedOut");
  });

  it("words server down for local mode or for the built app (UI-6)", async () => {
    answer(502);
    expect(errorMessage(await api("/deals").catch((e) => e))).toBe(SERVER_DOWN_MESSAGE);
    await readSession(SUPABASE_CONFIG);
    answer(502);
    expect(errorMessage(await api("/deals").catch((e) => e))).toBe(
      "Accountable's server isn't responding. Check your internet connection, then try again.",
    );
    expect(BUILT_SERVER_DOWN_MESSAGE).not.toContain("npm");
  });
});

describe("errorMessage", () => {
  it("is a plain sentence for anything thrown", () => {
    expect(errorMessage(new ServerDownError())).toBe(SERVER_DOWN_MESSAGE);
    expect(errorMessage(new NotFoundError("This deal doesn't exist"))).toBe("This deal doesn't exist");
    expect(errorMessage("boom")).toBe("Something went wrong. Try again.");
  });
});
