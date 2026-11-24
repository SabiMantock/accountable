// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { Combobox, type ComboOption } from "./Combobox";
import { Dialog } from "./Dialog";
import { Field } from "./Field";

const options: ComboOption[] = [
  { id: 7, label: "Northwind Traders" },
  { id: 8, label: "Harbor Foods", hint: "Retail" },
  { id: 9, label: "Northgate Clinic" },
];

function Picker({ initial, error, picked }: { initial: number | null; error?: string; picked: (number | null)[] }) {
  const [value, setValue] = useState(initial);
  return (
    <Field label="Organization" error={error}>
      {(control, labelId) => (
        <Combobox
          control={control}
          labelId={labelId}
          noun="organizations"
          options={options}
          value={value}
          onChange={(id) => {
            picked.push(id);
            setValue(id);
          }}
        />
      )}
    </Field>
  );
}

function show(initial: number | null = null, error?: string) {
  const picked: (number | null)[] = [];
  return { ...renderUi(<Picker initial={initial} error={error} picked={picked} />), picked };
}

const input = () => screen.getByRole("combobox", { name: "Organization" }) as HTMLInputElement;
const toggle = () => screen.getByRole("button", { name: "Show organizations" });
const shown = () => screen.queryAllByRole("option").map((o) => o.textContent);

describe("Combobox", () => {
  it("opens with every option after None, and picks one", async () => {
    const { user, picked } = show();
    expect(input().value).toBe("");
    expect(shown()).toEqual([]);
    await user.click(toggle());
    expect(within(screen.getByRole("listbox", { name: "Organization" })).getAllByRole("option")).toHaveLength(4);
    expect(shown()).toEqual(["None", "Northwind Traders", "Harbor FoodsRetail", "Northgate Clinic"]);

    await user.click(screen.getByRole("option", { name: /Harbor Foods/ }));
    expect(picked).toEqual([8]);
    expect(input().value).toBe("Harbor Foods");
    expect(shown()).toEqual([]);
  });

  it("filters as the user types, and picks with the keyboard", async () => {
    const { user, picked } = show();
    await user.type(input(), "NORTH");
    expect(shown()).toEqual(["Northwind Traders", "Northgate Clinic"]);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(picked).toEqual([9]);
    expect(input().value).toBe("Northgate Clinic");
  });

  it("says when nothing matches, and leaves the choice alone", async () => {
    const { user, picked } = show(7);
    await user.clear(input());
    await user.type(input(), "zzz");
    expect(screen.getByText('No organizations match "zzz"')).toBeTruthy();
    await user.tab();
    expect(picked).toEqual([]);
    expect(shown()).toEqual([]);
  });

  it("shows every option again the next time it opens", async () => {
    const { user } = show();
    await user.type(input(), "harbor{Escape}");
    await user.click(toggle());
    expect(shown()).toHaveLength(4);
  });

  it("None takes the choice away", async () => {
    const { user, picked } = show(7);
    expect(input().value).toBe("Northwind Traders");
    await user.click(toggle());
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("Northwind Traders");
    await user.click(screen.getByRole("option", { name: "None" }));
    expect(picked).toEqual([null]);
    expect(input().value).toBe("");
  });

  it("carries the field's error", () => {
    show(null, "Choose an organization");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(input().getAttribute("aria-describedby")!)?.textContent).toBe(
      "Choose an organization",
    );
  });
});

describe("Escape in a dialog", () => {
  function Form() {
    const [open, setOpen] = useState(true);
    return (
      <Dialog open={open} onOpenChange={setOpen} title="New contact">
        <Picker initial={null} picked={[]} />
      </Dialog>
    );
  }

  it("closes only the list, and then the dialog", async () => {
    const { user } = renderUi(<Form />);
    await user.type(input(), "north");
    expect(shown()).toHaveLength(2);
    await user.keyboard("{Escape}");
    expect(shown()).toEqual([]);
    expect(screen.getByRole("dialog", { name: "New contact" })).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes only the list when its button has focus", async () => {
    const { user } = renderUi(<Form />);
    await user.click(toggle());
    // Pressed on the button and let go on the text box, so it isn't a click and the list stays open.
    await user.pointer([
      { keys: "[MouseLeft>]", target: toggle() },
      { keys: "[/MouseLeft]", target: input() },
    ]);
    expect(document.activeElement).toBe(toggle());
    expect(shown()).toHaveLength(4);
    await user.keyboard("{Escape}");
    expect(shown()).toEqual([]);
    expect(screen.getByRole("dialog", { name: "New contact" })).toBeTruthy();
  });
});
