// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { Checkbox } from "./Checkbox";

function Done({ disabled, tone }: { disabled?: boolean; tone?: "onAlert" }) {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox checked={checked} onChange={setChecked} label="Mark done: Call Tom" disabled={disabled} tone={tone} />
  );
}

const box = () => screen.getByRole("checkbox", { name: "Mark done: Call Tom" });

describe("Checkbox", () => {
  it.each([undefined, "onAlert" as const])(
    "goes on and off with the mouse and the keyboard (tone %s)",
    async (tone) => {
      const { user } = renderUi(<Done tone={tone} />);
      expect(box().getAttribute("aria-checked")).toBe("false");
      await user.click(box());
      expect(box().getAttribute("aria-checked")).toBe("true");
      await user.keyboard(" ");
      expect(box().getAttribute("aria-checked")).toBe("false");
    },
  );

  it("does nothing while it's disabled", async () => {
    const { user } = renderUi(<Done disabled />);
    await user.click(box());
    expect(box().getAttribute("aria-checked")).toBe("false");
  });
});
