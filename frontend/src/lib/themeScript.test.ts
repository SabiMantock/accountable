// @vitest-environment jsdom
// The inline script in index.html, which picks the mode before the app's code loads (MODE-2, MODE-3).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

// The path is passed in, so Vite doesn't turn it into a URL on the dev server.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../../index.html");
const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** data-theme after the script runs, with `stored` under accountable-theme and the device's setting. */
function run(stored: string | null, device: "light" | "dark"): string | null {
  localStorage.clear();
  if (stored !== null) localStorage.setItem("accountable-theme", stored);
  document.documentElement.removeAttribute("data-theme");
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: query === DARK_QUERY && device === "dark",
  }));
  new Function(script)();
  return document.documentElement.getAttribute("data-theme");
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("index.html's theme script", () => {
  it("comes before the stylesheets and the app's code", () => {
    expect(script).toContain("accountable-theme");
    const at = html.indexOf(script);
    expect(at).toBeLessThan(html.indexOf('href="/src/styles/tokens.css"'));
    expect(at).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
  });

  it("sets dark mode for Dark, whatever the device says", () => {
    expect(run("dark", "light")).toBe("dark");
    expect(run("dark", "dark")).toBe("dark");
  });

  it("keeps light mode for Light, whatever the device says", () => {
    expect(run("light", "dark")).toBeNull();
    expect(run("light", "light")).toBeNull();
  });

  it("follows the device for System, for nothing stored and for any other value", () => {
    for (const stored of ["system", null, "sepia", ""]) {
      expect(run(stored, "dark"), String(stored)).toBe("dark");
      expect(run(stored, "light"), String(stored)).toBeNull();
    }
  });
});
