import { describe, expect, it } from "vitest";
import { dealEdit, expectedRevenue, isLate, stageAutofill, STAGES } from "./stages";
import { money } from "../../lib/format";

describe("the stages", () => {
  it("match STAGE-1: order and usual probabilities", () => {
    expect(STAGES.map((s) => [s.name, s.probability, s.open])).toEqual([
      ["New", 5, true],
      ["Qualified", 20, true],
      ["Proposal", 40, true],
      ["Negotiation", 70, true],
      ["Won", 100, false],
      ["Lost", 0, false],
    ]);
  });
});

describe("isLate", () => {
  const today = "2026-11-15";
  it("is late when open and the close date is before today", () => {
    expect(isLate({ stage: "proposal", close_date: "2026-11-14" }, today)).toBe(true);
    expect(isLate({ stage: "new", close_date: "2025-01-01" }, today)).toBe(true);
  });
  it("isn't late on the close date itself", () => {
    expect(isLate({ stage: "proposal", close_date: "2026-11-15" }, today)).toBe(false);
  });
  it("is never late at Won or Lost, or without a date", () => {
    expect(isLate({ stage: "won", close_date: "2026-01-01" }, today)).toBe(false);
    expect(isLate({ stage: "lost", close_date: "2026-01-01" }, today)).toBe(false);
    expect(isLate({ stage: "negotiation", close_date: null }, today)).toBe(false);
  });
});

describe("expectedRevenue", () => {
  it("adds up before rounding", () => {
    const deals = [1, 2, 3].map(() => ({ value: 1010, probability: 5 }));
    // 50.50 each: rounding each first would give $153 (or $150); the total is 151.5.
    expect(expectedRevenue(deals)).toBeCloseTo(151.5);
    expect(money(expectedRevenue(deals))).toBe("$152");
    expect(expectedRevenue([])).toBe(0);
  });
});

describe("stageAutofill", () => {
  it("fills each stage's probability", () => {
    expect(STAGES.map((s) => stageAutofill(s.key, "2026-11-15").probability)).toEqual([5, 20, 40, 70, 100, 0]);
  });
  it("fills today as the close date for Won and Lost only", () => {
    expect(stageAutofill("won", "2026-11-15")).toEqual({ probability: 100, close_date: "2026-11-15" });
    expect(stageAutofill("lost", "2026-11-15")).toEqual({ probability: 0, close_date: "2026-11-15" });
    expect(stageAutofill("proposal", "2026-11-15")).toEqual({ probability: 40 });
  });
});

describe("dealEdit", () => {
  const saved = { stage: "negotiation" as const };
  const form = {
    name: "Acme renewal",
    stage: "negotiation" as const,
    value: 1000,
    probability: 55,
    close_date: "2026-11-10",
  };

  it("sends only the changed fields when the stage stays the same", () => {
    expect(dealEdit(form, { name: "Acme renewal" }, saved)).toEqual({ name: "Acme renewal" });
    expect(dealEdit(form, {}, saved)).toEqual({});
  });

  it("after a change of stage, sends the probability and close date the form shows, even when set back to the saved ones", () => {
    // Won filled 100% and today; the user typed 55 and picked 10 Nov again, so neither counts as changed.
    const won = { ...form, stage: "won" as const };
    expect(dealEdit(won, { stage: "won" }, saved)).toEqual({ stage: "won", probability: 55, close_date: "2026-11-10" });
  });

  it("sends a close date cleared after the stage changed", () => {
    const won = { ...form, stage: "won" as const, probability: 100, close_date: null };
    expect(dealEdit(won, { stage: "won", probability: 100 }, { stage: "negotiation" })).toEqual({
      stage: "won",
      probability: 100,
      close_date: null,
    });
  });

  it("with the stage chosen and then put back, sends only what changed", () => {
    // Won filled 100% and today, then Negotiation filled 70% and left today: the form shows both.
    const back = { ...form, probability: 70, close_date: "2026-11-15" };
    expect(dealEdit(back, { probability: 70, close_date: "2026-11-15" }, saved)).toEqual({
      probability: 70,
      close_date: "2026-11-15",
    });
  });

  it("never sends what it wasn't given: name, value and the links go only when changed", () => {
    const won = { ...form, stage: "won" as const, organization_id: 4, contact_id: 9 };
    expect(Object.keys(dealEdit(won, { stage: "won" }, saved)).sort()).toEqual(["close_date", "probability", "stage"]);
  });
});
