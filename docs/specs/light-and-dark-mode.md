# Light and dark mode

The toggle between light mode and dark mode, how the choice is remembered, and how the app switches. The summary and the index of area files are in `docs/spec.md`.

See also `visual-design.md` for each color's light and dark value.

## Requirements

### Light and dark mode (MODE)

- **MODE-1** Every page has a toggle in the top bar, just left of "New deal", that switches between light mode and dark mode. It's an icon button showing a moon in light mode and a sun in dark mode, and its name and tooltip say "Switch to dark mode" or "Switch to light mode". The whole app switches at once, without reloading, so the search, filter, table page and scroll position stay as they were.
- **MODE-2** Light mode is the default: Accountable opens in light mode until the toggle is used. It doesn't follow the computer's own light or dark setting.
- **MODE-3** The choice is remembered in the browser. It's still there after a refresh, in a new tab and after the app restarts, and each page opens straight in the chosen mode, without showing the other one first. `npm run seed` and `npm run clear` don't change it.
- **MODE-4** Everything follows the mode: every screen, panel, table, form, dialog, menu, calendar, tooltip, message, badge and chart, and the parts Chrome draws itself, such as scrollbars.
- **MODE-5** Light mode looks exactly as it did before dark mode was added, apart from the toggle and the muted text on the pipeline's lanes (`--ink-muted-on-lane`), which is one shade darker so it meets A11Y-3 on a lane tinted under a dragged card.

## Design

### Light and dark mode

- **The toggle** sits in the top bar, between the sections and "New deal". It's a 32px icon button in the usual icon button style, with Lucide's `Moon` in light mode and `Sun` in dark mode, and its name and tooltip say which mode it switches to (MODE-1).
- **How it switches**: `tokens.css` holds the light values on `:root` and the dark values under `:root[data-theme="dark"]`. The toggle sets `data-theme` on the `<html>` element, and `color-scheme` follows it, so Chrome draws its own parts, such as scrollbars, in the same mode. Colors change in one step, with no transition.
- **How it's remembered**: in the browser's `localStorage`, under `accountable-theme`, as `light` or `dark`. A small script in `index.html` reads it and sets `data-theme` before the page is drawn, and `index.html` links `tokens.css` and `global.css` itself rather than leaving them to the app's code, so the first frame Chrome draws is already in the chosen mode and a dark page never shows white first (MODE-3). Any other value means light mode.
- **Charts**: the charts give Recharts references to the tokens, such as `var(--slate)`, rather than color values, so they change with the mode without drawing again.
- Dark mode has the same layout, sizes, fonts and shapes as light mode. Only the colors change.

## Decisions and limits

18. **Panels darker than the page.** The brand puts black panels on a `#04232E` page, the other way round from light mode. Things that float, such as dialogs, menus and the calendar, can't be black too, since they'd merge with the panels under them and a shadow barely shows on a dark page. So they sit on `--raised`, which is Midnight in dark mode and white in light mode.
19. **Tokens split by job.** In light mode `--ink` did three jobs: main text, text on bright fills, and dark fills such as the current section. In dark mode those need three different colors, so they're three tokens: `--ink`, `--midnight` and `--inverse`. In the same way, `--cerulean-strong` and `--raspberry-strong` were both text and fills, and the text now uses `--cerulean-text` and `--raspberry-text`. Every light value is the same as before, so light mode doesn't change (MODE-5). The one exception is `--ink-muted-on-lane`, one shade darker (`#49656F`, was `#4A6670`), since it fell just under 4.5:1 on a lane tinted under a dragged card.
20. **Remembered in the browser, not the database.** The mode is a display setting, it has to be known before the page is drawn so it doesn't flash, and nothing on the server needs it. So another browser, or one with its storage cleared, starts in light mode. Once there's sign-in, it could move to each person's settings.
21. **No following the computer's setting.** Accountable ignores `prefers-color-scheme`, so light mode stays the default whatever the computer is set to. A third choice, "Same as the computer", could be added later.
22. **Tooltips and messages stay Midnight.** They're already dark panels with Sea Mist text in light mode, which suits dark mode too, so they're the same in both.
