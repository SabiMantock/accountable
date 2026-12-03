// The color tokens against docs/specs/visual-design.md: the values in both modes, the contrast of every
// text color on the backgrounds it's used on, and no colors anywhere else (A11Y-3, MODE-4, MODE-5).
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

type Tokens = Record<string, string>;

function declarations(block: string): Tokens {
  const tokens: Tokens = {};
  for (const [, name, value] of block.matchAll(/(--[\w-]+):\s*([^;]+);/g)) tokens[name] = value.trim().toLowerCase();
  return tokens;
}

function modes(css: string): { light: Tokens; dark: Tokens } {
  const light = css.match(/^:root \{([^}]*)\}/m);
  const dark = css.match(/^:root\[data-theme="dark"\] \{([^}]*)\}/m);
  if (!light || !dark) throw new Error('tokens.css needs a :root block and a :root[data-theme="dark"] block');
  const lightTokens = declarations(light[1]);
  return { light: lightTokens, dark: { ...lightTokens, ...declarations(dark[1]) } };
}

/** The Colors tables in the spec: each token's light and dark value. One value means both. */
function specColors(spec: string): Record<string, { light: string; dark: string }> {
  const section = spec.slice(spec.indexOf("### Colors"), spec.indexOf("### Shapes and components"));
  const colors: Record<string, { light: string; dark: string }> = {};
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    const token = cells[1]?.match(/^`(--[\w-]+)`$/)?.[1];
    if (!token) continue;
    const hex = (cell = "") => cell.match(/`(#[0-9A-Fa-f]{6})`/)?.[1].toLowerCase();
    const light = hex(cells[2]);
    if (!light) throw new Error(`No value for ${token} in the spec's Colors tables`);
    colors[token] = { light, dark: hex(cells[3]) ?? light };
  }
  return colors;
}

const { light, dark } = modes(read("./tokens.css"));
const spec = specColors(read("../../../docs/specs/visual-design.md"));
const isHex = (value: string) => /^#[0-9a-f]{6}$/.test(value);

describe("the color tokens match the spec", () => {
  it("finds the spec's Colors tables", () => {
    expect(Object.keys(spec).length).toBeGreaterThan(30);
  });

  it.each(Object.keys(spec))("%s has the spec's light and dark values", (token) => {
    expect({ light: light[token], dark: dark[token] }).toEqual(spec[token]);
  });

  it("has no color token the spec doesn't list", () => {
    const unlisted = Object.keys(light).filter((token) => isHex(light[token]) && !(token in spec));
    expect(unlisted).toEqual([]);
  });

  it("dims the page behind a dialog with Midnight at 36% in light mode and black at 60% in dark", () => {
    expect([light["--overlay"], dark["--overlay"]]).toEqual(["rgba(7, 59, 76, 0.36)", "rgba(0, 0, 0, 0.6)"]);
  });

  it("tells Chrome which mode it's in, for the parts it draws itself", () => {
    const css = read("./tokens.css");
    expect(css).toMatch(/^:root \{\s*color-scheme: light;/m);
    expect(css).toMatch(/^:root\[data-theme="dark"\] \{\s*color-scheme: dark;/m);
  });
});

// WCAG 2.1 relative luminance and contrast ratio.
type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** color-mix(in srgb, a share%, b), rounded as Chrome rounds it. */
const mix = (a: Rgb, b: Rgb, share: number): Rgb => a.map((c, i) => Math.round(c * share + b[i] * (1 - share))) as Rgb;

const TEXT = 4.5;
/** Icons, field outlines and the focus ring. */
const NON_TEXT = 3;

const SURFACES = ["--panel", "--page", "--raised"];
const TEXT_COLORS = [
  "--ink",
  "--ink-muted",
  "--sea-green-text",
  "--marigold-text",
  "--coral-text",
  "--cerulean-text",
  "--raspberry-text",
];
const TINTS = ["--sea-green-tint", "--marigold-tint", "--coral-tint", "--cerulean-tint", "--raspberry-tint"];
const STRONG = ["--sea-green-strong", "--cerulean-strong", "--raspberry-strong"];
const STAGE_TINTS = [...TINTS, "--sea-mist-tint"];

type Pair = { fg: string; bg: string; min: number };
const pair = (fg: string, bg: string, min = TEXT): Pair => ({ fg, bg, min });

const PAIRS: Pair[] = [
  ...TEXT_COLORS.flatMap((fg) => SURFACES.map((bg) => pair(fg, bg))),
  pair("--ink", "--lane"),
  pair("--ink-muted-on-lane", "--lane"),
  ...[...TINTS, "--sea-mist-tint"].map((bg) => pair("--ink", bg)),
  pair("--on-inverse", "--inverse"),
  pair("--on-inverse-muted", "--inverse"),
  pair("--midnight", "--sea-green"),
  pair("--midnight", "--sea-mist"),
  ...STRONG.map((bg) => pair("--on-strong", bg)),
  // Tooltips and messages: Sea Mist text, a Sea Green link and a Sea Green focus ring.
  pair("--sea-mist", "--midnight"),
  pair("--sea-green", "--midnight"),
  // The danger icon button on its hover tint.
  pair("--raspberry-text", "--raspberry-tint", NON_TEXT),
  ...["--field-border", "--focus"].flatMap((fg) => ["--panel", "--raised"].map((bg) => pair(fg, bg, NON_TEXT))),
  pair("--focus", "--page", NON_TEXT),
];

describe.each([
  ["light", light],
  ["dark", dark],
])("in %s mode", (_mode, tokens) => {
  it.each(PAIRS.map((p) => [p.fg, p.bg, p.min] as const))("%s on %s is at least %s:1", (fg, bg, min) => {
    expect(isHex(tokens[fg]) && isHex(tokens[bg]), `${fg} and ${bg} are colors`).toBe(true);
    expect(contrast(rgb(tokens[fg]), rgb(tokens[bg]))).toBeGreaterThanOrEqual(min);
  });

  // A lane under a dragged card is 70% of its stage's tint on the lane grey (Lane.module.css),
  // which axe can't measure.
  it.each(STAGE_TINTS)("lane text stays readable on a lane tinted with %s", (tint) => {
    const lane = mix(rgb(tokens[tint]), rgb(tokens["--lane"]), 0.7);
    expect(contrast(rgb(tokens["--ink"]), lane)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(rgb(tokens["--ink-muted-on-lane"]), lane)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe("colors live only in tokens.css", () => {
  const src = new URL("../", import.meta.url);
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter(
    (file) =>
      /\.(css|tsx?)$/.test(file) &&
      !/\.test\.tsx?$/.test(file) &&
      !file.startsWith("test/") &&
      file !== "styles/tokens.css",
  );
  const COLOR = /(?<![\w&-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?)\(/gi;

  it("finds the source files", () => {
    expect(files).toContain("features/dashboard/RevenueChart.tsx");
    expect(files).toContain("ui/Button.module.css");
  });

  it("no other source file writes a hex, rgb() or hsl() color", () => {
    const found = files.flatMap((file) =>
      [...readFileSync(new URL(file, src), "utf8").matchAll(COLOR)].map((m) => `${file}: ${m[0]}`),
    );
    expect(found).toEqual([]);
  });
});
