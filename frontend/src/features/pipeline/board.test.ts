import { describe, expect, it } from "vitest";
import cases from "../../../../backend/tests/move_cases.json";
import { recorded } from "../../test/data";
import type { DealRow } from "../deals/api";
import type { StageKey } from "../deals/stages";
import { applyMove, dropIndex, openTotals, toColumns, totals } from "./board";

function deal(id: number, name: string, stage: StageKey, position: number, extra: Partial<DealRow> = {}): DealRow {
  return {
    ...recorded(),
    id,
    name,
    stage,
    position,
    value: 1000,
    probability: 40,
    close_date: "2027-01-01",
    organization_id: null,
    organization_name: null,
    contact_id: null,
    contact_name: null,
    ...extra,
  };
}

function build(columns: Record<string, string[]>): DealRow[] {
  let id = 0;
  return Object.entries(columns).flatMap(([stage, names]) =>
    names.map((name, i) => deal(++id, name, stage as StageKey, i)),
  );
}

function names(deals: DealRow[], stage: StageKey): string[] {
  return toColumns(deals)[stage].map((d) => d.name);
}

describe("applyMove follows the backend's rule, case for case", () => {
  for (const c of cases) {
    it(c.name, () => {
      const deals = build(c.columns);
      const card = deals.find((d) => d.name === c.move.card)!;
      const after = applyMove(deals, card.id, c.move.stage as StageKey, c.move.index, "2026-11-15");
      for (const stage of new Set([...Object.keys(c.columns), ...Object.keys(c.expected)])) {
        const expected = (c.expected as Record<string, string[]>)[stage] ?? [];
        expect(names(after, stage as StageKey), stage).toEqual(expected);
        expect(toColumns(after)[stage as StageKey].map((d) => d.position)).toEqual(expected.map((_, i) => i));
      }
    });
  }
});

describe("applyMove", () => {
  const deals = build({ proposal: ["P1", "P2"], negotiation: ["N1"] });

  it("gives the card its new stage's probability, and today for Won and Lost", () => {
    const toNegotiation = applyMove(deals, 1, "negotiation", 0, "2026-11-15").find((d) => d.id === 1)!;
    expect([toNegotiation.stage, toNegotiation.probability, toNegotiation.close_date]).toEqual([
      "negotiation",
      70,
      "2027-01-01",
    ]);
    const toWon = applyMove(deals, 1, "won", 0, "2026-11-15").find((d) => d.id === 1)!;
    expect([toWon.probability, toWon.close_date]).toEqual([100, "2026-11-15"]);
  });

  it("keeps the probability on a reorder within the column", () => {
    const handSet = deals.map((d) => (d.id === 2 ? { ...d, probability: 35 } : d));
    expect(applyMove(handSet, 2, "proposal", 0).find((d) => d.id === 2)!.probability).toBe(35);
  });

  it("changes nothing for a deal that isn't on the board", () => {
    expect(applyMove(deals, 99, "won", 0)).toBe(deals);
  });

  it("puts a card asked for past either end of the lane at that end", () => {
    expect(names(applyMove(deals, 3, "proposal", 10), "proposal")).toEqual(["P1", "P2", "N1"]);
    expect(names(applyMove(deals, 3, "proposal", -1), "proposal")).toEqual(["N1", "P1", "P2"]);
  });

  it("leaves the old list exactly as it was, so a failed save can put it back", () => {
    const before = structuredClone(deals);
    const after = applyMove(deals, 1, "won", 0);
    expect(deals).toEqual(before);
    expect(after).not.toBe(deals);
  });
});

describe("dropIndex: where a card let go in a lane lands (PIPE-4)", () => {
  // Three cards 100 pixels tall with 8-pixel gaps, in a list whose top is at 200.
  const top = 200;
  const middles = [252, 360, 468];

  it("over a card: above it in its top half, below it in its bottom half", () => {
    expect(dropIndex(middles, 330, top)).toBe(1);
    expect(dropIndex(middles, 390, top)).toBe(2);
  });

  it("in the gap between two cards: between them", () => {
    expect(dropIndex(middles, 306, top)).toBe(1);
    expect(dropIndex(middles, 414, top)).toBe(2);
  });

  it("on the lane's heading: at the top", () => {
    expect(dropIndex(middles, 150, top)).toBe(0);
  });

  it("on the heading of a lane scrolled down: above the first card in view", () => {
    // Scrolled by 120 pixels: the first card is out of view above the list.
    expect(dropIndex([132, 240, 348], 150, top)).toBe(1);
  });

  it("past the last card, and in an empty lane: at the end", () => {
    expect(dropIndex(middles, 560, top)).toBe(3);
    expect(dropIndex([], 300, top)).toBe(0);
  });
});

describe("toColumns", () => {
  it("puts each lane in card order, and cards at the same place in the order they were made", () => {
    const deals = [deal(4, "D", "new", 1), deal(3, "C", "new", 0), deal(2, "B", "new", 1), deal(1, "A", "won", 0)];
    const columns = toColumns(deals);
    expect(columns.new.map((d) => d.name)).toEqual(["C", "B", "D"]);
    expect(columns.won.map((d) => d.name)).toEqual(["A"]);
    expect(columns.lost).toEqual([]);
  });
});

describe("totals", () => {
  const deals = [
    deal(1, "A", "new", 0, { value: 1010, probability: 5 }),
    deal(2, "B", "proposal", 0, { value: 1010, probability: 5 }),
    deal(3, "C", "negotiation", 0, { value: 1010, probability: 5 }),
    deal(4, "W", "won", 0, { value: 50000, probability: 100 }),
    deal(5, "L", "lost", 0, { value: 9000, probability: 0 }),
  ];

  it("counts open deals only on the board", () => {
    expect(openTotals(deals)).toEqual({ count: 3, value: 3030, expected: 151.5 });
  });

  it("adds up each column", () => {
    const columns = toColumns(deals);
    expect(totals(columns.won)).toEqual({ count: 1, value: 50000, expected: 50000 });
    expect(totals(columns.qualified)).toEqual({ count: 0, value: 0, expected: 0 });
  });

  it("moves the figures the moment a card moves (PERF-3)", () => {
    const after = applyMove(deals, 3, "won", 0);
    expect(openTotals(after)).toEqual({ count: 2, value: 2020, expected: 101 });
    expect(totals(toColumns(after).won).count).toBe(2);
  });
});
