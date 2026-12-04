// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { followDevice, readTheme, setTheme, STORAGE_KEY } from "./mode";

// The path is passed in, so Vite doesn't turn it into the stylesheet's URL on the dev server.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const tokens = read("../styles/tokens.css");
const root = document.documentElement;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const theme = () => root.getAttribute("data-theme");

/** A stand-in for matchMedia's dark query, whose setting the test changes. */
function device(dark: boolean) {
  const listeners = new Set<() => void>();
  const state = { dark };
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    get matches() {
      return query === "(prefers-color-scheme: dark)" && state.dark;
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return {
    set(next: boolean) {
      state.dark = next;
      listeners.forEach((listener) => listener());
    },
    listening: () => listeners.size,
  };
}

// jsdom keeps <html>'s attributes and localStorage between the tests in a file.
afterEach(() => {
  root.removeAttribute("data-theme");
  root.removeAttribute("data-switching");
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("readTheme", () => {
  it("is System with nothing stored, or with anything but light or dark (MODE-2)", () => {
    expect(readTheme()).toBe("system");
    for (const stored of ["system", "sepia", "", "Dark"]) {
      localStorage.setItem(STORAGE_KEY, stored);
      expect(readTheme(), stored).toBe("system");
    }
  });

  it("is Light or Dark as stored, so a choice from before System is kept", () => {
    localStorage.setItem(STORAGE_KEY, "light");
    expect(readTheme()).toBe("light");
    localStorage.setItem(STORAGE_KEY, "dark");
    expect(readTheme()).toBe("dark");
  });
});

describe("setTheme", () => {
  it("stores Light, Dark and System under the key index.html reads (MODE-3)", () => {
    device(false);
    expect(STORAGE_KEY).toBe("accountable-theme");
    for (const choice of ["dark", "light", "system"] as const) {
      setTheme(choice);
      expect(localStorage.getItem(STORAGE_KEY)).toBe(choice);
      expect(readTheme()).toBe(choice);
    }
  });

  it("sets data-theme to match: dark for Dark, nothing for Light, the device's for System", () => {
    device(true);
    setTheme("dark");
    expect(theme()).toBe("dark");
    setTheme("light");
    expect(theme()).toBeNull();
    setTheme("system");
    expect(theme()).toBe("dark");
  });

  it("turns transitions off until a frame has been drawn in the new colors", async () => {
    device(false);
    setTheme("dark");
    expect(root.hasAttribute("data-switching")).toBe(true);
    await frame();
    expect(root.hasAttribute("data-switching")).toBe(true);
    await frame();
    expect(root.hasAttribute("data-switching")).toBe(false);
  });
});

describe("followDevice", () => {
  it("follows the device while System is chosen, and stops once Light is picked (MODE-2)", () => {
    const phone = device(false);
    const stop = followDevice();
    expect(theme()).toBeNull();
    phone.set(true);
    expect(theme()).toBe("dark");
    phone.set(false);
    expect(theme()).toBeNull();

    setTheme("light");
    phone.set(true);
    expect(theme()).toBeNull();
    setTheme("system");
    expect(theme()).toBe("dark");

    stop();
    expect(phone.listening()).toBe(0);
  });

  it("follows it with nothing stored, as a new browser starts", () => {
    const phone = device(false);
    const stop = followDevice();
    phone.set(true);
    expect(theme()).toBe("dark");
    stop();
  });

  it("leaves Dark alone when the device turns light", () => {
    const phone = device(true);
    const stop = followDevice();
    setTheme("dark");
    phone.set(false);
    expect(theme()).toBe("dark");
    stop();
  });
});

describe("color-scheme", () => {
  it("follows data-theme in tokens.css, so Chrome draws its own parts in the same mode (MODE-4)", () => {
    expect(tokens).toMatch(/^:root \{[^}]*color-scheme: light;/m);
    expect(tokens).toMatch(/^:root\[data-theme="dark"\] \{[^}]*color-scheme: dark;/m);
  });
});
