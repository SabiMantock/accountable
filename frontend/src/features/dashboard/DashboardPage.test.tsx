// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatLongDate } from "../../lib/format";
import { dashboard } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status } from "../../test/server";

/** Each headline figure's value and the line under it. */
function figure(label: string) {
  const figures = within(screen.getByRole("region", { name: "Headline figures" }));
  const item = figures.getByText(label, { selector: "dt" }).parentElement!;
  return [...item.querySelectorAll("dd")].map((dd) => dd.textContent);
}

describe("the dashboard", () => {
  it("shows the greeting, the four figures and every panel", async () => {
    serve({ "GET /dashboard": dashboard() });
    renderApp("/");
    const greeting = await screen.findByRole("heading", { level: 1 });
    expect(greeting.textContent).toMatch(/^Good (morning|afternoon|evening)$/);
    expect(screen.getByText(formatLongDate(new Date()))).toBeTruthy();
    expect(document.title).toBe("Dashboard · Accountable");

    expect(figure("Open pipeline")).toEqual(["$500,000", "20 open deals, 4 late"]);
    expect(figure("Expected revenue")).toEqual(["$180,001", "Value times probability of close"]);
    expect(figure("Won this month")).toEqual(["$90,000", "2 deals, against $40,000 in October"]);
    expect(figure("Follow-ups")).toEqual(["1overdue", "1 due today, 2 upcoming"]);

    for (const name of ["Revenue won by month", "Sales funnel", "Deals won and lost"]) {
      expect(screen.getByRole("figure", { name })).toBeTruthy();
    }
    expect(screen.getByRole("region", { name: "Follow-ups" }).textContent).toContain("Call Tom about the quote");
    expect(screen.getByRole("region", { name: "Recent activity" }).textContent).toContain("Budget confirmed");
  });

  it("says there's nothing yet in each panel, with no data", async () => {
    const none = { count: 0, value: 0 };
    serve({
      "GET /dashboard": dashboard({
        open: { ...none, expected: 0, late: 0 },
        won_this_month: { month: "2026-01", ...none },
        won_last_month: { month: "2025-12", ...none },
        follow_up_counts: { overdue: 0, today: 0, next_7_days: 0, later: 0, upcoming: 0, open: 0 },
        months: dashboard().months.map((m) => ({ month: m.month, won_value: 0, won_count: 0, lost_count: 0 })),
        funnel: dashboard().funnel.map((f) => ({ stage: f.stage, ...none, carried_on: null })),
        follow_ups: [],
        recent: [],
      }),
    });
    renderApp("/");
    await screen.findByText("No deals won yet");
    for (const text of ["No deals won or lost yet", "No deals yet", "No follow-ups yet", "Nothing has happened yet"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(figure("Open pipeline")).toEqual(["$0", "0 open deals, 0 late"]);
    expect(figure("Won this month")).toEqual(["$0", "0 deals, against $0 in December"]);
    expect(figure("Follow-ups")).toEqual(["0overdue", "0 due today, 0 upcoming"]);
  });

  it("is fetched again each time it's opened (DASH-8)", async () => {
    const server = serve({ "GET /dashboard": dashboard(), "GET /organizations": [] });
    const { user } = renderApp("/");
    await screen.findByText("$500,000");
    await user.click(screen.getByRole("link", { name: "Organizations" }));
    await screen.findByText("No organizations yet.");
    server.use({ "GET /dashboard": dashboard({ open: { count: 21, value: 512000, expected: 1, late: 0 } }) });
    await user.click(screen.getByRole("link", { name: "Dashboard" }));
    expect(await screen.findByText("$512,000")).toBeTruthy();
  });

  it("says when the server isn't responding, and tries again", async () => {
    const server = serve({ "GET /dashboard": status(503) });
    const { user } = renderApp("/");
    const retry = await screen.findByRole("button", { name: "Try again" });
    server.use({ "GET /dashboard": dashboard() });
    await user.click(retry);
    expect(await screen.findByText("$500,000")).toBeTruthy();
  });
});
