import { describe, expect, it } from "vitest";
import { daysOverdue, followUpBucket, overdueLabel } from "./followUps";

const today = "2026-11-15";

describe("followUpBucket", () => {
  it("groups by date", () => {
    expect(followUpBucket("2026-11-14", today)).toBe("overdue");
    expect(followUpBucket("2026-11-15", today)).toBe("today");
    expect(followUpBucket("2026-11-16", today)).toBe("next_7_days");
    expect(followUpBucket("2026-11-22", today)).toBe("next_7_days");
    expect(followUpBucket("2026-11-23", today)).toBe("later");
  });

  it("works across the end of the year", () => {
    expect(followUpBucket("2027-01-07", "2026-12-31")).toBe("next_7_days");
    expect(followUpBucket("2027-01-08", "2026-12-31")).toBe("later");
  });
});

describe("daysOverdue", () => {
  it('reads "1 day overdue" and "3 days overdue"', () => {
    expect(overdueLabel(daysOverdue("2026-11-14", today))).toBe("1 day overdue");
    expect(overdueLabel(daysOverdue("2026-11-12", today))).toBe("3 days overdue");
    expect(daysOverdue("2026-11-20", today)).toBe(0);
  });
});
