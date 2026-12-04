// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { activity, activityEntry, contact } from "../../test/data";
import { renderApp, renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import type { Activity, TimelineEntry } from "./api";
import { Timeline } from "./Timeline";

/** A moment in the computer's own time zone, as the backend sends it. */
const at = (day: number, hour: number, minute: number) => new Date(2026, 10, day, hour, minute).toISOString();

function show(entries: TimelineEntry[], routes: Routes = {}) {
  const server = serve(routes);
  return { server, ...renderUi(<Timeline entries={entries} emptyMessage="Nothing logged yet." />) };
}

const call: Activity = activity({ id: 5, description: "Intro call with Ana", occurred_at: at(2, 14, 5) });

describe("what a timeline shows", () => {
  it("names who logged an activity on its first line, after when, in muted ink (USER-4)", () => {
    show([activityEntry({ ...call, created_by: { id: 7, name: "Jordan Ellis" } })]);
    const line = screen.getByText("Call · 2 Nov 2026, 14:05 · Jordan Ellis");
    // The date's own line, which the stylesheet sets in --ink-muted.
    expect(line.className).toMatch(/when/);
    expect(screen.getByText("Intro call with Ana").previousElementSibling).toBe(line);
  });

  it("shows an activity, a stage change and becoming a customer, in the order given", () => {
    const won = { id: 4, name: "Warehouse scanners" };
    show([
      { key: "customer-1", kind: "became_customer", at: at(6, 9, 30), id: 1, deal_id: 4, deal_name: won.name },
      {
        key: "stage-8",
        kind: "stage_change",
        at: at(6, 9, 30),
        id: 8,
        from_stage: "negotiation",
        to_stage: "won",
        deal: won,
      },
      { ...activityEntry(call), deal: won } as TimelineEntry,
      activityEntry({ id: 6, type: "email", description: "Sent the brochure", occurred_at: at(1, 8, 0) }),
    ]);
    const [customer, move, onDeal, onContact] = screen.getAllByRole("listitem");

    expect(customer.textContent).toContain("6 Nov 2026, 09:30");
    expect(customer.textContent).toContain("Became a customer");
    expect(customer.textContent).toContain("Won Warehouse scanners");
    expect(within(customer).getByRole("link", { name: won.name }).getAttribute("href")).toBe("/deals/4");

    expect(move.textContent).toContain("6 Nov 2026, 09:30");
    expect(move.textContent).toContain("Moved from Negotiation to Won");
    expect(move.textContent).toContain("Deal: Warehouse scanners");
    expect(within(move).getByRole("link", { name: won.name }).getAttribute("href")).toBe("/deals/4");

    expect(onDeal.textContent).toContain("Call · 2 Nov 2026, 14:05");
    expect(onDeal.textContent).toContain("Intro call with Ana");
    expect(onDeal.textContent).toContain("Deal: Warehouse scanners");
    expect(within(onDeal).getByRole("link", { name: won.name }).getAttribute("href")).toBe("/deals/4");

    expect(onContact.textContent).toContain("Email · 1 Nov 2026, 08:00");
    expect(onContact.textContent).not.toContain("Deal:");
    expect(within(onContact).queryByRole("checkbox")).toBeNull();
  });

  it("names the deal that made them a customer, without a link once it's deleted", () => {
    show([
      { key: "customer-1", kind: "became_customer", at: at(6, 9, 30), id: 1, deal_id: null, deal_name: "Old deal" },
      {
        key: "stage-8",
        kind: "stage_change",
        at: at(5, 9, 30),
        id: 8,
        from_stage: "new",
        to_stage: "lost",
        deal: null,
      },
    ]);
    expect(screen.getByText("Old deal")).toBeTruthy();
    expect(screen.getByText("Moved from New to Lost")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says when there's nothing", () => {
    show([]);
    expect(screen.getByText("Nothing logged yet.")).toBeTruthy();
    expect(screen.queryByRole("listitem")).toBeNull();
  });
});

describe("a follow-up", () => {
  it("is in the alert style only when it's open and before today", () => {
    show([
      activityEntry({ id: 1, description: "Overdue", follow_up_date: "2020-01-02" }),
      activityEntry({ id: 2, description: "Done late", follow_up_date: "2020-01-03", done: true }),
      activityEntry({ id: 3, description: "Ahead", follow_up_date: "2099-01-04" }),
    ]);
    const [overdue, done, ahead] = screen.getAllByRole("listitem");
    expect(within(overdue).getByText("Follow up 2 Jan 2020").textContent).toBe("Follow up 2 Jan 2020, overdue");
    expect(within(done).getByText("Follow up 3 Jan 2020").textContent).not.toContain("overdue");
    expect(within(ahead).getByText("Follow up 4 Jan 2099").textContent).not.toContain("overdue");
    const chip = (entry: HTMLElement) => within(entry).getByText(/^Follow up/).parentElement!.className;
    expect([overdue, done, ahead].map((e) => /overdue/.test(chip(e)))).toEqual([true, false, false]);

    const box = (name: string) => screen.getByRole("checkbox", { name }).getAttribute("aria-checked");
    expect(box("Done: Overdue")).toBe("false");
    expect(box("Done: Done late")).toBe("true");
  });

  it("is marked done by its checkbox, or by the word beside it", async () => {
    const { server, user } = show([activityEntry({ id: 5, description: "Call Tom", follow_up_date: "2099-01-04" })], {
      "PATCH /activities/5": activity({ id: 5, done: true }),
    });
    await user.click(screen.getByRole("checkbox", { name: "Done: Call Tom" }));
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>("checkbox", { name: "Done: Call Tom" }).disabled).toBe(false),
    );
    await user.click(screen.getByText("Done"));
    await waitFor(() => expect(server.writes()).toHaveLength(2));
    for (const write of server.writes()) {
      expect(write).toEqual({ method: "PATCH", path: "/activities/5", body: { done: true } });
    }
  });

  it("is opened again by unticking, and the page shows it", async () => {
    let entry = activityEntry({ id: 5, description: "Call Tom", follow_up_date: "2099-01-04", done: true });
    const server = serve({
      "GET /contacts/1": contact(),
      "GET /contacts/1/timeline": () => [entry],
      "PATCH /activities/5": () => {
        entry = { ...entry, done: false } as TimelineEntry;
        return entry;
      },
    });
    const { user } = renderApp("/contacts/1");
    await user.click(await screen.findByRole("checkbox", { name: "Done: Call Tom" }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: "Done: Call Tom" }).getAttribute("aria-checked")).toBe("false"),
    );
    expect(server.writes()[0].body).toEqual({ done: false });
  });

  it("says so in a toast when it can't be saved", async () => {
    const { user } = show([activityEntry({ id: 5, description: "Call Tom", follow_up_date: "2099-01-04" })], {
      "PATCH /activities/5": status(500),
    });
    await user.click(screen.getByRole("checkbox", { name: "Done: Call Tom" }));
    await screen.findByText("Something went wrong on the server (500). Try again.");
    expect(screen.getByRole("checkbox", { name: "Done: Call Tom" }).getAttribute("aria-checked")).toBe("false");
  });
});

describe("changing an activity", () => {
  it("is edited in place, and closes once saved", async () => {
    const { server, user } = show([activityEntry(call)], { "PATCH /activities/5": call });
    await user.click(screen.getByRole("button", { name: "Edit call from 2 Nov 2026" }));
    const form = within(screen.getByRole("form", { name: "Edit activity" }));
    const description = form.getByRole("textbox", { name: /^Description/ });
    await user.clear(description);
    await user.type(description, "Better words");
    await user.click(form.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Edit call from 2 Nov 2026" });
    expect(screen.queryByRole("form")).toBeNull();
    expect(server.writes()).toEqual([
      { method: "PATCH", path: "/activities/5", body: { description: "Better words" } },
    ]);
  });

  it("is left as it was on Cancel", async () => {
    const { server, user } = show([activityEntry(call)]);
    await user.click(screen.getByRole("button", { name: "Edit call from 2 Nov 2026" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Intro call with Ana")).toBeTruthy();
    expect(server.writes()).toEqual([]);
  });

  it("is deleted only after confirming", async () => {
    const { server, user } = show([activityEntry(call)], { "DELETE /activities/5": undefined });
    const ask = async () => {
      await user.click(screen.getByRole("button", { name: "Delete call from 2 Nov 2026" }));
      return within(await screen.findByRole("alertdialog", { name: "Delete this call from 2 Nov 2026?" }));
    };
    let dialog = await ask();
    expect(dialog.getByText("Nothing else is linked to it.")).toBeTruthy();
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(server.writes()).toEqual([]);

    dialog = await ask();
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    await screen.findByText("Activity deleted");
    expect(server.writes()).toEqual([{ method: "DELETE", path: "/activities/5", body: undefined }]);
  });
});
