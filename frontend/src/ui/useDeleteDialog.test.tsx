// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError, ServerDownError } from "../lib/api";
import type { DeleteMessage } from "../lib/deleteMessages";
import { renderUi } from "../test/render";
import { useDeleteDialog } from "./useDeleteDialog";

type Deal = { name: string };
type Options = Parameters<typeof useDeleteDialog<Deal>>[0];

function Deals(options: Options) {
  const { ask, dialog } = useDeleteDialog<Deal>(options);
  return (
    <>
      {["Booking engine", "Depot cameras"].map((name) => (
        <button key={name} type="button" onClick={() => ask({ name })}>
          Delete {name}
        </button>
      ))}
      {dialog}
    </>
  );
}

const about = (deal: Deal): DeleteMessage => ({
  title: `Delete ${deal.name}?`,
  detail: "Nothing else is linked to it.",
});
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("useDeleteDialog", () => {
  it("asks with the record's own message, deletes it, and then says so", async () => {
    const remove = vi.fn<(deal: Deal) => Promise<unknown>>(async () => {});
    const onDeleted = vi.fn<(deal: Deal) => void>();
    const { user } = renderUi(<Deals message={about} remove={remove} onDeleted={onDeleted} />);
    await user.click(button("Delete Depot cameras"));
    expect(await screen.findByRole("alertdialog", { name: "Delete Depot cameras?" })).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();

    await user.click(button("Delete"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(remove.mock.calls).toEqual([[{ name: "Depot cameras" }]]);
    expect(onDeleted.mock.calls).toEqual([[{ name: "Depot cameras" }]]);
  });

  it("keeps the record, and the dialog, when the delete fails", async () => {
    const onDeleted = vi.fn<(deal: Deal) => void>();
    const { user } = renderUi(
      <Deals message={about} remove={() => Promise.reject(new ApiError(500))} onDeleted={onDeleted} />,
    );
    await user.click(button("Delete Depot cameras"));
    await user.click(button("Delete"));
    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong on the server (500). Try again.");
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("waits for the counts", async () => {
    let answer: (message: DeleteMessage) => void = () => {};
    const { user } = renderUi(
      <Deals message={() => new Promise((resolve) => (answer = resolve))} remove={async () => {}} />,
    );
    await user.click(button("Delete Booking engine"));
    expect(screen.getByText("Checking what's linked to it")).toBeTruthy();
    expect(button("Delete").disabled).toBe(true);
    answer({ title: "Delete Booking engine?", detail: "4 activities will be deleted." });
    expect(await screen.findByText("4 activities will be deleted.")).toBeTruthy();
    expect(button("Delete").disabled).toBe(false);
  });

  it("says why when the counts can't be read", async () => {
    const { user } = renderUi(<Deals message={() => Promise.reject(new ServerDownError())} remove={async () => {}} />);
    await user.click(button("Delete Booking engine"));
    const dialog = await screen.findByRole("alertdialog", { name: "This can't be deleted right now" });
    expect(dialog.textContent).toContain("server isn't responding");
  });

  it.each(["answer", "failure"])("ignores a late %s to an earlier ask", async (kind) => {
    const replies = new Map<string, { resolve: (m: DeleteMessage) => void; reject: (e: Error) => void }>();
    const remove = vi.fn<(deal: Deal) => Promise<unknown>>(async () => {});
    const { user } = renderUi(
      <Deals
        message={(deal) => new Promise((resolve, reject) => replies.set(deal.name, { resolve, reject }))}
        remove={remove}
      />,
    );
    await user.click(button("Delete Booking engine"));
    await user.click(button("Cancel"));
    await user.click(button("Delete Depot cameras"));
    replies.get("Depot cameras")!.resolve(about({ name: "Depot cameras" }));
    expect(await screen.findByRole("alertdialog", { name: "Delete Depot cameras?" })).toBeTruthy();

    if (kind === "answer") replies.get("Booking engine")!.resolve(about({ name: "Booking engine" }));
    else replies.get("Booking engine")!.reject(new ServerDownError());
    await user.hover(button("Delete"));
    expect(screen.getByRole("alertdialog", { name: "Delete Depot cameras?" })).toBeTruthy();
    await user.click(button("Delete"));
    expect(remove.mock.calls).toEqual([[{ name: "Depot cameras" }]]);
  });

  it("doesn't show an earlier ask's reply while the next one is still loading", async () => {
    const replies = new Map<string, (m: DeleteMessage) => void>();
    const { user } = renderUi(
      <Deals message={(deal) => new Promise((resolve) => replies.set(deal.name, resolve))} remove={async () => {}} />,
    );
    await user.click(button("Delete Booking engine"));
    await user.click(button("Cancel"));
    await user.click(button("Delete Depot cameras"));
    replies.get("Booking engine")!(about({ name: "Booking engine" }));
    await user.hover(button("Cancel"));
    expect(screen.getByText("Checking what's linked to it")).toBeTruthy();
    expect(screen.queryByText("Delete Booking engine?")).toBeNull();
  });
});
