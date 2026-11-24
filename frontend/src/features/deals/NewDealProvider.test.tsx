// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { deal, organizationRow } from "../../test/data";
import { renderApp, renderUi } from "../../test/render";
import { serve, type Routes } from "../../test/server";
import type { DealDefaults } from "./DealForm";
import { NewDealProvider, useNewDeal } from "./NewDealProvider";

const LISTS: Routes = { "GET /organizations": [organizationRow()], "GET /contacts": [] };

function Opener({ label, defaults }: { label: string; defaults?: DealDefaults }) {
  const openNewDeal = useNewDeal();
  return <button onClick={() => openNewDeal(defaults)}>{label}</button>;
}

const stage = () => screen.getByLabelText<HTMLSelectElement>(/^Stage/);
const organization = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Organization" });

test("each opener starts the form from its own defaults", async () => {
  serve(LISTS);
  const { user } = renderUi(
    <NewDealProvider>
      <Opener label="From a lane" defaults={{ stage: "proposal", organization_id: 1 }} />
      <Opener label="From the top bar" />
    </NewDealProvider>,
  );
  expect(screen.queryByRole("dialog")).toBeNull();

  await user.click(screen.getByRole("button", { name: "From a lane" }));
  expect(stage().value).toBe("proposal");
  await waitFor(() => expect(organization().value).toBe("Northwind Traders"));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();

  await user.click(screen.getByRole("button", { name: "From the top bar" }));
  expect([stage().value, organization().value]).toEqual(["new", ""]);
});

test("the top bar opens it on any page, and the message links to the new deal", async () => {
  serve({ ...LISTS, "POST /deals": deal({ id: 9, name: "Harbor sensors" }) });
  const { user, router } = renderApp("/no-such-page");
  await user.click(screen.getByRole("button", { name: "New deal" }));
  await user.type(screen.getByLabelText(/^Name/), "Harbor sensors");
  await user.type(screen.getByLabelText(/^Value/), "100");
  await user.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Harbor sensors added")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(router.state.location.pathname).toBe("/no-such-page");
  expect(screen.getByRole("link", { name: "Open Harbor sensors" }).getAttribute("href")).toBe("/deals/9");
});
