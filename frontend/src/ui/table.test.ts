import { describe, expect, it } from "vitest";
import { matchesSearch, pageCount, pageLabel, sortRows } from "./table";

type Row = { name: string; industry: string | null; value: number | null };
const rows: Row[] = [
  { name: "beta", industry: "Retail", value: 300 },
  { name: "Alpha", industry: null, value: 20 },
  { name: "gamma", industry: "", value: null },
  { name: "Delta", industry: "education", value: 1000 },
];

describe("sorting", () => {
  it("puts empty values last going up and going down", () => {
    const up = sortRows(rows, (r) => r.industry, false).map((r) => r.name);
    const down = sortRows(rows, (r) => r.industry, true).map((r) => r.name);
    expect(up.slice(0, 2)).toEqual(["Delta", "beta"]);
    expect(down.slice(0, 2)).toEqual(["beta", "Delta"]);
    expect(up.slice(2).sort()).toEqual(["Alpha", "gamma"]);
    expect(down.slice(2).sort()).toEqual(["Alpha", "gamma"]);
  });

  it("sorts A to Z ignoring case", () => {
    expect(sortRows(rows, (r) => r.name, false).map((r) => r.name)).toEqual(["Alpha", "beta", "Delta", "gamma"]);
    expect(sortRows(rows, (r) => r.name, true).map((r) => r.name)).toEqual(["gamma", "Delta", "beta", "Alpha"]);
  });

  it("sorts numbers by size, with empties last", () => {
    expect(sortRows(rows, (r) => r.value, false).map((r) => r.value)).toEqual([20, 300, 1000, null]);
    expect(sortRows(rows, (r) => r.value, true).map((r) => r.value)).toEqual([1000, 300, 20, null]);
  });

  it("sorts plain dates in date order", () => {
    const dates = [{ d: "2027-01-15" }, { d: null }, { d: "2026-12-01" }];
    expect(sortRows(dates, (r) => r.d, false).map((r) => r.d)).toEqual(["2026-12-01", "2027-01-15", null]);
  });
});

describe("search", () => {
  const contact = { name: "Ana Ruiz", email: "ana@northwind.example", organization: "Northwind Traders" };
  const fields = [contact.name, contact.email, contact.organization];

  it("ignores case and matches part of a word", () => {
    expect(matchesSearch(fields, "ANA")).toBe(true);
    expect(matchesSearch(fields, "ruiz")).toBe(true);
    expect(matchesSearch(fields, "wind")).toBe(true);
  });

  it("looks in the chosen columns, such as the organization's name", () => {
    expect(matchesSearch(fields, "traders")).toBe(true);
    expect(matchesSearch([contact.name], "traders")).toBe(false);
    expect(matchesSearch([null, undefined, ""], "a")).toBe(false);
  });

  it("matches everything when the search is empty", () => {
    expect(matchesSearch(fields, "  ")).toBe(true);
  });
});

describe("paging line", () => {
  it('reads like "26–50 of 132"', () => {
    expect(pageLabel(0, 132)).toBe("1–25 of 132");
    expect(pageLabel(1, 132)).toBe("26–50 of 132");
    expect(pageLabel(5, 132)).toBe("126–132 of 132");
    expect(pageLabel(0, 7)).toBe("1–7 of 7");
    expect(pageLabel(0, 0)).toBe("0 of 0");
    expect(pageLabel(40, 1200)).toBe("1,001–1,025 of 1,200");
  });

  it("counts pages", () => {
    expect(pageCount(132)).toBe(6);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(0)).toBe(1);
  });
});
