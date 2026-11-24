// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { deal } from "../../test/data";
import { renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import { StageControl } from "./StageControl";

function show(routes: Routes = {}) {
  const server = serve(routes);
  return { server, ...renderUi(<StageControl deal={deal()} />) };
}

const buttons = () => within(screen.getByRole("group", { name: "Stage" })).getAllByRole("button");
const button = (name: string) => screen.getByRole("button", { name });

test("offers all six stages with the deal's own pressed", () => {
  show();
  expect(buttons().map((b) => b.textContent)).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  const pressed = buttons().filter((b) => b.getAttribute("aria-pressed") === "true");
  expect(pressed.map((b) => b.textContent)).toEqual(["Qualified"]);
});

test("choosing a stage sends it on its own and says where the deal went", async () => {
  const { user, server } = show({ "PATCH /deals/1": deal({ stage: "won" }) });
  await user.click(button("Won"));
  expect(await screen.findByText("Warehouse scanners moved to Won")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/deals/1", body: { stage: "won" } }]);
});

test("choosing the stage it's already in sends nothing", async () => {
  const { user, server } = show();
  await user.click(button("Qualified"));
  expect(server.calls).toEqual([]);
});

test("a second choice waits for the first to be saved", async () => {
  let answer: (saved: unknown) => void = () => {};
  const pending = new Promise((resolve) => (answer = resolve));
  const { user, server } = show({ "PATCH /deals/1": () => pending });
  await user.click(button("Proposal"));
  await user.click(button("Lost"));
  answer(deal({ stage: "proposal" }));
  expect(await screen.findByText("Warehouse scanners moved to Proposal")).toBeTruthy();
  expect(server.writes().map((c) => c.body)).toEqual([{ stage: "proposal" }]);
});

test("a failure is shown in a message", async () => {
  const { user } = show({ "PATCH /deals/1": status(500) });
  await user.click(button("Won"));
  expect(await screen.findByText("Something went wrong on the server (500). Try again.")).toBeTruthy();
});
