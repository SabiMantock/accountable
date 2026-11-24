// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dashboard } from "../../test/data";
import { renderUi } from "../../test/render";
import { Headline } from "./Headline";

afterEach(() => {
  vi.useRealTimers();
});

describe("the greeting", () => {
  it.each([
    [0, 0, "Good morning"],
    [11, 59, "Good morning"],
    [12, 0, "Good afternoon"],
    [17, 59, "Good afternoon"],
    [18, 0, "Good evening"],
    [23, 59, "Good evening"],
  ])("at %i:%i", (hour, minute, greeting) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 10, 15, hour, minute) });
    renderUi(<Headline data={dashboard()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(greeting);
    expect(screen.getByText("Sunday, 15 Nov 2026")).toBeTruthy();
  });
});

describe("the figures", () => {
  it("are in the alert color only when something is late or overdue", () => {
    const alerted = (text: string) => /alert/i.test(screen.getByText(text).className);
    renderUi(<Headline data={dashboard()} />);
    expect([alerted("4 late"), alerted("overdue")]).toEqual([true, true]);
    cleanup();

    const { open, follow_up_counts: counts } = dashboard();
    renderUi(
      <Headline data={dashboard({ open: { ...open, late: 0 }, follow_up_counts: { ...counts, overdue: 0 } })} />,
    );
    expect([alerted("0 late"), alerted("overdue")]).toEqual([false, false]);
  });

  it("say one deal as one deal", () => {
    const { open } = dashboard();
    renderUi(
      <Headline
        data={dashboard({
          open: { ...open, count: 1 },
          won_this_month: { month: "2026-01", count: 1, value: 1200 },
          won_last_month: { month: "2025-12", count: 0, value: 0 },
        })}
      />,
    );
    expect(screen.getByText(/open deal/).textContent).toBe("1 open deal, 4 late");
    expect(screen.getByText("1 deal, against $0 in December")).toBeTruthy();
  });
});
