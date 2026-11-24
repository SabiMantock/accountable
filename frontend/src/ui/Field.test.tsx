// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { Field } from "./Field";
import { FormError } from "./FormError";
import { MoneyField } from "./MoneyField";

type Props = Omit<Parameters<typeof Field>[0], "children" | "label">;

function show(props: Props = {}) {
  const view = renderUi(
    <Field label="Value" {...props}>
      {(control) => <MoneyField {...control} />}
    </Field>,
  );
  return { ...view, input: screen.getByRole("textbox", { name: /^Value/ }) };
}

/** What a screen reader reads after the field's name. */
const description = (element: HTMLElement) =>
  element
    .getAttribute("aria-describedby")
    ?.split(" ")
    .map((id) => document.getElementById(id)?.textContent);

describe("Field", () => {
  it("ties the label to its field", async () => {
    const { user, input } = show();
    await user.click(screen.getByText("Value"));
    expect(document.activeElement).toBe(input);
    await user.keyboard("$48,000");
    expect(input).toHaveProperty("value", "$48,000");
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.getAttribute("aria-required")).toBeNull();
    expect(description(input)).toBeUndefined();
  });

  it("says Required in the label and to a screen reader", () => {
    const { input } = show({ required: true });
    expect(screen.getByText("Required")).toBeTruthy();
    expect(input.getAttribute("aria-required")).toBe("true");
  });

  it("describes the field by its error, then its hint", () => {
    const { input } = show({ error: "Enter a value", hint: "In whole dollars" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(description(input)).toEqual(["Enter a value", "In whole dollars"]);
  });

  it("describes the field by its hint alone", () => {
    const { input } = show({ hint: "In whole dollars" });
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(description(input)).toEqual(["In whole dollars"]);
  });
});

describe("FormError", () => {
  it("reads out a message for the whole form", () => {
    renderUi(<FormError message="Accountable's server isn't responding." />);
    expect(screen.getByRole("alert").textContent).toBe("Accountable's server isn't responding.");
  });

  it("shows nothing without one", () => {
    renderUi(<FormError message={null} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
