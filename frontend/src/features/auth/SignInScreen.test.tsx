// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { organizationRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status, SUPABASE_CONFIG, SUPABASE_SIGN_IN, supabaseSession, type Routes } from "../../test/server";

const ORGANIZATIONS = { "GET /organizations": [organizationRow()] };

beforeEach(() => localStorage.clear());

/** The built app's sign-in screen, at /organizations. */
async function openBuilt(routes: Routes = {}) {
  const server = serve({ ...ORGANIZATIONS, "GET /config": SUPABASE_CONFIG, ...routes });
  const view = renderApp("/organizations", { signedIn: false });
  await screen.findByRole("heading", { level: 1, name: "Sign in" });
  const email = screen.getByRole("textbox", { name: "Email" }) as HTMLInputElement;
  const password = screen.getByLabelText("Password") as HTMLInputElement;
  const signIn = screen.getByRole("button", { name: "Sign in" });
  const signInCalls = () => server.calls.filter((c) => `${c.method} ${c.path}` === SUPABASE_SIGN_IN);
  return { ...view, server, email, password, signIn, signInCalls };
}

describe("the built app's sign-in screen", () => {
  it("has the email, the password and the button, and no other way in (AUTH-1, AUTH-8)", async () => {
    await openBuilt();
    const panel = screen.getByRole("region", { name: "Sign in" });
    expect(within(panel).getByText("Your team's customers and deals, in one place")).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Sign in"]);
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryByText(/local user/)).toBeNull();
    expect(screen.getByText("No account? Ask whoever runs Accountable for your team to add you.")).toBeTruthy();
  });

  it("says when the email and password don't match, keeping the email (AUTH-2)", async () => {
    const { user, email, password, signIn } = await openBuilt({
      [SUPABASE_SIGN_IN]: status(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }),
    });
    await user.type(email, "ana@team.example");
    await user.type(password, "wrong");
    await user.click(signIn);
    expect((await screen.findByRole("alert")).textContent).toBe("That email and password don't match. Try again.");
    expect(email.value).toBe("ana@team.example");
    expect(password.value).toBe("");
    expect(document.activeElement).toBe(password);
  });

  it("asks for each empty field without asking Supabase", async () => {
    const { user, signIn, signInCalls } = await openBuilt();
    await user.click(signIn);
    expect(await screen.findByText("Enter your email")).toBeTruthy();
    expect(screen.getByText("Enter your password")).toBeTruthy();
    expect(signInCalls()).toEqual([]);
  });

  it("says when Supabase can't be reached", async () => {
    const { user, email, password, signIn } = await openBuilt({
      [SUPABASE_SIGN_IN]: () => {
        throw new TypeError("Failed to fetch");
      },
    });
    await user.type(email, "ana@team.example");
    await user.type(password, "correct horse");
    await user.click(signIn);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Accountable can't reach its sign-in service. Check your internet connection, then try again.",
    );
  });

  it("reads Signing in… and can't be pressed again, then opens the page", async () => {
    let release = () => {};
    const answered = new Promise<void>((resolve) => (release = resolve));
    const { user, email, password, signIn, signInCalls, server } = await openBuilt({
      [SUPABASE_SIGN_IN]: () => answered.then(() => supabaseSession()),
    });
    await user.type(email, "  ana@team.example ");
    await user.type(password, "correct horse");
    await user.click(signIn);
    const busy = await screen.findByRole("button", { name: "Signing in…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    await user.click(busy);
    expect(signInCalls()).toHaveLength(1);
    expect(signInCalls()[0]?.body).toMatchObject({ email: "ana@team.example", password: "correct horse" });

    release();
    expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeTruthy();
    expect(server.calls.some((c) => c.path === "/organizations")).toBe(true);
  });
});

describe("local mode's sign-in screen (AUTH-7)", () => {
  it("has only the local button", async () => {
    serve(ORGANIZATIONS);
    renderApp("/organizations", { signedIn: false });
    await screen.findByRole("heading", { level: 1, name: "Sign in" });
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Sign in as local user"]);
    expect(screen.queryAllByRole("textbox")).toEqual([]);
    expect(
      screen.getByText("This copy of Accountable runs on this computer, with its own data and no password."),
    ).toBeTruthy();
  });
});
