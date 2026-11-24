// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../test/render";
import { Button, IconButton } from "./Button";

describe("Button", () => {
  it("doesn't submit a form unless it's the submit button", async () => {
    const submitted = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { user } = renderUi(
      <form onSubmit={submitted}>
        <Button>Cancel</Button>
        <IconButton label="Delete Northwind Traders" icon={null} tone="danger" size="sm" />
        <Button type="submit" variant="primary">
          Save
        </Button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Delete Northwind Traders" }));
    expect(submitted).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submitted).toHaveBeenCalledOnce();
  });
});

describe("IconButton", () => {
  it("has its record in its name, and shows it as a tooltip on focus", async () => {
    const onClick = vi.fn();
    const { user } = renderUi(<IconButton label="Edit Northwind Traders" icon={null} onClick={onClick} />);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Edit Northwind Traders" }));
    expect((await screen.findByRole("tooltip")).textContent).toBe("Edit Northwind Traders");
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
  });
});
