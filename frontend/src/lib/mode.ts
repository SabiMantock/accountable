// Light and dark mode (MODE). The mode is data-theme on <html>, which tokens.css follows.

export type Mode = "light" | "dark";

/** Where the choice is kept. The inline script in index.html reads the same key. */
export const STORAGE_KEY = "accountable-theme";

export function readMode(): Mode {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

const nextFrame = (run: () => void) => requestAnimationFrame(() => requestAnimationFrame(run));

/** Switches every color at once (MODE-1) and remembers the choice (MODE-3). */
export function setMode(mode: Mode) {
  const root = document.documentElement;
  // Transitions stay off until a frame has been drawn in the new colors, so nothing fades.
  root.setAttribute("data-switching", "");
  if (mode === "dark") root.setAttribute("data-theme", "dark");
  else root.removeAttribute("data-theme");
  localStorage.setItem(STORAGE_KEY, mode);
  nextFrame(() => root.removeAttribute("data-switching"));
}
