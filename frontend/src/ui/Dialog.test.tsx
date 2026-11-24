// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { Button } from "./Button";
import { Dialog, DialogActions } from "./Dialog";

function Page({ description, field = true }: { description?: string; field?: boolean }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <main id="main" tabIndex={-1}>
      {done ? null : <Button onClick={() => setOpen(true)}>New organization</Button>}
      <Dialog open={open} onOpenChange={setOpen} title="New organization" description={description}>
        {field ? <input aria-label="Name" /> : <p>Nothing to fill in</p>}
        <DialogActions>
          <Button
            onClick={() => {
              setDone(true);
              setOpen(false);
            }}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </main>
  );
}

const opener = () => screen.getByRole("button", { name: "New organization" });

describe("Dialog", () => {
  it("starts in the first field, and Escape closes it and gives focus back", async () => {
    const { user } = renderUi(<Page />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog", { name: "New organization" });
    expect(dialog.getAttribute("aria-describedby")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Name" }));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it("keeps Tab inside", async () => {
    const { user } = renderUi(<Page />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 4; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("starts on Close when there is no field, and Close closes it", async () => {
    const { user } = renderUi(<Page field={false} description="What this is for" />);
    await user.click(opener());
    const dialog = screen.getByRole("dialog");
    expect(document.getElementById(dialog.getAttribute("aria-describedby")!)?.textContent).toBe("What this is for");
    const close = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(close);
    await user.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gives focus to the page when what opened it has gone", async () => {
    const { user } = renderUi(<Page />);
    await user.click(opener());
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("button", { name: "New organization" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
  });
});
