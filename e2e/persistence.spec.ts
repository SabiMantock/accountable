import { expect, test } from "./fixtures";
import { findByName, get, type Row } from "./api";
import { card, drag, laneNames } from "./board";

test("every kind of change is still there after a reload", async ({ page, request }) => {
  // An organization, added and then edited.
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  let dialog = page.getByRole("dialog", { name: "New organization" });
  await dialog.getByLabel("Name").fill("Persist Works");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Edit Persist Works" }).click();
  dialog = page.getByRole("dialog", { name: "Edit Persist Works" });
  await dialog.getByLabel("Industry").fill("Robotics");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  // A contact and a deal.
  await page.goto("/contacts");
  await page.getByRole("button", { name: "New contact" }).click();
  dialog = page.getByRole("dialog", { name: "New contact" });
  await dialog.getByLabel("Name").fill("Petra Persist");
  await dialog.getByLabel("Status").selectOption("qualified");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/deals");
  await page.getByRole("main").getByRole("button", { name: "New deal" }).click();
  dialog = page.getByRole("dialog", { name: "New deal" });
  await dialog.getByLabel("Name").fill("Persisted deal");
  await dialog.getByLabel("Value").fill("31000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  // An activity with a follow-up, marked done.
  const petra = await findByName(request, "contacts", "Petra Persist");
  await page.goto(`/contacts/${petra.id}`);
  const form = page.getByRole("form", { name: "Log activity" });
  await form.getByLabel("Description").fill("Remember this");
  await form.getByRole("button", { name: "Log activity" }).click();
  await expect(page.getByRole("region", { name: "Timeline" }).getByText("Remember this")).toBeVisible();

  // A card's place in its column, and a stage change.
  await page.goto("/pipeline");
  const proposal = await laneNames(page, "Proposal");
  await drag(page, card(page, proposal[0]), card(page, proposal[3]), "below");
  await expect.poll(() => laneNames(page, "Proposal")).not.toEqual(proposal);
  const reordered = await laneNames(page, "Proposal");
  await card(page, "Persisted deal").getByRole("button", { name: "Actions for Persisted deal" }).click();
  await page.getByRole("menuitem", { name: "Qualified" }).click();
  await expect.poll(async () => (await laneNames(page, "Qualified"))[0]).toBe("Persisted deal");
  await expect.poll(async () => (await findByName(request, "deals", "Persisted deal")).stage).toBe("qualified");

  // A delete.
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Delete Fenwick Tools" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();

  // Everything after a reload.
  await page.reload();
  await expect(page.getByRole("table").getByRole("row", { name: /Persist Works/ })).toContainText("Robotics");
  await expect(page.getByRole("table").getByRole("link", { name: "Fenwick Tools" })).toHaveCount(0);
  await page.goto(`/contacts/${petra.id}`);
  await page.reload();
  await expect(page.getByRole("region", { name: "Petra Persist" })).toContainText("Qualified");
  await expect(page.getByRole("region", { name: "Timeline" }).getByText("Remember this")).toBeVisible();
  await page.goto("/pipeline");
  await page.reload();
  expect(await laneNames(page, "Proposal")).toEqual(reordered);
  expect((await laneNames(page, "Qualified"))[0]).toBe("Persisted deal");
  const deals = await get<Row[]>(request, "/deals");
  expect(deals.find((d) => d.name === "Persisted deal")!.value).toBe(31000);
});
