// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LOCAL_SESSION_STORAGE } from "../../lib/session";
import { organizationRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { LOCAL_CONFIG, LOCAL_USER, serve, status, type Call } from "../../test/server";

/** An answer that waits until the test lets it go. */
function held<T>(value: T) {
  let release = () => {};
  const answer = new Promise<T>((resolve) => (release = () => resolve(value)));
  return { answer: () => answer, release };
}

const ORGANIZATIONS = { "GET /organizations": [organizationRow()] };
const page = () => screen.findByRole("heading", { level: 1, name: "Organizations" });

describe("the sign-in gate", () => {
  it("draws only the page background until it knows the session and the person", async () => {
    const config = held(LOCAL_CONFIG);
    const me = held(LOCAL_USER);
    const server = serve({ ...ORGANIZATIONS, "GET /config": config.answer, "GET /me": me.answer });
    const { container } = renderApp("/organizations", { signedIn: false });
    expect(container.innerHTML).toBe("");

    // The session is known once the gate asks who the person is.
    config.release();
    await waitFor(() => expect(server.calls.map((c) => c.path)).toContain("/me"));
    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();

    me.release();
    await page();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
  });

  it("shows the sign-in screen at any address, keeps it, and opens that page after (AUTH-1)", async () => {
    localStorage.removeItem(LOCAL_SESSION_STORAGE);
    serve(ORGANIZATIONS);
    const { user, router } = renderApp("/organizations?q=north", { signedIn: false });
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(document.title).toBe("Sign in · Accountable");
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(router.state.location.pathname + router.state.location.search).toBe("/organizations?q=north");

    await user.click(screen.getByRole("button", { name: "Sign in as local user" }));
    await page();
    expect(document.title).toBe("Organizations · Accountable");
    expect(router.state.location.pathname + router.state.location.search).toBe("/organizations?q=north");
  });

  it("asks a person with no name for it before any page (USER-1)", async () => {
    const server = serve({
      ...ORGANIZATIONS,
      "GET /me": { ...LOCAL_USER, name: null },
      "PATCH /me": (call: Call) => ({ ...LOCAL_USER, ...(call.body as object) }),
    });
    const { user } = renderApp("/organizations", { signedIn: false });
    expect(await screen.findByRole("heading", { level: 1, name: "What's your name?" })).toBeTruthy();
    expect(document.title).toBe("Your name · Accountable");
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();

    await user.type(screen.getByRole("textbox", { name: /^Name/ }), "Ana Ruiz");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await page();
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/me", body: { name: "Ana Ruiz" } }]);
  });

  it("shows the sign-in screen with a message when the API ends the sign-in, then the same page (AUTH-5)", async () => {
    const server = serve({ "GET /organizations": status(401, { detail: "Sign in to continue" }) });
    const { user, router } = renderApp("/organizations");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Your sign-in has ended. Sign in again.");
    expect(router.state.location.pathname).toBe("/organizations");

    server.use(ORGANIZATIONS);
    await user.click(screen.getByRole("button", { name: "Sign in as local user" }));
    await page();
    expect(screen.queryByText("Your sign-in has ended. Sign in again.")).toBeNull();
  });

  it("says when the server can't be reached before anything is known", async () => {
    serve({
      "GET /config": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    renderApp("/organizations", { signedIn: false });
    expect(await screen.findByRole("alert", { name: "Accountable's server isn't responding." })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Sign in" })).toBeNull();
  });
});
