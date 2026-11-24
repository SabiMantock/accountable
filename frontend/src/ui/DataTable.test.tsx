// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { DataTable, Missing, type Column } from "./DataTable";

type Row = { id: number; name: string; industry: string | null; value: number | null };

const columns: Column<Row>[] = [
  { id: "name", header: "Name", value: (r) => r.name },
  {
    id: "industry",
    header: "Industry",
    value: (r) => r.industry,
    cell: (r) => r.industry ?? <Missing>No industry</Missing>,
  },
  { id: "value", header: "Value", value: (r) => r.value, numeric: true },
];
const searchFields = (r: Row) => [r.name, r.industry];

const four: Row[] = [
  { id: 1, name: "beta", industry: "Retail", value: 300 },
  { id: 2, name: "Alpha", industry: null, value: 20 },
  { id: 3, name: "gamma", industry: "education", value: null },
  { id: 4, name: "Delta", industry: "", value: 1000 },
];

/** Names sort in the order of their number: Org 001, Org 002 and so on. */
function many(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Org ${String(i + 1).padStart(3, "0")}`,
    industry: i % 2 ? "Retail" : "Energy",
    value: i,
  }));
}

type Options = { defaultSort?: string; filteredEmpty?: string };

/** The table as its pages use it: they hold the query, filter the rows, and drop a deleted row. */
function Page({ start, onEdit, ...options }: Options & { start: Row[]; onEdit: (row: Row) => void }) {
  const [all, setAll] = useState(start);
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("");
  return (
    <DataTable
      {...options}
      noun={{ one: "organization", many: "organizations" }}
      rows={industry ? all.filter((r) => r.industry === industry) : all}
      total={all.length}
      columns={columns}
      searchFields={searchFields}
      query={query}
      onQueryChange={setQuery}
      rowName={(r) => r.name}
      onEdit={onEdit}
      onDelete={(row) => setAll((rows) => rows.filter((r) => r.id !== row.id))}
      newButton={<button type="button">New organization</button>}
      toolbar={
        <>
          {["Retail", "Mining"].map((name) => (
            <button key={name} type="button" onClick={() => setIndustry(name)}>
              {name} only
            </button>
          ))}
          <button type="button" onClick={() => setIndustry("")}>
            All
          </button>
        </>
      }
    />
  );
}

function show(rows: Row[], options: Options = {}) {
  const onEdit = vi.fn<(row: Row) => void>();
  return { ...renderUi(<Page start={rows} onEdit={onEdit} {...options} />), onEdit };
}

/** The first cell of each row shown. */
const names = () =>
  [...screen.getByRole<HTMLTableElement>("table").tBodies[0].rows].map((row) => row.cells[0].textContent);
const heading = (name: string) => screen.getByRole("columnheader", { name });
const sortBy = (name: string) => within(heading(name)).getByRole("button");
const search = () => screen.getByRole("searchbox", { name: "Search organizations" });
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("sorting", () => {
  it("starts on the first column, A to Z ignoring case", () => {
    show(four);
    expect(names()).toEqual(["Alpha", "beta", "Delta", "gamma"]);
    expect(heading("Name").getAttribute("aria-sort")).toBe("ascending");
    expect(heading("Value").getAttribute("aria-sort")).toBeNull();
  });

  it("sorts up, then down, then up again, and says so with aria-sort", async () => {
    const { user } = show(four);
    await user.click(sortBy("Value"));
    expect(names()).toEqual(["Alpha", "beta", "Delta", "gamma"]);
    expect(heading("Value").getAttribute("aria-sort")).toBe("ascending");
    expect(heading("Name").getAttribute("aria-sort")).toBeNull();

    await user.click(sortBy("Value"));
    expect(names()).toEqual(["Delta", "beta", "Alpha", "gamma"]);
    expect(heading("Value").getAttribute("aria-sort")).toBe("descending");

    await user.click(sortBy("Value"));
    expect(heading("Value").getAttribute("aria-sort")).toBe("ascending");
  });

  it("puts empty values last both ways", async () => {
    const { user } = show(four, { defaultSort: "industry" });
    expect(heading("Industry").getAttribute("aria-sort")).toBe("ascending");
    expect(names().slice(0, 2)).toEqual(["gamma", "beta"]);
    expect(names().slice(2).sort()).toEqual(["Alpha", "Delta"]);
    await user.click(sortBy("Industry"));
    expect(names().slice(0, 2)).toEqual(["beta", "gamma"]);
    expect(names().slice(2).sort()).toEqual(["Alpha", "Delta"]);
  });

  it("goes back to the first page", async () => {
    const { user } = show(many(30));
    await user.click(button("Next"));
    await user.click(sortBy("Name"));
    expect(screen.getByText("1–25 of 30")).toBeTruthy();
    expect(names()[0]).toBe("Org 030");
  });
});

describe("what a row shows", () => {
  it("shows the column's own cell, its value, or nothing", () => {
    show(four);
    const cells = (name: RegExp) =>
      within(screen.getByRole("row", { name }))
        .getAllByRole("cell")
        .slice(0, 3)
        .map((c) => c.textContent);
    expect(cells(/^Alpha/)).toEqual(["Alpha", "No industry", "20"]);
    expect(cells(/^gamma/)).toEqual(["gamma", "education", ""]);
  });

  it("edits and deletes the row that was clicked", async () => {
    const { user, onEdit } = show(four);
    await user.click(button("Edit Delta"));
    expect(onEdit).toHaveBeenCalledWith(four[3]);
    await user.click(button("Delete beta"));
    expect(names()).toEqual(["Alpha", "Delta", "gamma"]);
    expect(screen.getByText("1–3 of 3")).toBeTruthy();
  });
});

describe("search", () => {
  it("looks in the chosen fields and goes back to the first page", async () => {
    const { user } = show(many(60));
    await user.click(button("Next"));
    expect(screen.getByText("26–50 of 60")).toBeTruthy();
    await user.type(search(), "ENERGY");
    expect(screen.getByText("1–25 of 30")).toBeTruthy();
    expect(names()[0]).toBe("Org 001");
    await user.type(search(), "x");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says when nothing matches, and Clear search brings the rows back", async () => {
    const { user } = show(four);
    await user.type(search(), "zzz ");
    expect(screen.getByText('No organizations match "zzz"')).toBeTruthy();
    await user.click(button("Clear search"));
    expect(search()).toHaveProperty("value", "");
    expect(names()).toHaveLength(4);
  });
});

describe("paging", () => {
  it("shows 25 a page, with Previous and Next where they lead somewhere", async () => {
    const { user } = show(many(60));
    expect(names()).toHaveLength(25);
    expect(screen.getByText("1–25 of 60")).toBeTruthy();
    expect([button("Previous").disabled, button("Next").disabled]).toEqual([true, false]);

    await user.click(button("Next"));
    expect(screen.getByText("26–50 of 60")).toBeTruthy();
    expect(names()[0]).toBe("Org 026");
    expect([button("Previous").disabled, button("Next").disabled]).toEqual([false, false]);

    await user.click(button("Next"));
    expect(screen.getByText("51–60 of 60")).toBeTruthy();
    expect(names()).toHaveLength(10);
    expect([button("Previous").disabled, button("Next").disabled]).toEqual([false, true]);

    await user.click(button("Previous"));
    expect(screen.getByText("26–50 of 60")).toBeTruthy();
  });

  it("shows the page before when the last row on a page is deleted", async () => {
    const { user } = show(many(51));
    await user.click(button("Next"));
    await user.click(button("Next"));
    expect(names()).toEqual(["Org 051"]);
    await user.click(button("Delete Org 051"));
    expect(screen.getByText("26–50 of 50")).toBeTruthy();
    expect(names()[0]).toBe("Org 026");
    expect(button("Next").disabled).toBe(true);

    // Previous goes from the page shown.
    await user.click(button("Previous"));
    expect(screen.getByText("1–25 of 50")).toBeTruthy();
    await user.click(button("Next"));
    expect(screen.getByText("26–50 of 50")).toBeTruthy();
  });

  it("stays on the page a filter left it on when the rows come back", async () => {
    const { user } = show(many(80));
    for (let i = 0; i < 3; i++) await user.click(button("Next"));
    expect(screen.getByText("76–80 of 80")).toBeTruthy();
    await user.click(button("Retail only"));
    expect(screen.getByText("26–40 of 40")).toBeTruthy();
    expect(names()).toHaveLength(15);
    await user.click(button("All"));
    expect(screen.getByText("26–50 of 80")).toBeTruthy();
    expect(names()[0]).toBe("Org 026");
  });
});

describe("with no rows", () => {
  it("says there are none yet, with the New button", () => {
    show([]);
    expect(screen.getByText("No organizations yet.")).toBeTruthy();
    expect(button("New organization")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says when a filter leaves none", async () => {
    const { user } = show(four, { filteredEmpty: "No organizations in this industry." });
    await user.click(button("Mining only"));
    expect(screen.getByText("No organizations in this industry.")).toBeTruthy();
  });

  it("has plain wording for a filter without its own", async () => {
    const { user } = show(four);
    await user.click(button("Mining only"));
    expect(screen.getByText("No organizations to show.")).toBeTruthy();
  });
});
