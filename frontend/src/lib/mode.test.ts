// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readMode, setMode, STORAGE_KEY } from "./mode";

const root = document.documentElement;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

// jsdom keeps <html>'s attributes and localStorage between the tests in a file.
afterEach(() => {
  root.removeAttribute("data-theme");
  root.removeAttribute("data-switching");
  localStorage.clear();
});

describe("readMode", () => {
  it("is light with nothing set (MODE-2)", () => {
    expect(readMode()).toBe("light");
  });

  it("is dark with data-theme=dark on <html>", () => {
    root.setAttribute("data-theme", "dark");
    expect(readMode()).toBe("dark");
  });
});

describe("setMode", () => {
  it("sets dark mode and stores it (MODE-3)", () => {
    setMode("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("dark");
    expect(readMode()).toBe("dark");
  });

  it("goes back to light mode and stores it", () => {
    setMode("dark");
    setMode("light");
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("light");
    expect(readMode()).toBe("light");
  });

  it("stores the mode under the key index.html reads", () => {
    expect(STORAGE_KEY).toBe("accountable-theme");
  });

  it("turns transitions off until a frame has been drawn in the new colors", async () => {
    setMode("dark");
    expect(root.hasAttribute("data-switching")).toBe(true);
    await frame();
    expect(root.hasAttribute("data-switching")).toBe(true);
    await frame();
    expect(root.hasAttribute("data-switching")).toBe(false);
  });
});
