// Radix gives focus back to a dialog's Trigger when it closes. Ours are opened by
// code, with no Trigger, so they remember what had focus and give it back (A11Y-4).
// If that element has gone, such as the Delete button of a deleted row, focus goes
// to the page's main region instead of being lost.

let givingBack = false;

/** Focuses `target` for a dialog or menu that has closed. Its tooltip stays shut (A11Y-4). */
export function giveFocusBack(target: HTMLElement | null) {
  givingBack = true;
  target?.focus();
  givingBack = false;
}

/** True while giveFocusBack is moving focus, which happens at once, within its call. */
export function isFocusGivenBack(): boolean {
  return givingBack;
}

export function rememberOpener(): () => void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  return () => giveFocusBack(opener && opener.isConnected ? opener : document.getElementById("main"));
}
