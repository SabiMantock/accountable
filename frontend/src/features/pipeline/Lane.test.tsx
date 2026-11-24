// @vitest-environment jsdom
import { DndContext } from "@dnd-kit/core";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../test/render";
import { stage, type StageKey } from "../deals/stages";
import { Lane } from "./Lane";

function renderLane(key: StageKey, highlighted = false) {
  const onAdd = vi.fn();
  const laneRef = vi.fn();
  const app = renderUi(
    <DndContext>
      <Lane
        stage={stage(key)}
        ids={[1, 2]}
        totals={{ count: 2, value: 48000, expected: 19200.5 }}
        highlighted={highlighted}
        onAdd={onAdd}
        laneRef={laneRef}
      >
        <li>Kiosks</li>
        <li>Sensors</li>
      </Lane>
    </DndContext>,
  );
  return { ...app, onAdd, laneRef, region: screen.getByRole("region", { name: stage(key).name }) };
}

describe("a lane (PIPE-1, PIPE-2)", () => {
  it("shows its stage, its count, its totals and its cards", () => {
    const { region } = renderLane("proposal");
    within(region).getByRole("heading", { level: 2, name: "Proposal" });
    expect(within(region).getByLabelText("2 deals").textContent).toBe("2");
    within(region).getByText("$48,000");
    within(region).getByText("$19,201 expected");
    const cards = within(region).getByRole("list", { name: "Proposal deals" });
    expect([...cards.children].map((li) => li.textContent)).toEqual(["Kiosks", "Sensors"]);
  });

  it("adds a deal from its heading", async () => {
    const { user, onAdd } = renderLane("lost");
    await user.click(screen.getByRole("button", { name: "Add deal to Lost" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("is tinted with its stage's color only while a card is over it", () => {
    const { region, unmount } = renderLane("won");
    expect(region.className).not.toContain("highlighted");
    unmount();
    const over = renderLane("won", true).region;
    expect(over.className).toContain("highlighted");
    expect(over.style.getPropertyValue("--tint")).toBe("var(--sea-green-tint)");
  });

  it("gives the board its element, and takes it back when it goes", () => {
    const { region, laneRef, unmount } = renderLane("new");
    expect(laneRef).toHaveBeenLastCalledWith(region);
    unmount();
    expect(laneRef).toHaveBeenLastCalledWith(null);
  });
});
