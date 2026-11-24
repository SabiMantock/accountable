// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { dealRow } from "../../test/data";
import { renderUi } from "../../test/render";
import { DealList } from "./DealList";

test("says so when there are no deals", () => {
  renderUi(<DealList deals={[]} empty="No deals yet." />);
  expect(screen.getByText("No deals yet.")).toBeTruthy();
  expect(screen.queryAllByRole("listitem")).toEqual([]);
});

test("lists each deal with its link, organization, close date, value and stage, and Late only where it applies", () => {
  const deals = [
    dealRow({ id: 1, name: "Depot cameras", stage: "proposal", value: 48000, close_date: "2020-03-09" }),
    dealRow({ id: 2, name: "Old win", stage: "won", close_date: "2020-03-09" }),
    dealRow({ id: 3, name: "Undated", organization_name: null, close_date: null }),
  ];
  renderUi(<DealList deals={deals} empty="No deals yet." />);
  const [late, won, undated] = screen.getAllByRole("listitem");

  expect(within(late).getByRole("link", { name: "Depot cameras" }).getAttribute("href")).toBe("/deals/1");
  expect(within(late).getByText("Northwind Traders · Closes 9 Mar 2020")).toBeTruthy();
  expect(within(late).getByText("$48,000")).toBeTruthy();
  expect(within(late).getByText("Proposal")).toBeTruthy();
  expect(within(late).getByText("Late")).toBeTruthy();

  expect(within(won).getByText("Won")).toBeTruthy();
  expect(within(won).queryByText("Late")).toBeNull();

  expect(within(undated).getByText("No close date")).toBeTruthy();
  expect(within(undated).queryByText("Late")).toBeNull();
});
