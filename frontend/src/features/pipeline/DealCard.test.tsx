// @vitest-environment jsdom
import { DndContext } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dealRow } from "../../test/data";
import { renderUi } from "../../test/render";
import type { DealRow } from "../deals/api";
import { DealCard, DragCard, sameCard } from "./DealCard";

function renderCard(extra: Partial<DealRow> = {}, wasDragged = () => false) {
  const deal = dealRow({ id: 3, name: "Kiosks", ...extra });
  const onMove = vi.fn();
  const app = renderUi(
    <DndContext sensors={[]}>
      <SortableContext items={[deal.id]}>
        <ul>
          <DealCard deal={deal} onMove={onMove} wasDragged={wasDragged} />
        </ul>
      </SortableContext>
    </DndContext>,
    "/pipeline",
  );
  return { ...app, deal, onMove, card: screen.getByRole("listitem") };
}

describe("a card on the board (PIPE-3)", () => {
  it("shows its name, organization, value, probability and close date", () => {
    const { card } = renderCard({ stage: "qualified", value: 32000, probability: 20, close_date: "2099-01-15" });
    expect(within(card).getByRole("link", { name: "Kiosks" }).getAttribute("href")).toBe("/deals/3");
    within(card).getByText("Northwind Traders");
    within(card).getByText("$32,000");
    within(card).getByText("20%");
    within(card).getByText("15 Jan 2099");
    expect(within(card).queryByText("Late")).toBeNull();
    expect(card.getAttribute("aria-label")).toBe("Kiosks, Northwind Traders, $32,000, 20%");
  });

  it("says when there's no organization and no close date", () => {
    const { card } = renderCard({ organization_id: null, organization_name: null, close_date: null });
    within(card).getByText("No organization");
    within(card).getByText("No close date");
    expect(card.getAttribute("aria-label")).toBe("Kiosks, No organization, $32,000, 20%");
  });

  it("marks an open deal past its close date as late, and never a closed one", () => {
    const { card, unmount } = renderCard({ stage: "proposal", close_date: "2020-01-15" });
    within(card).getByText("Late");
    expect(card.getAttribute("aria-label")).toBe("Kiosks, Northwind Traders, $32,000, 20%, late");
    unmount();

    const won = renderCard({ stage: "won", close_date: "2020-01-15" });
    expect(within(won.card).queryByText("Late")).toBeNull();
  });

  it("can be focused, and tells a screen reader it's a card that moves", () => {
    const { card } = renderCard();
    expect(card.tabIndex).toBe(0);
    expect(card.getAttribute("aria-roledescription")).toBe("card");
    expect(card.hasAttribute("aria-describedby")).toBe(true);
    // aria-pressed isn't allowed on a list item.
    expect(card.hasAttribute("aria-pressed")).toBe(false);
  });

  it("opens its deal from its name, except at the end of a drag", () => {
    const wasDragged = vi.fn(() => true);
    const { router } = renderCard({}, wasDragged);
    fireEvent.click(screen.getByRole("link", { name: "Kiosks" }));
    expect(router.state.location.pathname).toBe("/pipeline");
    wasDragged.mockReturnValue(false);
    fireEvent.click(screen.getByRole("link", { name: "Kiosks" }));
    expect(router.state.location.pathname).toBe("/deals/3");
  });

  it("moves from its menu", async () => {
    const { user, deal, onMove } = renderCard({ stage: "new" });
    await user.click(screen.getByRole("button", { name: "Actions for Kiosks" }));
    await user.click(await screen.findByRole("menuitem", { name: "Lost" }));
    expect(onMove.mock.calls).toEqual([[deal, "lost"]]);
  });
});

it("a card is drawn again when anything it shows changes, but not for a new position alone (PERF-3)", () => {
  const props = { deal: dealRow({ position: 0 }), onMove: vi.fn(), wasDragged: () => false };
  expect(sameCard(props, { ...props, deal: { ...props.deal, position: 4 } })).toBe(true);
  expect(sameCard(props, { ...props, deal: { ...props.deal, value: 1 } })).toBe(false);
  expect(sameCard(props, { ...props, deal: { ...props.deal, stage: "won" } })).toBe(false);
  expect(sameCard(props, { ...props, onMove: vi.fn() })).toBe(false);
});

it("the lifted card shows the same facts, and is hidden from screen readers, which hear the board instead", () => {
  const { container } = renderUi(<DragCard deal={dealRow({ name: "Kiosks", close_date: "2020-01-15" })} />);
  for (const text of ["Kiosks", "Northwind Traders", "$32,000", "20%", "15 Jan 2020", "Late"]) screen.getByText(text);
  expect(within(container).queryByRole("link")).toBeNull();
});
