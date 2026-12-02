# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

- **The toggle** is a 32px icon button on the right of the top bar, beside "New deal", in the existing icon button style. It shows a moon in light mode and a sun in dark mode, and its name and tooltip say "Switch to dark mode" or "Switch to light mode".
- **The colors** follow the brand skill as written: the page is `#04232E`, panels and cards are pure black `#000000`, and the main text is Sea Mist. Panels sit darker than the page, the other way round from light mode.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
4. A new end-to-end test switches to dark mode, then visits every page and opens a dialog, a card menu and a message, and runs axe on each.
5. A unit test checks each dark mode text color against the background it sits on, to the contrast rules in spec.md.
