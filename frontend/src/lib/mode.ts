// Light, Dark or System (MODE). The mode is data-theme on <html>, which tokens.css follows,
// color-scheme included.

export type Theme = "light" | "dark" | "system";

/** Where the choice is kept. The inline script in index.html reads the same key. */
export const STORAGE_KEY = "accountable-theme";

const DEVICE_DARK = "(prefers-color-scheme: dark)";

/** The stored choice. Nothing stored, or any other value, means System (MODE-2). */
export function readTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

const nextFrame = (run: () => void) => requestAnimationFrame(() => requestAnimationFrame(run));

/** Draws the page in the theme's colors, all in one step. */
function show(theme: Theme) {
  const root = document.documentElement;
  const dark = theme === "dark" || (theme === "system" && matchMedia(DEVICE_DARK).matches);
  if (dark === (root.getAttribute("data-theme") === "dark")) return;
  // Transitions stay off until a frame has been drawn in the new colors, so nothing fades.
  root.setAttribute("data-switching", "");
  if (dark) root.setAttribute("data-theme", "dark");
  else root.removeAttribute("data-theme");
  nextFrame(() => root.removeAttribute("data-switching"));
}

/** Switches every color at once (MODE-1) and remembers the choice (MODE-3). */
export function setTheme(theme: Theme) {
  localStorage.setItem(STORAGE_KEY, theme);
  show(theme);
}

/** While System is chosen, switches as soon as the device does (MODE-2). Returns a way to stop. */
export function followDevice(): () => void {
  const media = matchMedia(DEVICE_DARK);
  const change = () => {
    if (readTheme() === "system") show("system");
  };
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}
