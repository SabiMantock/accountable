import { describe, expect, it } from "vitest";
import { describePlace, nextPlace, placeCard, say, type Lanes } from "./keyboard";

const lanes: Lanes = { new: [1, 2], qualified: [], proposal: [3, 4, 5], negotiation: [6], won: [], lost: [7] };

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
});

describe("placeCard and what's said", () => {
  it("takes the card out and puts it in", () => {
    const moved = placeCard(lanes, 4, { stage: "negotiation", index: 0 });
    expect(moved.proposal).toEqual([3, 5]);
    expect(moved.negotiation).toEqual([4, 6]);
    expect(lanes.proposal).toEqual([3, 4, 5]);
  });

  it('says "Picked up Acme renewal. Proposal, position 2 of 5."', () => {
    const five: Lanes = { ...lanes, proposal: [3, 4, 5, 8, 9] };
    expect(say.pickedUp("Acme renewal", describePlace(five, { stage: "proposal", index: 1 }))).toBe(
      "Picked up Acme renewal. Proposal, position 2 of 5.",
    );
  });
});
