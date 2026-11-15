import { describe, expect, it } from "vitest";
import { changedOnly, check } from "./forms";

describe("the form rules match the backend's messages", () => {
  it("name", () => {
    expect(check.name("  ")).toBe("Enter a name");
    expect(check.name("x".repeat(201))).toBe("Use 200 characters or fewer");
    expect(check.name("Northwind")).toBe(true);
  });
  it("value", () => {
    expect(check.value("")).toBe("Enter a value");
    expect(check.value("-1")).toBe("Enter a value of $0 or more");
    expect(check.value("$-5")).toBe("Enter a value of $0 or more");
    expect(check.value("12.5")).toBe("Enter a whole number of dollars");
    expect(check.value("$48,000")).toBe(true);
  });
  it("probability, email, website and time", () => {
    expect(check.probability("101")).toBe("Enter a whole number from 0 to 100");
    expect(check.probability("40")).toBe(true);
    expect(check.email("ana@")).toBe("Enter an email address like name@example.com");
    expect(check.email("")).toBe(true);
    expect(check.website("northwind.com")).toBe(true);
    expect(check.website("not a site")).toBe("Enter a website like northwind.com");
    expect(check.time("15:30")).toBe(true);
    expect(check.time("3:30 pm")).toBe("Enter a time like 15:30");
  });
});

describe("changedOnly", () => {
  it("keeps only the fields marked as changed", () => {
    expect(changedOnly({ name: "A", stage: "won", probability: 100 }, { stage: true, probability: true })).toEqual({
      stage: "won",
      probability: 100,
    });
  });
});
