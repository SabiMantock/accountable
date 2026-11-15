import { afterEach, describe, expect, it, vi } from "vitest";
import { api, FieldErrorsError, NotFoundError, SERVER_DOWN_MESSAGE, ServerDownError } from "./api";

function answer(status: number, body?: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
}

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
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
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
});
