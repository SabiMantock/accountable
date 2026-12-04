// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { STORAGE_KEY } from "../../lib/mode";
import { queryClient } from "../../lib/queryClient";
import { LOCAL_SESSION_STORAGE } from "../../lib/session";
import { organizationRow } from "../../test/data";
import { renderApp, renderUi } from "../../test/render";
import { serve } from "../../test/server";
import { UserMenu } from "./UserMenu";

const ANA = { id: 4, name: "Ana Ruiz", email: "ana@team.example" };
const button = () => screen.getByRole("button", { name: "AR, menu for Ana Ruiz" });
// Radix names the menu after its button.
const menu = () => screen.getByRole("menu", { name: "AR, menu for Ana Ruiz" });
const items = () =>
  [...menu().querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((item) => item.textContent);

async function openMenu() {
  serve({ "GET /me": ANA });
  const view = renderUi(<UserMenu />);
  await view.user.click(await screen.findByRole("button", { name: "AR, menu for Ana Ruiz" }));
  return view;
}

afterEach(() => {
  localStorage.removeItem(STORAGE_KEY);
  document.documentElement.removeAttribute("data-theme");
});

describe("the menu under the initials", () => {
  it("is a button with the initials, named for the person, with their name as its tooltip (USER-5)", async () => {
    serve({ "GET /me": ANA });
    const { user } = renderUi(<UserMenu />);
    expect((await screen.findByRole("button", { name: "AR, menu for Ana Ruiz" })).textContent).toBe("AR");
    await user.tab();
    expect(document.activeElement).toBe(button());
    expect((await screen.findByRole("tooltip")).textContent).toBe("Ana Ruiz");
  });

  it("holds the name and email as text, then Change name, the three themes and Sign out (USER-5)", async () => {
    await openMenu();
    expect(items()).toEqual(["Change name", "Light", "Dark", "System", "Sign out"]);
    const name = within(menu()).getByText("Ana Ruiz");
    const email = within(menu()).getByText("ana@team.example");
    const first = within(menu()).getByRole("menuitem", { name: "Change name" });
    for (const text of [name, email]) {
      expect(text.closest('[role="menuitem"]')).toBeNull();
      expect(text.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(within(menu()).getByText("Theme")).toBeTruthy();
    // Nothing stored means System (MODE-2).
    const checked = within(menu())
      .getAllByRole("menuitemradio")
      .filter((radio) => radio.getAttribute("aria-checked") === "true");
    expect(checked.map((radio) => radio.textContent)).toEqual(["System"]);
  });

  it("moves through the items with the arrow keys, and Escape gives focus back to the button", async () => {
    serve({ "GET /me": ANA });
    const { user } = renderUi(<UserMenu />);
    await screen.findByRole("button", { name: "AR, menu for Ana Ruiz" });
    await user.tab();
    await user.keyboard("{Enter}");
    expect(document.activeElement?.textContent).toBe("Change name");
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Light");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Sign out");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it("switches the mode at once and remembers it when Dark is picked (MODE-1)", async () => {
    const { user } = await openMenu();
    await user.click(within(menu()).getByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
    await user.click(button());
    expect(within(menu()).getByRole("menuitemradio", { name: "Dark" }).getAttribute("aria-checked")).toBe("true");

    await user.click(within(menu()).getByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
  });

  it("signs out: the sign-in screen at once, the loaded data cleared, the theme kept (AUTH-6)", async () => {
    localStorage.setItem(STORAGE_KEY, "dark");
    serve({ "GET /organizations": [organizationRow()] });
    const { user, router } = renderApp("/organizations");
    await screen.findByRole("heading", { level: 1, name: "Organizations" });
    await user.click(screen.getByRole("button", { name: "LU, menu for Local user" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(router.state.location.pathname).toBe("/organizations");
    expect(queryClient.getQueryData(["organizations"])).toBeUndefined();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
    expect(localStorage.getItem(LOCAL_SESSION_STORAGE)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
  });
});
