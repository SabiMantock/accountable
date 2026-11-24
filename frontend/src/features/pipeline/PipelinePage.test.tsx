// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../lib/queryClient";
import { deal, dealRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status } from "../../test/server";
import type { DealRow } from "../deals/api";
import { applyMove } from "./board";

const DEALS: DealRow[] = [
  dealRow({ id: 1, name: "Scanners", stage: "new", value: 1000, probability: 5, position: 0 }),
  dealRow({ id: 2, name: "Cameras", stage: "new", value: 2000, probability: 5, position: 1 }),
  dealRow({ id: 3, name: "Kiosks", stage: "proposal", value: 4000, probability: 40, position: 0 }),
  dealRow({ id: 4, name: "Sensors", stage: "proposal", value: 6000, probability: 40, position: 1 }),
  dealRow({ id: 5, name: "Licences", stage: "won", value: 50000, probability: 100, position: 0 }),
];

/** A backend that saves each move, unless the test answers the move itself. */
function serveBoard(deals: DealRow[] = DEALS, moveAnswer?: unknown) {
  let saved = deals;
  const save = ({ path, body }: { path: string; body: unknown }) => {
    const { stage, index } = body as { stage: DealRow["stage"]; index: number };
    saved = applyMove(saved, Number(path.split("/")[2]), stage, index);
    return deal();
  };
  const moves = deals.map((d) => [`POST /deals/${d.id}/move`, moveAnswer ?? save]);
  return serve({ "GET /deals": () => saved, ...Object.fromEntries(moves) });
}

async function openBoard() {
  const app = renderApp("/pipeline");
  await screen.findByTestId("board");
  return app;
}

/** An answer held back until the test lets it go. */
function held() {
  let release!: (answer: unknown) => void;
  const answer = new Promise((resolve) => (release = resolve));
  return { answer, release };
}

const lane = (stage: string) => screen.getByRole("list", { name: `${stage} deals` });
const region = (stage: string) => screen.getByRole("region", { name: stage });
const card = (name: string) => screen.getByRole("link", { name }).closest("li")!;
const menuButton = (name: string) => screen.getByRole("button", { name: `Actions for ${name}` });
const said = () => screen.getByTestId("board-announcer").textContent;
const header = () => screen.getByRole("heading", { name: "Pipeline" }).closest("header")!.textContent;

function names(stage: string) {
  return within(lane(stage))
    .queryAllByRole("link")
    .map((link) => link.textContent);
}

describe("the board", () => {
  it("shows the six lanes with their cards and totals, and the open figures above (PIPE-1, PIPE-2)", async () => {
    serveBoard();
    await openBoard();
    const headings = within(screen.getByTestId("board")).getAllByRole("heading");
    expect(headings.map((h) => h.textContent)).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(names("Qualified")).toEqual([]);
    expect(names("Proposal")).toEqual(["Kiosks", "Sensors"]);
    expect(names("Won")).toEqual(["Licences"]);
    within(region("Proposal")).getByLabelText("2 deals");
    within(region("Proposal")).getByText("$10,000");
    within(region("Proposal")).getByText("$4,000 expected");
    within(region("Lost")).getByLabelText("0 deals");
    expect(header()).toBe("Pipeline4 open deals$13,000 total value$4,150 expected revenue");
    screen.getByRole("img", {
      name: "Open value by stage: New $3,000, Qualified $0, Proposal $10,000, Negotiation $0",
    });
  });

  it("with no deals, shows six empty lanes and zeros", async () => {
    serveBoard([]);
    await openBoard();
    expect(screen.getAllByLabelText("0 deals").length).toBe(6);
    expect(header()).toBe("Pipeline0 open deals$0 total value$0 expected revenue");
  });

  it("says when the deals can't be loaded, and tries again", async () => {
    const server = serve({ "GET /deals": status(502) });
    const { user } = renderApp("/pipeline");
    await screen.findByText("Accountable's server isn't responding.");
    server.use({ "GET /deals": DEALS });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByTestId("board");
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
  });

  it('"Add deal" in a lane opens the new-deal form at that stage', async () => {
    const server = serveBoard();
    server.use({ "GET /organizations": [], "GET /contacts": [] });
    const { user } = await openBoard();
    await user.click(screen.getByRole("button", { name: "Add deal to Proposal" }));
    const dialog = await screen.findByRole("dialog", { name: "New deal" });
    expect(within(dialog).getByLabelText(/^Stage/)).toHaveProperty("value", "proposal");
    expect(within(dialog).getByLabelText(/^Probability/)).toHaveProperty("value", "40");
  });
});

describe("moving from a card's menu (PIPE-6)", () => {
  async function moveTo(user: Awaited<ReturnType<typeof openBoard>>["user"], name: string, stage: string) {
    await user.click(menuButton(name));
    await user.click(await screen.findByRole("menuitem", { name: stage }));
  }

  it("shows the card at the top of its new lane before the server replies (PIPE-5, PERF-3)", async () => {
    const reply = held();
    const server = serveBoard(DEALS, () => reply.answer);
    const { user } = await openBoard();
    await moveTo(user, "Scanners", "Won");

    await waitFor(() => expect(names("Won")).toEqual(["Scanners", "Licences"]));
    expect(names("New")).toEqual(["Cameras"]);
    expect(header()).toContain("3 open deals$12,000 total value");
    within(region("Won")).getByLabelText("2 deals");
    within(card("Scanners")).getByText("100%");
    expect(said()).toBe("Moved Scanners to the top of Won.");
    expect(document.activeElement).toBe(menuButton("Scanners"));
    expect(server.writes()).toEqual([{ method: "POST", path: "/deals/1/move", body: { stage: "won", index: 0 } }]);

    server.use({ "GET /deals": applyMove(DEALS, 1, "won", 0) });
    reply.release(deal());
    await waitFor(() => expect(server.calls.filter((c) => c.path === "/deals").length).toBe(2));
    expect(names("Won")).toEqual(["Scanners", "Licences"]);
  });

  it("puts the card back and says why when the save fails", async () => {
    const server = serveBoard(DEALS, status(500));
    const { user } = await openBoard();
    await moveTo(user, "Cameras", "Negotiation");
    await screen.findAllByText("Cameras wasn't moved. Something went wrong on the server (500). Try again.");
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(names("Negotiation")).toEqual([]);
    expect(header()).toContain("4 open deals");
    expect(server.writes().length).toBe(1);
  });

  it("isn't undone by a refetch that was already on its way", async () => {
    const reply = held();
    const server = serveBoard();
    const { user } = await openBoard();
    server.use({ "GET /deals": () => reply.answer });
    act(() => void queryClient.invalidateQueries({ queryKey: ["deals"] }));
    server.use({ "POST /deals/1/move": () => held().answer });
    await moveTo(user, "Scanners", "Lost");
    await waitFor(() => expect(names("Lost")).toEqual(["Scanners"]));
    await act(async () => reply.release(DEALS));
    expect(names("Lost")).toEqual(["Scanners"]);
    expect(names("New")).toEqual(["Cameras"]);
  });
});

describe("moving with the keyboard (A11Y-7)", () => {
  // dnd-kit listens for the next keys a moment after the pick-up.
  const listening = () => act(() => new Promise((resolve) => setTimeout(resolve)));

  async function pickUp(user: Awaited<ReturnType<typeof openBoard>>["user"], name: string) {
    act(() => card(name).focus());
    await user.keyboard(" ");
    await listening();
  }

  it("picks up with Space, moves with the arrows and drops with Space, saying each step", async () => {
    const server = serveBoard();
    const { user } = await openBoard();
    await pickUp(user, "Kiosks");
    expect(said()).toBe("Picked up Kiosks. Proposal, position 1 of 2.");

    await user.keyboard("{ArrowDown}");
    expect(said()).toBe("Kiosks: Proposal, position 2 of 2.");
    expect(names("Proposal")[0]).toBe("Sensors");
    await user.keyboard("{ArrowRight}");
    expect(said()).toBe("Kiosks: Negotiation, position 1 of 1.");
    await user.keyboard("{ArrowRight}");
    expect(said()).toBe("Kiosks: Won, position 1 of 2.");
    await user.keyboard("{ArrowDown}");
    expect(said()).toBe("Kiosks: Won, position 2 of 2.");
    expect(server.writes()).toEqual([]);

    await user.keyboard(" ");
    await waitFor(() => expect(said()).toBe("Dropped Kiosks. Won, position 2 of 2."));
    expect(names("Won")).toEqual(["Licences", "Kiosks"]);
    expect(server.writes()).toEqual([{ method: "POST", path: "/deals/3/move", body: { stage: "won", index: 1 } }]);
    await waitFor(() => expect(document.activeElement).toBe(card("Kiosks")));
    expect(card("Kiosks").getAttribute("aria-pressed")).toBeNull();
  });

  it("Escape puts the card back, and nothing is saved", async () => {
    const server = serveBoard();
    const { user } = await openBoard();
    await pickUp(user, "Cameras");
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(said()).toBe("Cameras: Proposal, position 1 of 3.");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(said()).toBe("Put Cameras back. New, position 2 of 2."));
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(names("Proposal")).toEqual(["Kiosks", "Sensors"]);
    expect(document.activeElement).toBe(card("Cameras"));
    expect(server.writes()).toEqual([]);
  });

  it("stays put at the edge of the board, and a drop in its own place saves nothing", async () => {
    const server = serveBoard();
    const { user } = await openBoard();
    await pickUp(user, "Scanners");
    await user.keyboard("{ArrowLeft}{ArrowUp}");
    expect(said()).toBe("Picked up Scanners. New, position 1 of 2.");
    await user.keyboard(" ");
    await waitFor(() => expect(said()).toBe("Dropped Scanners. New, position 1 of 2."));
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(server.writes()).toEqual([]);
  });

  it("puts the card back and says so when the save fails", async () => {
    const reply = held();
    serveBoard(DEALS, () => reply.answer);
    const { user } = await openBoard();
    await pickUp(user, "Cameras");
    await user.keyboard("{ArrowRight}");
    await user.keyboard(" ");
    await waitFor(() => expect(names("Qualified")).toEqual(["Cameras"]));
    await act(async () => reply.release(status(500)));
    await screen.findAllByText(/^Cameras wasn't moved\./);
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(names("Qualified")).toEqual([]);
  });
});

describe("dragging with the mouse (PIPE-4)", () => {
  // jsdom lays nothing out, so the board is given a layout: lanes 200 pixels wide with a
  // gap of 12, each with a 100-pixel heading, then cards 100 pixels tall with 8-pixel gaps.
  const LANES = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
  const left = (stage: string) => LANES.indexOf(stage) * 212;
  const middle = (stage: string) => left(stage) + 100;

  function layout(this: Element): DOMRect {
    const section = this.closest("section[aria-labelledby^='lane-']");
    if (section) {
      const x = [...section.parentElement!.children].indexOf(section) * 212;
      if (this === section) return new DOMRect(x, 100, 200, 600);
      if (this.tagName === "UL") return new DOMRect(x, 200, 200, 500);
      const li = this.closest("li[data-card-id]");
      if (li) return new DOMRect(x, 200 + [...li.parentElement!.children].indexOf(li) * 108, 200, 100);
    }
    if (this.matches("[data-testid=board]")) return new DOMRect(0, 100, 1272, 600);
    return new DOMRect(0, 0, 0, 0);
  }

  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(layout);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // One step of the pointer, and the moment dnd-kit takes to act on it.
  const step = (send: () => void) =>
    act(async () => {
      send();
      await new Promise((resolve) => setTimeout(resolve));
    });
  const pointer = { isPrimary: true, button: 0 };
  // As a mouse does, the pointer arrives in more than one event: dnd-kit reports what it's
  // over on the move after the one that reached it.
  async function moveTo(clientX: number, clientY: number) {
    await step(() => fireEvent.pointerMove(document, { ...pointer, clientX, clientY: clientY - 1 }));
    await step(() => fireEvent.pointerMove(document, { ...pointer, clientX, clientY }));
  }
  const letGo = () => step(() => fireEvent.pointerUp(document, pointer));

  async function lift(name: string) {
    const { left, top } = card(name).getBoundingClientRect();
    await step(() => fireEvent.pointerDown(card(name), { ...pointer, clientX: left + 100, clientY: top + 20 }));
    await moveTo(left + 100, top + 30);
  }

  /** The heading of the lane tinted as the one the card is over. */
  const tinted = () =>
    [...document.querySelectorAll("section[class*=highlighted] h2")].map((heading) => heading.textContent);
  const moved = (id: number, stage: string, index: number) => [
    { method: "POST", path: `/deals/${id}/move`, body: { stage, index } },
  ];

  it("drops a card between two others in another lane", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Proposal"), 304);
    expect(names("Proposal")).toEqual(["Kiosks", "Cameras", "Sensors"]);
    expect(names("New")).toEqual(["Scanners"]);
    expect(tinted()).toEqual(["Proposal"]);
    expect(server.writes()).toEqual([]);

    await letGo();
    expect(server.writes()).toEqual(moved(2, "proposal", 1));
    await waitFor(() => expect(tinted()).toEqual([]));
    expect(names("Proposal")).toEqual(["Kiosks", "Cameras", "Sensors"]);
    expect(names("New")).toEqual(["Scanners"]);
  });

  it("drops a card below another in its own lane", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Scanners");
    await moveTo(middle("New"), 375);
    expect(names("New")).toEqual(["Cameras", "Scanners"]);
    await letGo();
    expect(server.writes()).toEqual(moved(1, "new", 1));
  });

  it("drops a card on a lane's heading, at the top of the lane", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Won"), 150);
    expect(names("Won")).toEqual(["Cameras", "Licences"]);
    await letGo();
    expect(server.writes()).toEqual(moved(2, "won", 0));
  });

  it("in the gap between lanes, keeps the card where it was last shown", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Qualified"), 400);
    expect(names("Qualified")).toEqual(["Cameras"]);
    await moveTo(left("Proposal") - 6, 400);
    expect(names("Qualified")).toEqual(["Cameras"]);
    await letGo();
    expect(server.writes()).toEqual(moved(2, "qualified", 0));
  });

  it("off the board, shows the card back in its place, and letting go there saves nothing", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Won"), 400);
    expect(names("Won")).toEqual(["Licences", "Cameras"]);
    await moveTo(middle("Won"), 20);
    expect(names("Won")).toEqual(["Licences"]);
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(tinted()).toEqual([]);
    await letGo();
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(server.writes()).toEqual([]);
  });

  it("saves nothing after Escape, or when let go on itself", async () => {
    const server = serveBoard();
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Won"), 400);
    await step(() => fireEvent.keyDown(document, { code: "Escape" }));
    expect(names("Won")).toEqual(["Licences"]);
    expect(names("New")).toEqual(["Scanners", "Cameras"]);

    await lift("Cameras");
    await letGo();
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(server.writes()).toEqual([]);
  });

  it("puts the card back and says so when the save fails (PIPE-5)", async () => {
    const reply = held();
    serveBoard(DEALS, () => reply.answer);
    await openBoard();
    await lift("Cameras");
    await moveTo(middle("Won"), 400);
    await letGo();
    expect(names("Won")).toEqual(["Licences", "Cameras"]);
    await act(async () => reply.release(status(500)));
    await screen.findAllByText(/^Cameras wasn't moved\./);
    expect(names("New")).toEqual(["Scanners", "Cameras"]);
    expect(names("Won")).toEqual(["Licences"]);
  });

  it("doesn't follow the card's link at the end of a drag, and does a moment later", async () => {
    const server = serveBoard();
    server.use({ "GET /deals/2": deal({ id: 2, name: "Cameras" }), "GET /deals/2/timeline": [] });
    const { router } = await openBoard();
    const dropped = Date.now();
    const now = vi.spyOn(Date, "now").mockReturnValue(dropped);
    await lift("Cameras");
    await moveTo(middle("Won"), 400);
    await letGo();
    // dnd-kit blocks clicks itself for the first 50 milliseconds.
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
    fireEvent.click(screen.getByRole("link", { name: "Cameras" }));
    expect(router.state.location.pathname).toBe("/pipeline");

    now.mockReturnValue(dropped + 1000);
    fireEvent.click(screen.getByRole("link", { name: "Cameras" }));
    await screen.findByRole("heading", { level: 1, name: "Cameras" });
    expect(router.state.location.pathname).toBe("/deals/2");
  });
});
