import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("takes the first letters of the first and last words", () => {
    expect(initials("Ana Ruiz")).toBe("AR");
    expect(initials("Mary Anne van der Berg")).toBe("MB");
  });

  it("gives one letter for a one-word name", () => {
    expect(initials("Priya")).toBe("P");
  });

  it("ignores extra spaces, and capitalizes", () => {
    expect(initials("  ana   ruiz ")).toBe("AR");
    expect(initials("élise durand")).toBe("ÉD");
  });

  it("gives nothing for no name", () => {
    expect(initials(null)).toBe("");
    expect(initials("   ")).toBe("");
  });
});
