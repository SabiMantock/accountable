// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { useToast } from "./Toasts";
import { useSavedToast } from "./useSavedToast";

function Page() {
  const toast = useToast();
  const saved = useSavedToast();
  return (
    <>
      <button type="button" onClick={() => toast({ message: "Deal moved to Won" })}>
        Move
      </button>
      <button type="button" onClick={() => toast({ message: "The deal couldn't be moved", tone: "error" })}>
        Fail
      </button>
      <button type="button" onClick={() => saved("Northwind Traders", "/organizations/7", true)}>
        Add
      </button>
      <button type="button" onClick={() => saved("Harbor Foods", "/organizations/8", false)}>
        Save
      </button>
    </>
  );
}

const press = (name: string) => screen.getByRole("button", { name });
const viewport = () => within(screen.getByRole("region", { name: /Notifications/ }));
const shown = () =>
  viewport()
    .queryAllByRole("listitem")
    .map((t) => t.textContent);

describe("toasts", () => {
  it("shows each message until it is dismissed", async () => {
    const { user } = renderUi(<Page />);
    await user.click(press("Move"));
    await user.click(press("Fail"));
    expect(shown()).toHaveLength(2);
    const first = viewport()
      .getAllByRole("listitem")
      .find((t) => t.textContent === "Deal moved to Won")!;
    await user.click(within(first).getByRole("button", { name: "Dismiss message" }));
    await waitFor(() => expect(shown()).toEqual(["The deal couldn't be moved"]));
  });

  it("reads an error out at once, and other messages when the screen reader is free", async () => {
    const { user } = renderUi(<Page />);
    const announced = () =>
      screen
        .queryAllByRole("status")
        .map((s) => [s.textContent, s.getAttribute("aria-live")])
        .filter(([text]) => text);
    await user.click(press("Move"));
    await waitFor(() => expect(announced()).toEqual([["Messages Deal moved to Won", "polite"]]));
    await user.click(press("Fail"));
    await waitFor(() => expect(announced()).toContainEqual(["Messages The deal couldn't be moved", "assertive"]));
  });

  it("says a new record was added, with a link that opens it and takes the message away", async () => {
    const { user, router } = renderUi(<Page />);
    await user.click(press("Add"));
    expect(viewport().getByText("Northwind Traders added")).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "Open Northwind Traders" }));
    expect(router.state.location.pathname).toBe("/organizations/7");
    await waitFor(() => expect(shown()).toEqual([]));
  });

  it("says an edited record was saved, with no link", async () => {
    const { user } = renderUi(<Page />);
    await user.click(press("Save"));
    expect(shown()).toEqual(["Harbor Foods saved"]);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
