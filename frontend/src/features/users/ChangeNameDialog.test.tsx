// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../../test/render";
import { serve, type Call } from "../../test/server";
import { UserMenu } from "./UserMenu";

type Person = { id: number; name: string | null; email: string };

/** A stand-in for /me that keeps the saved name, as the server does. */
function servePerson() {
  let me: Person = { id: 4, name: "Ana Ruiz", email: "ana@team.example" };
  return serve({
    "GET /me": () => me,
    "PATCH /me": (call: Call) => {
      me = { ...me, name: (call.body as { name: string }).name };
      return me;
    },
  });
}

async function openDialog() {
  const server = servePerson();
  const view = renderUi(<UserMenu />);
  await view.user.click(await screen.findByRole("button", { name: "AR, menu for Ana Ruiz" }));
  await view.user.click(screen.getByRole("menuitem", { name: "Change name" }));
  const dialog = await screen.findByRole("dialog", { name: "Change your name" });
  return { ...view, server, dialog, field: within(dialog).getByRole("textbox", { name: /^Name/ }) as HTMLInputElement };
}

describe("Change name (USER-6)", () => {
  it("starts with the name filled in, in focus", async () => {
    const { field } = await openDialog();
    expect(field.value).toBe("Ana Ruiz");
    expect(document.activeElement).toBe(field);
  });

  it("saves the trimmed name, says so, and the initials and menu follow", async () => {
    const { user, server, dialog, field } = await openDialog();
    await user.clear(field);
    await user.type(field, "  Jo Bloggs ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Name changed to Jo Bloggs")).toBeTruthy();
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/me", body: { name: "Jo Bloggs" } }]);
    expect(screen.queryByRole("dialog")).toBeNull();
    const button = screen.getByRole("button", { name: "JB, menu for Jo Bloggs" });
    expect(button.textContent).toBe("JB");
    await waitFor(() => expect(document.activeElement).toBe(button));
    await user.click(button);
    expect(within(screen.getByRole("menu")).getByText("Jo Bloggs")).toBeTruthy();
  });

  it("shows an error for a blank name, and sends nothing", async () => {
    const { user, server, dialog, field } = await openDialog();
    await user.clear(field);
    await user.type(field, "   ");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Enter your name")).toBeTruthy();
    expect(server.writes()).toEqual([]);
  });

  it("changes nothing on Cancel, and gives focus back to the menu button", async () => {
    const { user, server, dialog, field } = await openDialog();
    await user.type(field, " Junior");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(server.writes()).toEqual([]);
    const button = screen.getByRole("button", { name: "AR, menu for Ana Ruiz" });
    expect(button.textContent).toBe("AR");
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
});
