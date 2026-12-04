// @vitest-environment jsdom
import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/render";
import { serve } from "../../test/server";
import type { StageKey } from "../deals/stages";
import type { SearchAnswer } from "./api";
import { SearchBox } from "./SearchBox";

const NAME = "Search organizations, contacts and deals";

const org = (id: number, name: string, industry: string | null = "Retail") => ({ id, name, industry });
const contact = (id: number, name: string, organization_name: string | null = "Northwind Traders") => ({
  id,
  name,
  organization_name,
});
const deal = (id: number, name: string, stage: StageKey = "proposal", value = 12000) => ({ id, name, stage, value });
const all = <T,>(results: T[], total = results.length) => ({ total, results });

function answer(parts: Partial<SearchAnswer>): SearchAnswer {
  const none = { total: 0, results: [] };
  return { organizations: none, contacts: none, deals: none, ...parts };
}

function held<T>(value: T) {
  let release = () => {};
  const promise = new Promise<T>((resolve) => (release = () => resolve(value)));
  return { answer: () => promise, release };
}

const box = () => screen.getByRole("combobox", { name: NAME }) as HTMLInputElement;
const options = () => screen.queryAllByRole("option").map((option) => option.getAttribute("aria-label"));
const headings = () =>
  screen
    .getAllByRole("group")
    .map((group) => document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent);
const shownMessage = (text: string) => screen.getAllByText(text).filter((el) => el.getAttribute("role") !== "status");

afterEach(() => {
  vi.useRealTimers();
});

describe("the top bar's search", () => {
  it("is a combobox named for screen readers, with the placeholder Search (SEARCH-1)", () => {
    renderUi(<SearchBox />);
    expect(box().placeholder).toBe("Search");
    expect(screen.queryAllByRole("option")).toEqual([]);
  });

  // With fake timers, the keys are typed with fireEvent: user-event waits on a real timer
  // between keys, which Testing Library only moves on under Jest's fake timers.
  describe("asking the server", () => {
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    const type = (text: string) => fireEvent.change(box(), { target: { value: text } });

    function setUp() {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      renderUi(<SearchBox />);
    }

    it("asks once, 150ms after the last key", async () => {
      const server = serve({ "GET /search?q=ac": answer({ organizations: all([org(1, "Acme Corp")]) }) });
      setUp();
      type("a");
      await wait(100);
      type("ac");
      await wait(149);
      expect(server.calls).toEqual([]);
      await wait(1);
      expect(server.calls.map((call) => call.path)).toEqual(["/search?q=ac"]);
      await wait(0);
      expect(options()).toEqual(["Acme Corp, Retail"]);
    });

    it("shows only the latest answer when an earlier one arrives late", async () => {
      const late = held(answer({ organizations: all([org(1, "Acme Corp")]) }));
      serve({
        "GET /search?q=a": late.answer,
        "GET /search?q=ac": answer({ contacts: all([contact(2, "Acorn Lee")]) }),
      });
      setUp();
      type("a");
      await wait(150);
      type("ac");
      await wait(150);
      await wait(0);
      expect(options()).toEqual(["Acorn Lee, Northwind Traders"]);
      late.release();
      await wait(0);
      await wait(0);
      expect(options()).toEqual(["Acorn Lee, Northwind Traders"]);
    });
  });

  it("groups the results in order, leaves out an empty group and counts a full one (SEARCH-3)", async () => {
    serve({
      "GET /search?q=no": answer({
        organizations: all([org(1, "Northwind Traders")]),
        contacts: all(
          [1, 2, 3, 4, 5].map((n) => contact(10 + n, `Nora ${n}`)),
          12,
        ),
      }),
    });
    const { user } = renderUi(<SearchBox />);
    await user.type(box(), "no");
    await screen.findByRole("option", { name: "Northwind Traders, Retail" });
    expect(headings()).toEqual(["Organizations", "Contacts, 5 of 12"]);
    expect(options()).toHaveLength(6);
  });

  it("bolds the match and shows each result's detail, a deal's with its stage dot and value (SEARCH-4)", async () => {
    serve({
      "GET /search?q=acme": answer({
        organizations: all([org(1, "Big ACME Ltd", "Retail"), org(4, "Acme Holdings", null)]),
        contacts: all([contact(2, "Acme Buyer", null)]),
        deals: all([deal(3, "Acme renewal", "lost", 12000)]),
      }),
    });
    const { user } = renderUi(<SearchBox />);
    await user.type(box(), "acme");
    const organization = await screen.findByRole("option", { name: "Big ACME Ltd, Retail" });
    expect(headings()).toEqual(["Organizations", "Contacts", "Deals"]);
    expect(organization.querySelector("strong")?.textContent).toBe("ACME");

    expect(organization.textContent).toBe("Big ACME Ltd Retail");
    expect(screen.getByRole("option", { name: "Acme Holdings" }).textContent).toBe("Acme Holdings");
    expect(screen.getByRole("option", { name: "Acme Buyer, No organization" })).toBeTruthy();

    const found = screen.getByRole("option", { name: "Acme renewal, Lost · $12,000" });
    expect(found.querySelector("strong")?.textContent).toBe("Acme");
    expect(found.textContent).toBe("Acme renewal  Lost · $12,000");
    const dot = found.querySelector<HTMLElement>('[aria-hidden="true"]')!;
    expect(dot.style.background).toBe("var(--sea-mist)");
    expect(within(found).getByText("$12,000").className).toContain("money");
  });

  it("opens the chosen result, clears the box and closes the list (SEARCH-5)", async () => {
    serve({ "GET /search?q=depot": answer({ deals: all([deal(3, "Depot cameras")]) }) });
    const { user, router } = renderUi(<SearchBox />);
    await user.type(box(), "depot");
    await user.click(await screen.findByRole("option", { name: /^Depot cameras/ }));
    expect(router.state.location.pathname).toBe("/deals/3");
    expect(box().value).toBe("");
    expect(options()).toEqual([]);
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("keeps every letter typed straight after choosing a result from the keyboard", async () => {
    serve({ "GET /search?q=depot": answer({ deals: all([deal(3, "Depot cameras")]) }) });
    const { user, router } = renderUi(<SearchBox />);
    await user.type(box(), "depot");
    await screen.findByRole("option", { name: /^Depot cameras/ });
    await user.keyboard("{ArrowDown}{Enter}");
    expect(router.state.location.pathname).toBe("/deals/3");
    expect(box().value).toBe("");
    // No click first: focus is still in the box, so the next search is typed straight in.
    await user.keyboard("depot");
    expect(box().value).toBe("depot");
    await screen.findByRole("option", { name: /^Depot cameras/ });
  });

  it('says "Nothing matches" with what was typed, without its spaces (SEARCH-6)', async () => {
    serve({ "GET /search?q=acme": answer({}) });
    const { user } = renderUi(<SearchBox />);
    await user.type(box(), " acme ");
    await screen.findByText('Nothing matches "acme"', { selector: "[role=status]" });
    expect(shownMessage('Nothing matches "acme"')).toHaveLength(1);
    expect(options()).toEqual([]);
  });

  it("works from the keyboard alone, across the groups (SEARCH-7)", async () => {
    serve({
      "GET /search?q=ac": answer({
        organizations: all([org(1, "Acme Corp")]),
        contacts: all([contact(2, "Acorn Lee"), contact(5, "Tracy Acker")]),
        deals: all([deal(3, "Acme renewal")]),
      }),
    });
    const { user, router } = renderUi(<SearchBox />);
    const highlighted = () => document.getElementById(box().getAttribute("aria-activedescendant") ?? "")?.ariaLabel;

    await user.type(box(), "ac");
    await screen.findByRole("option", { name: "Acme Corp, Retail" });
    await user.keyboard("{ArrowDown}");
    expect(highlighted()).toBe("Acme Corp, Retail");
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(highlighted()).toBe("Acme renewal, Proposal · $12,000");
    await user.keyboard("{ArrowUp}");
    expect(highlighted()).toBe("Tracy Acker, Northwind Traders");
    await user.keyboard("{Enter}");
    expect(router.state.location.pathname).toBe("/contacts/5");
    expect(box().value).toBe("");

    await user.type(box(), "ac");
    await screen.findByRole("option", { name: "Acme Corp, Retail" });
    await user.keyboard("{Escape}");
    expect(options()).toEqual([]);
    expect(box().value).toBe("ac");
    await user.keyboard("{Escape}");
    expect(box().value).toBe("");
    expect(router.state.location.pathname).toBe("/contacts/5");
  });

  it("tells screen readers how many results there are as they change (SEARCH-7)", async () => {
    serve({
      "GET /search?q=n": answer({
        organizations: all([org(1, "Northwind Traders")]),
        contacts: all(
          [1, 2, 3, 4, 5].map((n) => contact(10 + n, `Nora ${n}`)),
          12,
        ),
      }),
      "GET /search?q=no": answer({ organizations: all([org(1, "Northwind Traders")]) }),
    });
    const { user } = renderUi(<SearchBox />);
    await user.type(box(), "n");
    expect((await screen.findByText("Showing 6 of 13 results")).getAttribute("role")).toBe("status");
    await user.type(box(), "o");
    expect((await screen.findByText("1 result")).getAttribute("role")).toBe("status");
  });

  it("doesn't open a result when focus leaves the box", async () => {
    serve({ "GET /search?q=acme": answer({ organizations: all([org(1, "Acme Corp")]) }) });
    const { user, router } = renderUi(<SearchBox />);
    await user.type(box(), "acme");
    await screen.findByRole("option", { name: "Acme Corp, Retail" });
    await user.keyboard("{ArrowDown}");
    await user.tab();
    expect(router.state.location.pathname).toBe("/");
    expect(box().value).toBe("acme");
  });
});
