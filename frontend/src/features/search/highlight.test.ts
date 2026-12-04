import { describe, expect, it } from "vitest";
import { highlight } from "./highlight";

describe("highlight", () => {
  it("finds the match in any case, keeping the name's own letters", () => {
    expect(highlight("Northwind Traders", "north")).toEqual({ before: "", match: "North", after: "wind Traders" });
    expect(highlight("Old North Bank", "NORTH")).toEqual({ before: "Old ", match: "North", after: " Bank" });
  });

  it("matches accented capitals", () => {
    expect(highlight("Chez Élise", "élise")).toEqual({ before: "Chez ", match: "Élise", after: "" });
    expect(highlight("Zoë Ölander", "ÖLANDER")).toEqual({ before: "Zoë ", match: "Ölander", after: "" });
  });

  it("ignores spaces at either end of the query, as the search does", () => {
    expect(highlight("Acme Corp", "  corp ")).toEqual({ before: "Acme ", match: "Corp", after: "" });
  });

  it("bolds the right letters after a capital that grows when lowercased", () => {
    // "İ" lowercases to two characters, so finding the place in the lowercased name would be one off.
    expect(highlight("İstanbul Acme", "acme")).toEqual({ before: "İstanbul ", match: "Acme", after: "" });
  });

  it("finds nothing rather than the wrong part", () => {
    // The server matches "strasse" in "Straße", but no run of the name's letters is "strasse".
    expect(highlight("Straße 5", "strasse")).toBeNull();
    expect(highlight("Acme Corp", "zeta")).toBeNull();
    expect(highlight("Acme Corp", "   ")).toBeNull();
  });
});
