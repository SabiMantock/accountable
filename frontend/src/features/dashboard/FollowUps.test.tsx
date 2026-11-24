// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { activity, dashboard } from "../../test/data";
import { renderApp, renderUi } from "../../test/render";
import { serve, status } from "../../test/server";
import type { Dashboard } from "./api";
import { FollowUps } from "./FollowUps";

type FollowUp = Dashboard["follow_ups"][number];

const [overdue, today] = dashboard().follow_ups;
const soon: FollowUp = { ...today, id: 3, description: "Send the contract", follow_up_date: "2026-11-27" };
const items: FollowUp[] = [
  { ...today, id: 5, description: "Renewal", follow_up_date: "2027-02-03", group: "later", contact: null },
  { ...overdue, id: 4, description: "Chase the invoice", follow_up_date: "2026-11-23", days_overdue: 1 },
  overdue,
  today,
  { ...soon, group: "next_7_days" },
];

const item = (description: string) => screen.getByText(description).closest("li")!;

describe("the follow-ups", () => {
  it("are grouped, the overdue ones first", () => {
    renderUi(<FollowUps items={items} />);
    expect(screen.getByText("5 open")).toBeTruthy();
    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(["Overdue", "Today", "Next 7 days", "Later"]);
    const lists = headings.map((h) => within(h.parentElement!).getAllByRole("listitem").length);
    expect(lists).toEqual([2, 1, 1, 1]);
  });

  it("leave out a group with none", () => {
    renderUi(<FollowUps items={[today]} />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Today"]);
  });

  it("each say the date, how many days overdue, and link to the deal or the contact", () => {
    renderUi(<FollowUps items={items} />);
    expect(item("Call Tom about the quote").textContent).toContain("20Nov");
    expect(item("Call Tom about the quote").textContent).toContain("4 days overdue");
    expect(item("Chase the invoice").textContent).toContain("1 day overdue");
    expect(item("Send case studies").textContent).not.toContain("overdue");
    expect(item("Renewal").textContent).toContain("3Feb");

    const link = (description: string) => within(item(description)).queryByRole("link");
    expect(link("Call Tom about the quote")!.getAttribute("href")).toBe("/deals/1");
    expect(link("Call Tom about the quote")!.textContent).toBe("Depot cameras");
    expect(link("Send case studies")!.getAttribute("href")).toBe("/contacts/1");
    expect(link("Send case studies")!.textContent).toBe("Ana Ruiz");
    expect(link("Renewal")).toBeNull();
  });
});

describe("Mark done", () => {
  it("sends the change, and the follow-up goes", async () => {
    let follow_ups = [overdue, today];
    const server = serve({
      "GET /dashboard": () => dashboard({ follow_ups }),
      "PATCH /activities/1": () => {
        follow_ups = [today];
        return activity({ done: true });
      },
    });
    const { user } = renderApp("/");
    await user.click(await screen.findByRole("checkbox", { name: "Mark done: Call Tom about the quote" }));
    await waitFor(() => expect(screen.queryByText("Call Tom about the quote")).toBeNull());
    expect(screen.getByText("Send case studies")).toBeTruthy();
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/activities/1", body: { done: true } }]);
  });

  it("can't be pressed twice while it's saving, and leaves the others alone", async () => {
    let finish: (value: unknown) => void = () => {};
    serve({ "PATCH /activities/1": () => new Promise((resolve) => (finish = resolve)) });
    const { user } = renderUi(<FollowUps items={[overdue, today]} />);
    const box = (name: string) => screen.getByRole<HTMLButtonElement>("checkbox", { name: `Mark done: ${name}` });
    await user.click(box("Call Tom about the quote"));
    await waitFor(() => expect(box("Call Tom about the quote").disabled).toBe(true));
    expect(box("Send case studies").disabled).toBe(false);
    finish(activity({ done: true }));
    await waitFor(() => expect(box("Call Tom about the quote").disabled).toBe(false));
  });

  it("says so in a toast when it can't be saved", async () => {
    serve({ "PATCH /activities/1": status(500) });
    const { user } = renderUi(<FollowUps items={[overdue]} />);
    await user.click(screen.getByRole("checkbox", { name: "Mark done: Call Tom about the quote" }));
    expect(await screen.findByText("Something went wrong on the server (500). Try again.")).toBeTruthy();
  });
});
