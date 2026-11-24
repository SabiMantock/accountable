import { describe, expect, it } from "vitest";
import { monthPoints, showsYear } from "./months";

const month = (key: string) => ({ month: key, won_value: 0, won_count: 0, lost_count: 0 });
const points = monthPoints(["2025-11", "2025-12", "2026-01", "2026-02"].map(month));

describe("monthPoints", () => {
  it("names each month and keeps its figures", () => {
    const [point] = monthPoints([{ month: "2026-09", won_value: 500, won_count: 2, lost_count: 1 }]);
    expect(point).toEqual({
      month: "2026-09",
      won_value: 500,
      won_count: 2,
      lost_count: 1,
      short: "Sep",
      full: "September 2026",
      year: "2026",
    });
  });
});

describe("showsYear", () => {
  it("is under January and the first month shown", () => {
    expect(points.map((_, i) => showsYear(points, i))).toEqual([true, false, true, false]);
  });

  it("follows the first labelled month in a narrow chart", () => {
    expect(points.map((_, i) => showsYear(points, i, 1))).toEqual([false, true, true, false]);
  });
});
