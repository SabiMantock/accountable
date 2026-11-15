// Radix gives focus back to a dialog's Trigger when it closes. Ours are opened by
// code, with no Trigger, so they remember what had focus and give it back (A11Y-4).
// If that element has gone, such as the Delete button of a deleted row, focus goes
// to the page's main region instead of being lost.

export function rememberOpener(): () => void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  return () => {
    const target = opener && opener.isConnected ? opener : document.getElementById("main");
    target?.focus();
  };
}
