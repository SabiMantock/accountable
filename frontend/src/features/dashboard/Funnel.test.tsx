// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dashboard } from "../../test/data";
import { renderUi } from "../../test/render";
import { Funnel } from "./Funnel";

const { funnel } = dashboard();

/** The drawn rows, hidden from screen readers: the stage, the value and what carried on. */
function drawn() {
  return ["New", "Qualified", "Proposal", "Negotiation", "Won"].map((name) => {
    const row = screen.getByText(name, { selector: "div" }).parentElement!;
    return [...row.children].map((child) => child.textContent);
  });
}

const bars = () => [...document.querySelectorAll<HTMLElement>("[style*='background']")].map((bar) => bar.style.width);

describe("the sales funnel", () => {
  it("draws each stage's deals, value and the share that carried on, with none for the first", () => {
    renderUi(<Funnel funnel={funnel} />);
    expect(drawn()).toEqual([
      ["New10 deals", "$200,000", ""],
      ["Qualified8 deals", "$150,000", "75%carried on"],
      ["Proposal5 deals", "$100,000", "67%carried on"],
      ["Negotiation3 deals", "$60,000", "60%carried on"],
      ["Won2 deals", "$40,000", "67%carried on"],
    ]);
    expect(bars()).toEqual(["70%", "52.5%", "35%", "21%", "14%"]);
  });

  it("has the same figures in a table, and sums it up", () => {
    renderUi(<Funnel funnel={funnel} />);
    const figure = screen.getByRole("figure", {
      name: "Sales funnel",
      description: "10 deals worth $200,000 started; 2 deals worth $40,000 reached Won.",
    });
    const rows = within(within(figure).getByRole("table", { name: "Sales funnel" })).getAllByRole("row");
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ["Stage", "Deals", "Value", "Carried on"],
      ["New", "10", "$200,000", ""],
      ["Qualified", "8", "$150,000", "75%"],
      ["Proposal", "5", "$100,000", "67%"],
      ["Negotiation", "3", "$60,000", "60%"],
      ["Won", "2", "$40,000", "67%"],
    ]);
  });

  it("leaves out a share there's nothing to work out from, and shows 0% as 0%", () => {
    const some = funnel.map((row, i) => ({ ...row, carried_on: i === 1 ? 0 : null, count: i ? 0 : 1 }));
    renderUi(<Funnel funnel={some} />);
    expect(drawn().map((row) => row[2])).toEqual(["", "0%carried on", "", "", ""]);
    expect(screen.getByText(/^1 deal worth/).textContent).toContain("0 deals worth $40,000 reached Won.");
  });

  it("draws empty bars when every deal is worth $0", () => {
    renderUi(<Funnel funnel={funnel.map((row) => ({ ...row, value: 0 }))} />);
    expect(bars()).toEqual(["0%", "0%", "0%", "0%", "0%"]);
  });

  it("says when there are no deals", () => {
    renderUi(<Funnel funnel={funnel.map((row) => ({ ...row, count: 0, value: 0, carried_on: null }))} />);
    expect(screen.getByRole("figure", { description: "No deals yet." })).toBeTruthy();
    expect(screen.getByText("No deals yet")).toBeTruthy();
  });
});
