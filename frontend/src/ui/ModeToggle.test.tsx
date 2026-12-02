// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { STORAGE_KEY } from "../lib/mode";
import { renderUi } from "../test/render";
import { ModeToggle } from "./ModeToggle";

const root = document.documentElement;
const icon = (button: HTMLElement) => button.querySelector("svg")?.getAttribute("class");

// jsdom keeps <html>'s attributes and localStorage between the tests in a file.
afterEach(() => {
  root.removeAttribute("data-theme");
  root.removeAttribute("data-switching");
  localStorage.clear();
});

describe("the mode toggle (MODE-1)", () => {
  it("in light mode, shows the moon and switches to dark mode", async () => {
    const { user } = renderUi(<ModeToggle />);
    const button = screen.getByRole("button", { name: "Switch to dark mode" });
    expect(icon(button)).toContain("lucide-moon");

    await user.click(button);
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
    expect(button.getAttribute("aria-label")).toBe("Switch to light mode");
    expect(icon(button)).toContain("lucide-sun");
  });

  it("starting in dark mode, shows the sun and switches back to light", async () => {
    root.setAttribute("data-theme", "dark");
    const { user } = renderUi(<ModeToggle />);
    const button = screen.getByRole("button", { name: "Switch to light mode" });
    expect(icon(button)).toContain("lucide-sun");

    await user.click(button);
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBe(button);
  });

  it("keeps focus, and works with Enter and Space", async () => {
    const { user } = renderUi(<ModeToggle />);
    await user.tab();
    const button = screen.getByRole("button", { name: "Switch to dark mode" });
    expect(document.activeElement).toBe(button);

    await user.keyboard("{Enter}");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Switch to light mode" }));

    await user.keyboard(" ");
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Switch to dark mode" }));
  });
});
