// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp, renderUi } from "../test/render";
import { serve } from "../test/server";
import { TopBar } from "./TopBar";

const nav = () => within(screen.getByRole("navigation", { name: "Main" }));
const current = () =>
  nav()
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("the frame", () => {
  it("starts with a skip link that moves focus to the page", async () => {
    const { user, router } = renderApp("/nowhere");
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "Skip to main content" }));
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(screen.getByRole("main"));
    expect(router.state.location.pathname).toBe("/nowhere");
  });

  it("says when an address isn't a page", async () => {
    renderApp("/nowhere");
    expect(
      within(screen.getByRole("main")).getByRole("heading", { level: 1, name: "This page doesn't exist." }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the dashboard" }).getAttribute("href")).toBe("/");
    expect(document.title).toBe("Page not found · Accountable");
    expect(current()).toEqual([]);
  });

  it("has New deal on every page", async () => {
    serve({ "GET /organizations": [], "GET /contacts": [] });
    const { user } = renderApp("/nowhere");
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: "New deal" }));
    expect(await screen.findByRole("dialog", { name: "New deal" })).toBeTruthy();
  });
});

describe("the top bar", () => {
  it("has the five sections in order", () => {
    renderUi(<TopBar onNewDeal={() => {}} />);
    expect(
      nav()
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"]);
  });

  it.each([
    ["/", "Dashboard"],
    ["/organizations", "Organizations"],
    ["/contacts", "Contacts"],
    ["/deals/12", "Deals"],
    ["/pipeline", "Pipeline"],
  ])("marks the section %s is in", (path, section) => {
    renderUi(<TopBar onNewDeal={() => {}} />, path);
    expect(current()).toEqual([section]);
  });

  it("has the search box, New deal and the initials button on the right, and no mode button (SEARCH-1, USER-5, MODE-1)", () => {
    renderApp("/nowhere");
    const banner = screen.getByRole("banner");
    const search = within(banner).getByRole("combobox", { name: "Search organizations, contacts and deals" });
    const controls = [...banner.querySelectorAll("input, button")].map((control) =>
      control === search ? "search" : (control.getAttribute("aria-label") ?? control.textContent),
    );
    expect(controls).toEqual(["search", "New deal", "LU, menu for Local user"]);
    expect(within(banner).queryByRole("button", { name: /mode/i })).toBeNull();
  });

  it("moves to a section", async () => {
    const { user, router } = renderUi(<TopBar onNewDeal={() => {}} />, "/deals/12");
    await user.click(nav().getByRole("link", { name: "Contacts" }));
    expect(router.state.location.pathname).toBe("/contacts");
    expect(current()).toEqual(["Contacts"]);
  });
});
