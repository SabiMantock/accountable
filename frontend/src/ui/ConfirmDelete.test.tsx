// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ServerDownError } from "../lib/api";
import type { DeleteMessage } from "../lib/deleteMessages";
import { renderUi } from "../test/render";
import { Button } from "./Button";
import { ConfirmDelete } from "./ConfirmDelete";

const message: DeleteMessage = { title: "Delete Northwind Traders?", detail: "3 contacts will be kept." };

function Page({ text = message, onConfirm }: { text?: DeleteMessage | null; onConfirm: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Delete Northwind Traders</Button>
      <ConfirmDelete open={open} onOpenChange={setOpen} message={text} onConfirm={onConfirm} />
    </>
  );
}

async function ask(onConfirm: () => Promise<unknown>, text?: DeleteMessage | null) {
  const view = renderUi(<Page text={text} onConfirm={onConfirm} />);
  const opener = screen.getByRole("button", { name: "Delete Northwind Traders" });
  await view.user.click(opener);
  return { ...view, opener };
}

const deleteButton = () => screen.getByRole("button", { name: "Delete" }) as HTMLButtonElement;

describe("ConfirmDelete", () => {
  it("starts on Cancel, which changes nothing and gives focus back", async () => {
    const onConfirm = vi.fn(async () => {});
    const { user, opener } = await ask(onConfirm);
    const dialog = screen.getByRole("alertdialog", { name: "Delete Northwind Traders?" });
    expect(document.getElementById(dialog.getAttribute("aria-describedby")!)?.textContent).toBe(
      "3 contacts will be kept.",
    );
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(document.activeElement).toBe(cancel);

    await user.click(cancel);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("can't delete until the counts are in", async () => {
    await ask(async () => {}, null);
    expect(screen.getByText("Checking what's linked to it")).toBeTruthy();
    expect(deleteButton().disabled).toBe(true);
  });

  it("stays open, with Delete off, until the delete is done", async () => {
    let finish = () => {};
    const { user } = await ask(() => new Promise<void>((resolve) => (finish = resolve)));
    await user.click(deleteButton());
    expect(deleteButton().disabled).toBe(true);
    finish();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("stays open and says why when the delete fails, then works on another try", async () => {
    const onConfirm = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new ServerDownError()).mockResolvedValueOnce();
    const { user } = await ask(onConfirm);
    await user.click(deleteButton());
    expect((await screen.findByRole("alert")).textContent).toContain("server isn't responding");
    await user.click(deleteButton());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("forgets an error once it's closed", async () => {
    const { user, opener } = await ask(async () => {
      throw new ServerDownError();
    });
    await user.click(deleteButton());
    await screen.findByRole("alert");
    await user.keyboard("{Escape}");
    await user.click(opener);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
