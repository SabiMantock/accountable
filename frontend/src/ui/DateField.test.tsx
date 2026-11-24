// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { formatLongDate, todayIso } from "../lib/format";
import { renderUi } from "../test/render";
import { DateField } from "./DateField";
import { Dialog } from "./Dialog";
import { Field } from "./Field";

function CloseDate({
  initial,
  optional,
  changes,
}: {
  initial: string | null;
  optional?: boolean;
  changes: (string | null)[];
}) {
  const [value, setValue] = useState(initial);
  return (
    <Field label="Close date" error="Enter a date">
      {(control, labelId) => (
        <DateField
          control={control}
          labelId={labelId}
          value={value}
          optional={optional}
          onChange={(next) => {
            changes.push(next);
            setValue(next);
          }}
        />
      )}
    </Field>
  );
}

function show(initial: string | null, { optional, inDialog }: { optional?: boolean; inDialog?: boolean } = {}) {
  const changes: (string | null)[] = [];
  const field = <CloseDate initial={initial} optional={optional} changes={changes} />;
  const view = renderUi(
    inDialog ? (
      <Dialog open onOpenChange={() => {}} title="New deal">
        {field}
      </Dialog>
    ) : (
      field
    ),
  );
  return { ...view, changes, trigger: screen.getByRole("button", { name: /^Close date/ }) };
}

const focused = () => document.activeElement?.getAttribute("aria-label");

describe.each([
  ["on a page", false],
  ["in a dialog", true],
])("the calendar %s", (_where, inDialog) => {
  it("opens on the selected day, and arrow keys move from there", async () => {
    const { user, trigger, changes } = show("2031-03-14", { inDialog });
    await user.click(trigger);
    expect(screen.getByRole("grid", { name: "March 2031" })).toBeTruthy();
    expect(focused()).toBe("Friday, 14 Mar 2031, selected");

    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(focused()).toBe("Saturday, 22 Mar 2031");
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("grid", { name: "April 2031" })).toBeTruthy();
    expect(focused()).toBe("Tuesday, 22 Apr 2031");

    await user.keyboard("{Enter}");
    expect(changes).toEqual(["2031-04-22"]);
    expect(screen.queryByRole("grid")).toBeNull();
    expect(trigger.textContent).toBe("22 Apr 2031");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("opens on today when there is no date", async () => {
    const { user, trigger } = show(null, { inDialog });
    expect(trigger.textContent).toBe("Choose a date");
    await user.click(trigger);
    expect(focused()).toBe(`Today, ${formatLongDate(todayIso())}`);
  });

  it("closes on Escape with the date unchanged, and gives focus back", async () => {
    const { user, trigger, changes } = show("2031-03-14", { inDialog });
    await user.click(trigger);
    await user.keyboard("{ArrowRight}{Escape}");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(changes).toEqual([]);
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    if (inDialog) expect(screen.getByRole("dialog", { name: "New deal" })).toBeTruthy();
  });
});

describe("DateField", () => {
  it("picks a day with the mouse, in another month", async () => {
    const { user, trigger, changes } = show("2031-03-14");
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Go to the Next Month" }));
    await user.click(screen.getByRole("button", { name: "Wednesday, 2 Apr 2031" }));
    expect(changes).toEqual(["2031-04-02"]);
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("keeps the date when the selected day is chosen again", async () => {
    const { user, trigger, changes } = show("2031-03-14");
    await user.click(trigger);
    await user.keyboard("{Enter}");
    expect(changes).toEqual([]);
    expect(screen.queryByRole("grid")).toBeNull();
    expect(trigger.textContent).toBe("14 Mar 2031");
  });

  it("starts the week on Monday", async () => {
    const { user, trigger } = show("2031-03-14");
    await user.click(trigger);
    expect(screen.getAllByRole("columnheader", { hidden: true })[0].textContent).toBe("Mo");
  });

  it("clears an optional date", async () => {
    const { user, trigger, changes } = show("2031-03-14", { optional: true });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Clear date" }));
    expect(changes).toEqual([null]);
    expect(trigger.textContent).toBe("Choose a date");

    // With nothing to clear, there's no button for it.
    await user.click(trigger);
    expect(screen.getByRole("grid")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();
  });

  it("doesn't offer Clear on a date that has to be there", async () => {
    const { user, trigger } = show("2031-03-14");
    await user.click(trigger);
    expect(screen.queryByRole("button", { name: "Clear date" })).toBeNull();
  });

  it("is named by its label and its date, and described by its error", () => {
    const { trigger } = show("2031-03-14");
    expect(screen.getByRole("button", { name: "Close date 14 Mar 2031" })).toBe(trigger);
    expect(trigger.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(trigger.getAttribute("aria-describedby")!)?.textContent).toBe("Enter a date");
  });
});
