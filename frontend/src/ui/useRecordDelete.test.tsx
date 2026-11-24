// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotFoundError } from "../lib/api";
import { renderUi } from "../test/render";
import { useRecordDelete } from "./useRecordDelete";

function DealPage({ remove }: { remove: () => Promise<unknown> }) {
  const { ask, dialog } = useRecordDelete({
    name: "Booking engine",
    tablePath: "/deals",
    message: async () => ({ title: "Delete Booking engine?", detail: "Nothing else is linked to it." }),
    remove,
  });
  return (
    <>
      <button type="button" onClick={() => ask(null)}>
        Delete Booking engine
      </button>
      {dialog}
    </>
  );
}

async function confirmDelete(remove: () => Promise<unknown>) {
  const view = renderUi(<DealPage remove={remove} />, "/deals/12");
  await view.user.click(screen.getByRole("button", { name: "Delete Booking engine" }));
  await screen.findByRole("alertdialog", { name: "Delete Booking engine?" });
  await view.user.click(screen.getByRole("button", { name: "Delete" }));
  return view;
}

describe("useRecordDelete", () => {
  it("goes back to the table and says the record was deleted", async () => {
    const { router } = await confirmDelete(async () => {});
    await waitFor(() => expect(router.state.location.pathname).toBe("/deals"));
    expect(screen.getByText("Booking engine deleted")).toBeTruthy();
  });

  it("stays on the page when the delete fails", async () => {
    const { router } = await confirmDelete(() => Promise.reject(new NotFoundError()));
    expect((await screen.findByRole("alert")).textContent).toBe("Not found");
    expect(router.state.location.pathname).toBe("/deals/12");
    expect(screen.queryByText("Booking engine deleted")).toBeNull();
  });
});
