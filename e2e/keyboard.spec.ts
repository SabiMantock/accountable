// Criterion 8 and A11Y-1, A11Y-2, A11Y-4: everything with the keyboard alone, with focus always visible.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { findByName, get, type Row } from "./api";

/** The focused element shows a ring: its own outline, or for the type radios, the outline on their label. */
async function expectVisibleFocus(page: Page) {
  const ring = await page.evaluate(() => {
    let el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { ok: false, what: "nothing has focus" };
    if (el.matches("input[type=radio]")) el = el.nextElementSibling as HTMLElement;
    const style = getComputedStyle(el);
    return {
      ok: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2,
      what: el.outerHTML.slice(0, 120),
    };
  });
  expect(ring.ok, `no visible focus on ${ring.what}`).toBe(true);
}

/** Presses Tab until `target` has focus, checking the focus ring at every step. */
async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
    await expectVisibleFocus(page);
  }
  throw new Error(`Tab never reached ${target}`);
}

test("add an organization, a contact and a deal with the keyboard only", async ({ page, request }) => {
  await page.goto("/organizations");
  const newOrg = page.getByRole("button", { name: "New organization" });
  await tabTo(page, newOrg);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New organization" });
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Keyboard Kites");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(newOrg).toBeFocused(); // focus goes back to what opened the dialog

  await page.goto("/contacts");
  await tabTo(page, page.getByRole("button", { name: "New contact" }));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Kit Keys");
  await page.keyboard.press("Tab"); // email
  await page.keyboard.press("Tab"); // phone
  await page.keyboard.press("Tab"); // job title
  await page.keyboard.press("Tab"); // organization
  await expectVisibleFocus(page);
  await page.keyboard.type("Keyboard K");
  await expect(page.getByRole("option", { name: "Keyboard Kites" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Organization" })).toHaveValue("Keyboard Kites");
  await page.getByRole("combobox", { name: "Organization" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await findByName(request, "contacts", "Kit Keys")).organization_name).toBe("Keyboard Kites");

  await page.goto("/deals");
  await tabTo(page, page.getByRole("main").getByRole("button", { name: "New deal" }));
  await page.keyboard.press("Enter");
  await page.keyboard.type("Keyboard deal");
  await page.keyboard.press("Tab"); // stage
  await expectVisibleFocus(page);
  await page.keyboard.press("Tab"); // value
  await page.keyboard.type("$7,500");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await findByName(request, "deals", "Keyboard deal")).value).toBe(7500);
});

test("log an activity, mark a follow-up done, and delete with the confirmation, by keyboard", async ({
  page,
  request,
}) => {
  const contact = await findByName(request, "contacts", "Grace Okafor");
  await page.goto(`/contacts/${contact.id}`);
  const form = page.getByRole("form", { name: "Log activity" });
  await tabTo(page, form.getByRole("radio", { name: "Note" }));
  await page.keyboard.press("ArrowRight"); // Call
  await expect(form.getByRole("radio", { name: "Call" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(form.getByLabel("Description")).toBeFocused();
  await page.keyboard.type("Called from the keyboard");
  await tabTo(page, form.getByRole("button", { name: "Log activity" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Timeline" }).getByRole("listitem").first()).toContainText(
    "Called from the keyboard",
  );

  await page.goto("/");
  const first = (await get(request, "/dashboard")).follow_ups[0];
  const box = page.getByRole("checkbox", { name: `Mark done: ${first.description}` });
  await tabTo(page, box);
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: `Mark done: ${first.description}` })).toHaveCount(0);

  await page.goto("/deals");
  await tabTo(page, page.getByLabel("Search deals"));
  await page.keyboard.type("Annual support");
  await tabTo(page, page.getByRole("button", { name: "Delete Annual support plan" }));
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("alertdialog");
  await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
  // Delete is ready once the counts are in.
  await expect(confirm.getByRole("button", { name: "Delete" })).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(confirm.getByRole("button", { name: "Delete" })).toBeFocused();
  await expectVisibleFocus(page);
  await page.keyboard.press("Enter");
  await expect(confirm).toBeHidden();
  expect((await get<Row[]>(request, "/deals")).map((d) => d.name)).not.toContain("Annual support plan");
});

test("change a stage from a card's menu, by keyboard", async ({ page, request }) => {
  await page.goto("/pipeline");
  await tabTo(page, page.getByRole("button", { name: "Actions for Patient portal pilot" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Qualified" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await findByName(request, "deals", "Patient portal pilot")).stage).toBe("qualified");
  await expect(page.getByRole("button", { name: "Actions for Patient portal pilot" })).toBeFocused();
});

test("dialogs keep focus inside, close with Escape and give focus back", async ({ page }) => {
  await page.goto("/organizations");
  const edit = page.getByRole("button", { name: "Edit Northwind Traders" });
  await tabTo(page, page.getByLabel("Search organizations", { exact: true }));
  await tabTo(page, edit);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Edit Northwind Traders" });
  await expect(dialog.getByLabel("Name")).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await expectVisibleFocus(page);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();

  await page.getByRole("button", { name: "Delete Northwind Traders" }).focus();
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("alertdialog");
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    expect(await confirm.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(confirm).toBeHidden();
  await expect(page.getByRole("button", { name: "Delete Northwind Traders" })).toBeFocused();
});
