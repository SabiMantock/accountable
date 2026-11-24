// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dashboard } from "../../test/data";
import { renderUi } from "../../test/render";
import { RecentActivity } from "./RecentActivity";

const at = new Date(2026, 10, 23, 15, 30).toISOString();
const [note, move] = dashboard().recent;

describe("recent activity", () => {
  it("lists activities and stage changes in the order given, each with its record", () => {
    renderUi(
      <RecentActivity
        items={[
          { ...note, at },
          { ...move, at },
        ]}
      />,
    );
    const [first, second] = screen.getAllByRole("listitem");
    expect(first.textContent).toBe("23 Nov 2026, 15:30Budget confirmedAna Ruiz");
    expect(within(first).getByRole("link", { name: "Ana Ruiz" }).getAttribute("href")).toBe("/contacts/1");
    expect(second.textContent).toBe("23 Nov 2026, 15:30Moved from New to QualifiedWarehouse scanners");
    expect(within(second).getByRole("link", { name: "Warehouse scanners" }).getAttribute("href")).toBe("/deals/1");
  });

  it("has no link where there's no record", () => {
    renderUi(
      <RecentActivity
        items={[
          {
            key: "activity-3",
            kind: "activity",
            id: 3,
            at,
            type: "email",
            description: "Sent it",
            contact: null,
            deal: null,
          },
        ]}
      />,
    );
    expect(screen.getByText("Sent it")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says when nothing has happened", () => {
    renderUi(<RecentActivity items={[]} />);
    expect(screen.getByRole("region", { name: "Recent activity" }).textContent).toContain("Nothing has happened yet");
  });
});
