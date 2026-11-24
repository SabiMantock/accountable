// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { Panel } from "./Panel";
import { PanelHeading } from "./PanelHeading";
import { NotSet, RecordHeader } from "./RecordHeader";
import { RecordLink, WebsiteLink } from "./RecordLink";

describe("RecordHeader", () => {
  it("has the name, badges, facts as label and value pairs, and actions", () => {
    renderUi(
      <RecordHeader
        name="Northwind Traders"
        badges={<span>Customer</span>}
        facts={[
          { label: "Industry", value: "Retail" },
          { label: "Website", value: <NotSet /> },
          { label: "Organization", value: <NotSet>No organization</NotSet> },
        ]}
        actions={<button type="button">Edit Northwind Traders</button>}
      >
        <p>Buys through a central team.</p>
      </RecordHeader>,
    );
    const header = within(screen.getByRole("region", { name: "Northwind Traders" }));
    expect(header.getByRole("heading", { level: 1, name: "Northwind Traders" })).toBeTruthy();
    expect(header.getByText("Customer")).toBeTruthy();
    expect(header.getByRole("button", { name: "Edit Northwind Traders" })).toBeTruthy();
    expect(header.getByText("Buys through a central team.")).toBeTruthy();
    expect(header.getAllByRole("term").map((t) => t.textContent)).toEqual(["Industry", "Website", "Organization"]);
    expect(header.getAllByRole("definition").map((d) => d.textContent)).toEqual([
      "Retail",
      "Not given",
      "No organization",
    ]);
  });
});

describe("RecordHeader without badges", () => {
  it("has the name and its actions", () => {
    renderUi(<RecordHeader name="Ana Ruiz" facts={[]} actions={<button type="button">Edit Ana Ruiz</button>} />);
    const header = within(screen.getByRole("region", { name: "Ana Ruiz" }));
    expect(header.getByRole("heading").parentElement?.textContent).toBe("Ana Ruiz");
    expect(header.getByRole("button", { name: "Edit Ana Ruiz" })).toBeTruthy();
  });
});

describe("RecordLink", () => {
  it("links to the record", async () => {
    const { user, router } = renderUi(<RecordLink to="/contacts/7" name="Ana Ruiz" missing="No contact" />);
    await user.click(screen.getByRole("link", { name: "Ana Ruiz" }));
    expect(router.state.location.pathname).toBe("/contacts/7");
  });

  it.each([
    [null, null],
    [null, "Ana Ruiz"],
    ["/contacts/7", null],
  ])("says there is none for %s and %s", (to, name) => {
    renderUi(<RecordLink to={to} name={name} missing="No contact" />);
    expect(screen.getByText("No contact")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("WebsiteLink", () => {
  it.each([
    ["https://northwind.example/", "northwind.example"],
    ["HTTP://northwind.example/shop", "northwind.example/shop"],
  ])("shows %s as %s, and says it opens in a new tab", (url, text) => {
    renderUi(<WebsiteLink url={url} />);
    const link = screen.getByRole("link");
    expect(link.textContent).toBe(`${text} (opens in a new tab)`);
    expect(link.getAttribute("href")).toBe(url);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
  });
});

describe("headings and empty states", () => {
  it("name their page or panel, and hold its actions", () => {
    renderUi(
      <>
        <PageHeader title="Deals" actions={<button type="button">New deal</button>} />
        <Panel aria-labelledby="funnel" className="wide">
          <PanelHeading
            id="funnel"
            title="Funnel"
            sub="Last 12 months"
            actions={<button type="button">Table</button>}
          />
        </Panel>
      </>,
    );
    expect(within(screen.getByRole("banner")).getByRole("button", { name: "New deal" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Deals" })).toBeTruthy();
    const panel = within(screen.getByRole("region", { name: "Funnel" }));
    expect(panel.getByRole("heading", { level: 2, name: "Funnel" })).toBeTruthy();
    expect(panel.getByText("Last 12 months")).toBeTruthy();
    expect(panel.getByRole("button", { name: "Table" })).toBeTruthy();
  });

  it("do without the parts they aren't given", () => {
    renderUi(
      <>
        <PageHeader title="Pipeline" />
        <Panel>
          <PanelHeading title="Recent activity" />
          <EmptyState message="Nothing yet." />
        </Panel>
      </>,
    );
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Pipeline", "Recent activity"]);
    expect(screen.getByText("Nothing yet.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
