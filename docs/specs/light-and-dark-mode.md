# Light and dark mode

The theme choice, Light, Dark or System, how it's remembered, and how the app switches. The summary and the index of area files are in `docs/spec.md`.

See also `visual-design.md` for each color's light and dark value, and `users.md` for the menu the choice is in.

## Requirements

### Light and dark mode (MODE)

- **MODE-1** The menu under the person's initials (USER-5) has a Theme choice of Light, Dark or System. Choosing one switches the whole app at once, without reloading, so the search, filter, table page and scroll position stay as they were. There's no mode button in the top bar.
- **MODE-2** System follows the device's light or dark setting, and switches as soon as the device does, while Accountable is open. A browser where nobody has chosen yet starts on System.
- **MODE-3** The choice is remembered in the browser. It's still there after a refresh, in a new tab, after the app restarts and after signing out and in again. Each page, the sign-in screen included, opens straight in the right mode, without showing the other one first. The choice belongs to the browser, not the person, so two people signing in on the same browser share it. `npm run seed` and `npm run clear` don't change it.
- **MODE-4** Everything follows the mode: every screen, the sign-in and name screens included, and every panel, table, form, dialog, menu, search result, calendar, tooltip, message, badge and chart, and the parts Chrome draws itself, such as scrollbars.
- **MODE-5** Light mode keeps the colors it had before dark mode was added, apart from the muted text on the pipeline's lanes (`--ink-muted-on-lane`), which is one shade darker so it meets A11Y-3 on a lane tinted under a dragged card.

## Design

### Light and dark mode

- **The choice** is the Theme group in the menu (`users.md`): three radio items, Light, Dark and System, with the chosen one ticked.
- **How it switches**: `tokens.css` holds the light values on `:root` and the dark values under `:root[data-theme="dark"]`. The app sets `data-theme` on the `<html>` element: `dark` for Dark, nothing for Light, and for System whichever `matchMedia("(prefers-color-scheme: dark)")` says, following its changes while System is chosen. `color-scheme` follows `data-theme`, so Chrome draws its own parts, such as scrollbars, in the same mode. Colors change in one step, with no transition.
- **How it's remembered**: in the browser's `localStorage`, under `accountable-theme`, as `light`, `dark` or `system`. Nothing stored, or any other value, means System, so a Light or Dark stored before System existed is kept. A small script in `index.html` reads it, asks `matchMedia` for System, and sets `data-theme` before the page is drawn. `index.html` links `tokens.css` and `global.css` itself rather than leaving them to the app's code, so the first frame Chrome draws is already in the right mode and a dark page never shows white first (MODE-3). The built app's `index.html` does the same, so the sign-in screen opens in the right mode too.
- **Charts**: the charts give Recharts references to the tokens, such as `var(--slate)`, rather than color values, so they change with the mode without drawing again.
- Dark mode has the same layout, sizes, fonts and shapes as light mode. Only the colors change.

## Decisions and limits

18. **Panels darker than the page.** The brand puts black panels on a `#04232E` page, the other way round from light mode. Things that float, such as dialogs, menus and the calendar, can't be black too, since they'd merge with the panels under them and a shadow barely shows on a dark page. So they sit on `--raised`, which is Midnight in dark mode and white in light mode.
19. **Tokens split by job.** In light mode `--ink` did three jobs: main text, text on bright fills, and dark fills such as the current section. In dark mode those need three different colors, so they're three tokens: `--ink`, `--midnight` and `--inverse`. In the same way, `--cerulean-strong` and `--raspberry-strong` were both text and fills, and the text now uses `--cerulean-text` and `--raspberry-text`. Every light value is the same as before, so light mode doesn't change (MODE-5). The one exception is `--ink-muted-on-lane`, one shade darker (`#49656F`, was `#4A6670`), since it fell just under 4.5:1 on a lane tinted under a dragged card.
20. **Remembered in the browser, not with the person.** The mode has to be known before the page is drawn, so it doesn't flash, and that includes the sign-in screen, before anyone has signed in. So it stays in the browser rather than moving to each person's settings, and nothing on the server needs it. Another browser, or one with its storage cleared, starts on System.
21. **System by default.** A browser follows the device's setting until someone picks Light or Dark, which is what most people expect of an app they haven't set up. The choice moved from a button in the top bar into the menu, since three choices don't fit one toggle.
22. **Tooltips and messages stay Midnight.** They're already dark panels with Sea Mist text in light mode, which suits dark mode too, so they're the same in both.
