import { afterEach, describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatLongDate,
  formatMonth,
  money,
  isoDay,
  moneyShort,
  parseMoney,
  percent,
  plural,
  todayIso,
} from "./format";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("money", () => {
  it("shows whole dollars with the currency", () => {
    expect(money(48000)).toBe("$48,000");
    expect(money(0)).toBe("$0");
    expect(money(1234567)).toBe("$1,234,567");
    expect(money(292570.4)).toBe("$292,570");
    expect(money(150.5)).toBe("$151");
    expect(money(-48000)).toBe("-$48,000");
    expect(money(-0.4)).toBe("$0");
  });

  it("shortens for chart axes", () => {
    expect(moneyShort(48000)).toBe("$48K");
    expect(moneyShort(1_200_000)).toBe("$1.2M");
    expect(moneyShort(1_226_600)).toBe("$1.2M");
    expect(moneyShort(80000)).toBe("$80K");
    expect(moneyShort(1500)).toBe("$1.5K");
    expect(moneyShort(0)).toBe("$0");
    expect(moneyShort(500)).toBe("$500");
  });
});

describe("parseMoney", () => {
  it("takes 48000, 48,000 and $48,000", () => {
    expect(parseMoney("48000")).toBe(48000);
    expect(parseMoney("48,000")).toBe(48000);
    expect(parseMoney("$48,000")).toBe(48000);
    expect(parseMoney("  $48,000 ")).toBe(48000);
    expect(parseMoney("0")).toBe(0);
  });

  it("rejects anything that isn't a whole number of 0 or more", () => {
    for (const text of ["-1", "12.5", "abc", "", "$", "48 000", "$-5"]) {
      expect(parseMoney(text), text).toBeNull();
    }
  });
});

describe("dates", () => {
  it("reads like 14 Nov 2026", () => {
    expect(formatDate("2026-11-14")).toBe("14 Nov 2026");
    expect(formatDate("2026-01-05")).toBe("5 Jan 2026");
  });

  it('writes "Sep", not "Sept"', () => {
    expect(formatDate("2026-09-18")).toBe("18 Sep 2026");
    expect(formatMonth("2026-09")).toBe("Sep");
    expect(formatMonth("2026-10", true)).toBe("October 2026");
  });

  it("shows a time in 24-hour local time", () => {
    process.env.TZ = "Europe/London";
    expect(formatDateTime("2026-11-14T15:30:00Z")).toBe("14 Nov 2026, 15:30");
    process.env.TZ = "America/Los_Angeles";
    expect(formatDateTime("2026-11-14T23:30:00Z")).toBe("14 Nov 2026, 15:30");
  });

  it("doesn't shift plain dates in Los Angeles or Auckland", () => {
    for (const tz of ["America/Los_Angeles", "Pacific/Auckland"]) {
      process.env.TZ = tz;
      expect(formatDate("2026-11-14"), tz).toBe("14 Nov 2026");
      expect(formatDate("2027-01-01"), tz).toBe("1 Jan 2027");
      expect(formatLongDate("2026-11-15"), tz).toBe("Sunday, 15 Nov 2026");
    }
  });
});

describe("dates given as a Date", () => {
  it("reads the same as a date from the backend", () => {
    const evening = new Date(2026, 10, 14, 15, 30);
    expect(formatDate(evening)).toBe("14 Nov 2026");
    expect(formatDateTime(evening)).toBe("14 Nov 2026, 15:30");
    expect(formatLongDate(evening)).toBe("Saturday, 14 Nov 2026");
  });

  it("gives the local day, whatever the time", () => {
    expect(isoDay(new Date(2026, 10, 14, 0, 1))).toBe("2026-11-14");
    expect(isoDay(new Date(2026, 10, 14, 23, 59))).toBe("2026-11-14");
    expect(isoDay(new Date(`${todayIso()}T12:00:00`))).toBe(todayIso());
  });
});

describe("percent", () => {
  it("is a whole number", () => {
    expect(percent(66.67)).toBe("67%");
    expect(percent(0)).toBe("0%");
  });
});

describe("plural", () => {
  it("handles one and many", () => {
    expect(plural(1, "deal", "deals")).toBe("1 deal");
    expect(plural(0, "deal", "deals")).toBe("0 deals");
    expect(plural(1200, "deal", "deals")).toBe("1,200 deals");
  });
});
