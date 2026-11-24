// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dealRow } from "../../test/data";
import { renderUi } from "../../test/render";
import { CardMenu } from "./CardMenu";

const trigger = () => screen.getByRole("button", { name: "Actions for Kiosks" });

function renderMenu() {
  const onMove = vi.fn();
  const deal = dealRow({ id: 3, name: "Kiosks", stage: "proposal" });
  return { onMove, ...renderUi(<CardMenu deal={deal} onMove={onMove} />, "/pipeline") };
}

describe("a card's menu (PIPE-6)", () => {
  it("offers the other five stages, and the deal", async () => {
    const { user } = renderMenu();
    await user.click(trigger());
    await screen.findByRole("menu", { name: "Actions for Kiosks" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "New",
      "Qualified",
      "Negotiation",
      "Won",
      "Lost",
      "Open deal",
    ]);
  });

  it("moves to the chosen stage, and leaves the focus for the board to place", async () => {
    const { user, onMove } = renderMenu();
    await user.click(trigger());
    await user.click(await screen.findByRole("menuitem", { name: "Won" }));
    expect(onMove.mock.calls).toEqual([["won"]]);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(document.activeElement).not.toBe(trigger());

    // Closed without a move, the focus goes back to the button.
    await user.click(trigger());
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it("works from the keyboard", async () => {
    const { user, onMove } = renderMenu();
    await user.tab();
    expect(document.activeElement).toBe(trigger());
    await user.keyboard("{Enter}");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "New" })));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Qualified" })));
    await user.keyboard("{Enter}");
    expect(onMove.mock.calls).toEqual([["qualified"]]);
  });

  it("opens the deal", async () => {
    const { user, router, onMove } = renderMenu();
    await user.click(trigger());
    await user.click(await screen.findByRole("menuitem", { name: "Open deal" }));
    expect(router.state.location.pathname).toBe("/deals/3");
    expect(onMove).not.toHaveBeenCalled();
  });
});
