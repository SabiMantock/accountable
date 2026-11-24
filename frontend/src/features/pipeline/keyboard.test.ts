// @vitest-environment jsdom
import type { KeyboardCoordinateGetter } from "@dnd-kit/core";
import { describe, expect, it, vi } from "vitest";
import type { StageKey } from "../deals/stages";
import { describePlace, findCard, laneCoordinates, nextPlace, placeCard, samePlace, say, type Lanes } from "./keyboard";

const lanes: Lanes = { new: [1, 2], qualified: [], proposal: [3, 4, 5], negotiation: [6], won: [], lost: [7] };

describe("findCard and samePlace", () => {
  it("find a card's place, or null when it isn't on the board", () => {
    expect(findCard(lanes, 5)).toEqual({ stage: "proposal", index: 2 });
    expect(findCard(lanes, 99)).toBeNull();
  });

  it("compare the lane and the place in it", () => {
    const place = { stage: "proposal", index: 1 } as const;
    expect(samePlace(findCard(lanes, 4), place)).toBe(true);
    expect(samePlace(findCard(lanes, 3), place)).toBe(false);
    expect(samePlace({ stage: "won", index: 1 }, place)).toBe(false);
    expect(samePlace(null, place)).toBe(false);
  });
});

describe("nextPlace", () => {
  it("moves up and down within the lane, and stops at its ends", () => {
    expect(nextPlace(lanes, 4, "ArrowUp")).toEqual({ stage: "proposal", index: 0 });
    expect(nextPlace(lanes, 4, "ArrowDown")).toEqual({ stage: "proposal", index: 2 });
    expect(nextPlace(lanes, 3, "ArrowUp")).toBeNull();
    expect(nextPlace(lanes, 5, "ArrowDown")).toBeNull();
  });

  it("moves left and right to the same place in the next lane, or its end", () => {
    expect(nextPlace(lanes, 5, "ArrowRight")).toEqual({ stage: "negotiation", index: 1 });
    expect(nextPlace(lanes, 4, "ArrowLeft")).toEqual({ stage: "qualified", index: 0 });
    expect(nextPlace(lanes, 1, "ArrowLeft")).toBeNull();
    expect(nextPlace(lanes, 7, "ArrowRight")).toBeNull();
  });

  it("ignores other keys", () => {
    expect(nextPlace(lanes, 4, "KeyA")).toBeNull();
  });

  it("has nowhere to take a card that isn't on the board", () => {
    expect(nextPlace(lanes, 99, "ArrowUp")).toBeNull();
  });
});

describe("placeCard and what's said", () => {
  it("takes the card out and puts it in", () => {
    const moved = placeCard(lanes, 4, { stage: "negotiation", index: 0 });
    expect(moved.proposal).toEqual([3, 5]);
    expect(moved.negotiation).toEqual([4, 6]);
    expect(lanes.proposal).toEqual([3, 4, 5]);
  });

  it("puts a card asked for past either end of the lane at that end", () => {
    expect(placeCard(lanes, 4, { stage: "new", index: 10 }).new).toEqual([1, 2, 4]);
    expect(placeCard(lanes, 4, { stage: "new", index: -1 }).new).toEqual([4, 1, 2]);
  });

  it("counts the card itself in its new lane", () => {
    const place = { stage: "qualified", index: 0 } as const;
    expect(describePlace(placeCard(lanes, 4, place), place)).toBe("Qualified, position 1 of 1");
  });

  it("says each step", () => {
    const where = "Won, position 1 of 3";
    expect(say.moved("Acme renewal", where)).toBe("Acme renewal: Won, position 1 of 3.");
    expect(say.dropped("Acme renewal", where)).toBe("Dropped Acme renewal. Won, position 1 of 3.");
    expect(say.putBack("Acme renewal", where)).toBe("Put Acme renewal back. Won, position 1 of 3.");
    expect(say.movedFromMenu("Acme renewal", "Won")).toBe("Moved Acme renewal to the top of Won.");
  });

  it('says "Picked up Acme renewal. Proposal, position 2 of 5."', () => {
    const five: Lanes = { ...lanes, proposal: [3, 4, 5, 8, 9] };
    expect(say.pickedUp("Acme renewal", describePlace(five, { stage: "proposal", index: 1 }))).toBe(
      "Picked up Acme renewal. Proposal, position 2 of 5.",
    );
  });
});

describe("laneCoordinates: where dnd-kit shows the card after each key", () => {
  const current = { x: 1, y: 2 };

  /** An element that says it's at this place on screen. */
  function at(rect: DOMRect) {
    const node = document.createElement("div");
    node.getBoundingClientRect = () => rect;
    return node;
  }

  function press(code: string, id: number, shown: Lanes | null = lanes) {
    const moveTo = vi.fn();
    const getter = laneCoordinates({
      lanes: () => shown,
      moveTo,
      cardNode: (card) => (card === 6 ? null : at(new DOMRect(card * 10, card * 100, 180, 90))),
      laneNode: (stage: StageKey) => (stage === "qualified" ? at(new DOMRect(212, 100, 200, 600)) : null),
    });
    const event = new KeyboardEvent("keydown", { code, cancelable: true });
    const args = { active: id, currentCoordinates: current } as Parameters<KeyboardCoordinateGetter>[1];
    return { to: getter(event, args), moveTo, handled: event.defaultPrevented };
  }

  it("leaves keys other than the arrows alone", () => {
    const { to, moveTo, handled } = press("KeyA", 4);
    expect([to, handled]).toEqual([undefined, false]);
    expect(moveTo).not.toHaveBeenCalled();
  });

  it("takes the arrows, so the page doesn't scroll", () => {
    expect(press("ArrowDown", 4).handled).toBe(true);
    expect(press("ArrowUp", 3).handled).toBe(true);
  });

  it("within a lane: over the card it moves past", () => {
    const { to, moveTo } = press("ArrowUp", 4);
    expect(moveTo.mock.calls).toEqual([[{ stage: "proposal", index: 0 }]]);
    expect(to).toEqual({ x: 30, y: 300 });
  });

  it("into another lane: over the card that's at that place", () => {
    const { to, moveTo } = press("ArrowLeft", 7, { ...lanes, won: [8] });
    expect(moveTo.mock.calls).toEqual([[{ stage: "won", index: 0 }]]);
    expect(to).toEqual({ x: 80, y: 800 });
  });

  it("into an empty lane: at the end of the lane", () => {
    const { to, moveTo } = press("ArrowRight", 1);
    expect(moveTo.mock.calls).toEqual([[{ stage: "qualified", index: 0 }]]);
    expect(to).toEqual({ x: 212, y: 652 });
  });

  it("stays where it is at the edge of the board, and when the board shows no drag", () => {
    for (const { to, moveTo } of [press("ArrowLeft", 1), press("ArrowLeft", 1, null)]) {
      expect(to).toBe(current);
      expect(moveTo).not.toHaveBeenCalled();
    }
  });

  it("moves the card even when the one it lands on isn't on screen", () => {
    const { to, moveTo } = press("ArrowRight", 3);
    expect(moveTo.mock.calls).toEqual([[{ stage: "negotiation", index: 0 }]]);
    expect(to).toBe(current);
  });
});
