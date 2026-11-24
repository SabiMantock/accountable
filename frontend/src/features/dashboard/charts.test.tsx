// @vitest-environment jsdom
import { act, fireEvent, screen, within } from "@testing-library/react";
import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dashboard } from "../../test/data";
import { renderUi } from "../../test/render";
import { ChartDataTable } from "./ChartDataTable";
import { RevenueChart } from "./RevenueChart";
import { useWidth } from "./useWidth";
import { ValueTick } from "./ValueTick";
import { WonLostChart } from "./WonLostChart";

// jsdom has no layout, so the tests say how big everything is.
let observers: SizedResizeObserver[] = [];
let width = 0;
class SizedResizeObserver {
  constructor(private callback: ResizeObserverCallback) {
    observers.push(this);
  }
  observe() {
    this.resize(width);
  }
  resize(to: number) {
    const entry = { contentRect: { width: to, height: 300 } } as ResizeObserverEntry;
    this.callback([entry], this);
  }
  unobserve() {}
  disconnect() {
    observers = observers.filter((o) => o !== this);
  }
}

beforeEach(() => {
  observers = [];
  width = 0;
  vi.stubGlobal("ResizeObserver", SizedResizeObserver);
});

/** The window changes size. */
const resize = (to: number) => act(() => [...observers].forEach((o) => o.resize(to)));

const { months } = dashboard();
const quiet = months.map((m) => ({ ...m, won_value: 0, won_count: 0, lost_count: 0 }));
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const cells = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .map((row) => [...row.children].map((cell) => cell.textContent));
const labels = () => [...document.querySelectorAll("svg text")].map((text) => text.textContent);

describe("ChartDataTable", () => {
  it("has a caption, column headers and a row header on each row", () => {
    renderUi(<ChartDataTable caption="Deals" headers={["Month", "Won"]} rows={[["May 2026", 3]]} />);
    const table = screen.getByRole("table", { name: "Deals" });
    expect(within(table).getAllByRole("columnheader").length).toBe(2);
    expect(within(table).getByRole("rowheader").textContent).toBe("May 2026");
    expect(within(table).getByRole("cell").textContent).toBe("3");
  });
});

describe("revenue won by month", () => {
  it("has every month in a table, and sums them up", () => {
    renderUi(<RevenueChart months={months} />);
    const figure = screen.getByRole("figure", {
      name: "Revenue won by month",
      description: "$660,000 won over the last 12 months. The best month was December 2026, with $110,000.",
    });
    expect(figure.textContent).toContain("$660,000won in 12 months");
    const rows = cells(screen.getByRole("table", { name: "Revenue won by month" }));
    expect(rows).toHaveLength(13);
    expect(rows[0]).toEqual(["Month", "Revenue won", "Deals won"]);
    expect(rows[1]).toEqual(["January 2026", "$0", "0"]);
    expect(rows[12]).toEqual(["December 2026", "$110,000", "11"]);
  });

  it("labels its axes, with the year under January, and the highest and latest months", () => {
    width = 800;
    renderUi(<RevenueChart months={months.map((m, i) => (i === 4 ? { ...m, won_value: 150000 } : m))} />);
    const shown = labels();
    expect(shown).toEqual(expect.arrayContaining([...SHORT, "2026", "$0", "$150,000", "$110,000"]));
    expect(shown.filter((text) => text === "2026")).toHaveLength(1);
    expect(shown).toContain("$40K");
    expect(shown).not.toContain("$100,000");
  });

  it("puts the year under the first month and under January", () => {
    width = 800;
    const keys = ["2025-11", "2025-12", "2026-01", "2026-02"];
    renderUi(<RevenueChart months={keys.map((month, i) => ({ ...months[i], month, won_value: 5 }))} />);
    const shown = labels().filter((text) => /^(20|[A-Z])/.test(text!));
    expect(shown).toEqual(["Nov", "2025", "Dec", "Jan", "2026", "Feb"]);
  });

  it("says a month's figures under the pointer", async () => {
    width = 800;
    const { container } = renderUi(<RevenueChart months={months} />);
    const chart = container.querySelector(".recharts-wrapper")!;
    fireEvent.mouseMove(chart, { clientX: 765, clientY: 100 });
    expect(await screen.findByText("December 2026: $110,000 from 11 deals won")).toBeTruthy();
    fireEvent.mouseLeave(chart);
    expect(screen.queryByText(/December 2026: /)).toBeNull();
  });

  it("says when nothing was won", () => {
    renderUi(<RevenueChart months={quiet} />);
    expect(screen.getByRole("figure", { description: "No deals won in the last 12 months." })).toBeTruthy();
    expect(screen.getByText("No deals won yet")).toBeTruthy();
    expect(cells(screen.getByRole("table"))).toHaveLength(13);
  });
});

describe("deals won and lost", () => {
  it("has every month in a table, and sums them up", () => {
    renderUi(<WonLostChart months={months} />);
    const description = "66 deals won and 12 lost over the last 12 months.";
    expect(screen.getByRole("figure", { name: "Deals won and lost", description })).toBeTruthy();
    const rows = cells(screen.getByRole("table", { name: "Deals won and lost by month" }));
    expect(rows).toHaveLength(13);
    expect(rows[0]).toEqual(["Month", "Won", "Lost"]);
    expect(rows[3]).toEqual(["March 2026", "2", "1"]);
  });

  it("labels every month, or every other one back from the latest in a narrow chart", () => {
    width = 800;
    renderUi(<WonLostChart months={months} />);
    const shown = () => labels().filter((text) => SHORT.includes(text!));
    expect(shown()).toEqual(SHORT);
    expect(labels().filter((text) => text === "2026")).toHaveLength(1);
    resize(400);
    expect(shown()).toEqual(["Feb", "Apr", "Jun", "Aug", "Oct", "Dec"]);
    // The first month labelled still has its year.
    expect(labels().filter((text) => text === "2026")).toHaveLength(1);
    resize(800);
    expect(shown()).toEqual(SHORT);
  });

  it("says a month's figures under the pointer", async () => {
    width = 800;
    const { container } = renderUi(<WonLostChart months={months} />);
    fireEvent.mouseMove(container.querySelector(".recharts-wrapper")!, { clientX: 115, clientY: 100 });
    expect(await screen.findByText("February 2026: 1 deal won, 1 lost")).toBeTruthy();
  });

  it("draws the chart when deals were only lost", () => {
    renderUi(<WonLostChart months={quiet.map((m, i) => (i === 3 ? { ...m, lost_count: 2 } : m))} />);
    expect(screen.getByRole("figure", { description: "0 deals won and 2 lost over the last 12 months." })).toBeTruthy();
    expect(screen.queryByText("No deals won or lost yet")).toBeNull();
  });

  it("says when nothing was won or lost", () => {
    renderUi(<WonLostChart months={quiet} />);
    expect(screen.getByRole("figure", { description: "No deals won or lost in the last 12 months." })).toBeTruthy();
    expect(screen.getByText("No deals won or lost yet")).toBeTruthy();
  });
});

describe("ValueTick", () => {
  it("writes the value, formatted if asked, 4 pixels below its line", () => {
    renderUi(
      <svg>
        <ValueTick x={10} y={20} payload={{ value: 1500 }} />
        <ValueTick payload={{ value: 1500 }} format={(v) => `$${v}`} />
        <ValueTick />
      </svg>,
    );
    expect(labels()).toEqual(["1500", "$1500"]);
    expect(screen.getByText("1500").getAttribute("y")).toBe("24");
    expect(screen.getByText("1500").getAttribute("x")).toBe("10");
    expect(screen.getByText("$1500").getAttribute("y")).toBe("4");
  });
});

describe("useWidth", () => {
  function Box({ empty = false }: { empty?: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    const measured = useWidth(ref);
    return <div ref={empty ? undefined : ref}>{measured} wide</div>;
  }

  it("follows the element's width until it's gone", () => {
    width = 320;
    const { unmount } = renderUi(<Box />);
    expect(screen.getByText("320 wide")).toBeTruthy();
    resize(512);
    expect(screen.getByText("512 wide")).toBeTruthy();
    unmount();
    expect(observers).toEqual([]);
  });

  it("is 0 with no element", () => {
    width = 320;
    renderUi(<Box empty />);
    expect(screen.getByText("0 wide")).toBeTruthy();
    expect(observers).toEqual([]);
  });
});
