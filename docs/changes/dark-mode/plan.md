# Plan: dark mode

How to build the dark mode in `intent.md`, as `docs/spec.md` describes it: the MODE requirements, the Colors tables with a light and a dark column, "Light and dark mode" under Visual design, and decisions 18 to 22. No new dependencies: Lucide already has the `Moon` and `Sun` icons.

## Files that change

### New files

| File | What it holds |
|---|---|
| `frontend/src/lib/mode.ts` | `type Mode = "light" \| "dark"`, `readMode()` (from `data-theme` on `<html>`) and `setMode(mode)`: sets or removes `data-theme`, stores the mode in `localStorage` under `accountable-theme`, and turns transitions off for one frame so colors change in one step |
| `frontend/src/lib/mode.test.ts` | Unit tests for `mode.ts` |
| `frontend/src/ui/ModeToggle.tsx` | The toggle: an `IconButton` with `Moon` or `Sun`, labelled "Switch to dark mode" or "Switch to light mode" (MODE-1). It's always the same button, so focus stays on it after a click |
| `frontend/src/ui/ModeToggle.test.tsx` | Unit tests for the toggle |
| `frontend/src/styles/tokens.test.ts` | The token test: tokens match the spec, contrast in both modes, no colors outside `tokens.css` |
| `e2e/mode.spec.ts` | End-to-end tests for the toggle, remembering, no flash, light mode unchanged, and the dark-mode axe sweep |
| `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` | The screenshots for success criterion 3 |

### Changed files

| File | Change |
|---|---|
| `frontend/index.html` | A small inline script before the app's script: if `localStorage` holds `dark` under `accountable-theme`, set `data-theme="dark"` on `<html>` (MODE-3) |
| `frontend/src/styles/tokens.css` | The new tokens on `:root`, with light values equal to what they replace (table below), and every dark value under `:root[data-theme="dark"]`, with `color-scheme` set in each |
| `frontend/src/styles/global.css` | `color-scheme` moves to `tokens.css`. Links use `--cerulean-text`, the focus ring `--focus`, and the skip link `--inverse` and `--on-inverse`. A rule turns transitions off while `data-switching` is on `<html>` |
| `frontend/src/ui/TopBar.tsx`, `TopBar.module.css` | The toggle before "New deal", in a group with an 8px gap. The current section uses `--inverse` and `--on-inverse`, and its focus ring `--focus` |
| `frontend/src/ui/Layout.test.tsx` | The toggle sits in the top bar, just before "New deal" |
| `frontend/src/ui/Button.module.css` | Primary text `--midnight`. Secondary `--sea-mist-tint` with `--ink`. Danger text `--on-strong`. Danger icon hover `--raspberry-tint` with `--raspberry-text`. Tooltip `--midnight` with `--sea-mist` |
| `frontend/src/ui/Badge.module.css` | Late and Overdue text `--on-strong` |
| `frontend/src/ui/Checkbox.module.css` | Ticked: `--sea-green-strong` with an `--on-strong` tick. The outline on an overdue chip `--on-strong` |
| `frontend/src/ui/Combobox.module.css` | The list on `--raised` |
| `frontend/src/ui/DateField.module.css` | The calendar on `--raised`. The chosen day's text `--on-strong` |
| `frontend/src/ui/Dialog.module.css` | The dimming `--overlay`. The dialog on `--raised` |
| `frontend/src/ui/Field.module.css` | Focus `--focus`. An error's outline and text `--raspberry-text` |
| `frontend/src/ui/DataTable.module.css` | The search box's focus `--focus` |
| `frontend/src/ui/ConfirmDelete.module.css` | Warning text `--raspberry-text` |
| `frontend/src/ui/Toasts.module.css` | Background `--midnight`. The close button's hover is Sea Mist at 14% with `color-mix()`, in place of the `rgba()` |
| `frontend/src/features/activities/ActivityForm.module.css` | The chosen type `--inverse` with `--on-inverse`. Focus `--focus` |
| `frontend/src/features/activities/Timeline.module.css` | The stage-change icon `--midnight`. The overdue chip's text `--on-strong` |
| `frontend/src/features/contacts/ContactsPage.module.css` | The chosen filter `--inverse` with `--on-inverse`, and its count `--on-inverse-muted` |
| `frontend/src/features/dashboard/Dashboard.module.css` | Chart tooltip `--midnight`. Overdue text `--raspberry-text`. Today's date block `--inverse` with `--on-inverse`. The overdue block's text `--on-strong`. The stage-change icon `--midnight` |
| `frontend/src/features/dashboard/RevenueChart.tsx`, `WonLostChart.tsx`, `ValueTick.tsx` | Every hex and `rgba()` becomes a token reference: `var(--ink)`, `var(--ink-muted)`, `var(--rule)`, `var(--sea-green-text)`, `var(--sea-green)`, `var(--slate)`, and `var(--panel)` for the ring around the dots. The area fill is `var(--sea-green)` at `fillOpacity` 0.16, and the bar chart's hover column `var(--ink)` at 0.04, which is what the `rgba()` values are today |
| `frontend/src/features/pipeline/CardMenu.module.css` | The menu on `--raised`. Focus `--focus` |
| `frontend/src/features/pipeline/DealCard.module.css` | Focus `--focus`. The name link `--cerulean-text`, the Late text `--raspberry-text`. The landing gap uses `color-mix()` of `--ink` at 7% and 12%. The lifted card `--shadow-lift` |
| `frontend/src/features/deals/stages.ts` | Lost's tint is `var(--sea-mist-tint)` |
| `docs/spec.md` | Already updated for this change |
| `docs/STATUS.md` | What was built, at the end |

### New tokens and what they replace

Each new token's light value is the value it replaces, so light mode doesn't change (MODE-5).

| New token | Light value | Replaces |
|---|---|---|
| `--raised` | `#FFFFFF` | `--panel` on dialogs, menus, the calendar and picker lists |
| `--midnight` | `#073B4C` | `--ink` as text on bright fills, and as the background of tooltips and messages |
| `--inverse`, `--on-inverse` | `#073B4C`, `#FFFFFF` | `--ink` and `#fff` on the current section, chosen filter and type, today's date and the skip link |
| `--on-inverse-muted` | `#CDD8DB` | `--sea-mist` on the chosen filter's count |
| `--on-strong` | `#FFFFFF` | `#fff` on the strong fills |
| `--focus` | `#118AB2` | `--cerulean` as the focus ring |
| `--cerulean-text`, `--raspberry-text` | `#0F7698`, `#D91342` | `--cerulean-strong` and `--raspberry-strong` wherever they're text |
| `--sea-green-strong` | `#037D5D` | `--sea-green-text` as the ticked checkbox's fill |
| `--sea-mist-tint` | `#CDD8DB` | `--sea-mist` on secondary buttons and Lost badges |
| `--overlay` | `rgba(7, 59, 76, 0.36)` | The dialog's dimming |
| `--shadow-lift` | Today's lifted-card shadow | The lifted card's two `rgba()` shadows |

## Order of work

Each phase ends with `npm run check:quick` passing.

### Phase 0: light-mode baseline

Before changing anything, take light-mode screenshots at 1440 by 900 of every route, with the sample data: the dashboard, the three tables, one record of each kind, the pipeline and the not-found page. Also take them with a form dialog, the calendar, the delete dialog and the card menu open. Use a throwaway Playwright spec that uses `toHaveScreenshot` and is never committed, masking the greeting, which changes with the time of day. The sample data is the same all day, so phases 0 and 2 have to be run on the same day.

### Phase 1: tokens

1. Add the new tokens to `tokens.css` with the light values from the table above, and the whole dark set under `:root[data-theme="dark"]`. Move `color-scheme` there from `global.css`.
2. Write `tokens.test.ts`: the tokens match the spec's Colors tables in both columns, and every pair in the contrast list passes in both modes.

Nothing on screen changes yet.

### Phase 2: components use the right tokens

1. Change every file in the "Changed files" table except `index.html`, `TopBar.tsx` and the tests, file by file, as listed.
2. Add the third part of `tokens.test.ts`: no hex, `rgb()`, `rgba()` or `hsl()` color in `frontend/src` outside `tokens.css`, leaving out test files and `src/test/`.
3. Run the phase 0 spec again. Every screenshot must match pixel for pixel. A difference means a token's light value isn't what it replaced: fix the token, not the screenshot.
4. In the browser, set `data-theme="dark"` on `<html>` by hand and look at every page, dialog and menu. Fix anything still light, then run the phase 0 spec again.

### Phase 3: the switch

1. `lib/mode.ts` and its tests.
2. The inline script in `index.html`, with the same storage key as `mode.ts`.
3. `ModeToggle.tsx` and its tests, then the toggle in `TopBar.tsx`, and the check in `Layout.test.tsx`.
4. Run the phase 0 spec once more with the top bar masked. The rest of each page must still match. Check the top bar by eye: the wordmark and the sections are where they were.

### Phase 4: end-to-end tests

1. Write `e2e/mode.spec.ts` (see Proof).
2. Run `npm run test:e2e` and fix what it finds.

### Phase 5: screenshots, checks and status

1. With `npm run dev` and the sample data, take the four screenshots at 1440 by 900 and save them in `docs/changes/dark-mode/`.
2. Delete the phase 0 spec and its screenshots.
3. `npm run check` passes.
4. Update `docs/STATUS.md`.

## Risks

1. **Light mode changes by accident (MODE-5).** About 20 files swap tokens, and a swap whose new token has a different light value would change light mode. To prevent it, each new token's light value is the value it replaces, `tokens.test.ts` pins the light column to the spec, and the phase 0 screenshots must match after phases 2 and 3.
2. **A flash of light mode on load.** If the mode were set from React, a dark page would show light until the app's code ran. The inline script in `index.html` sets it first. An end-to-end test blocks the app's code and checks that the page is dark anyway.
3. **The switch animates.** Buttons, checkboxes and filters have color transitions, so flipping the tokens would fade them over 160ms. `setMode` sets `data-switching` on `<html>` for one frame, and a rule in `global.css` turns transitions off while it's there. A unit test and an end-to-end test check that nothing is moving straight after a switch.
4. **Recharts with `var()` colors.** The charts pass `var(--…)` as `fill` and `stroke`. Chrome accepts these in SVG attributes, and it's a common way to color Recharts. If some part of Recharts needs a real color value, for example to animate between colors, then fall back: read the token values with `getComputedStyle` in a small hook that redraws when the mode changes. The dark end-to-end test checks the charts' computed colors, so it would catch a part that didn't follow the mode.
5. **The contrast test finds a light pair that's under AA today.** The pairs list only covers pairs that are really used, at 4.5:1 for text and 3:1 for icons, field outlines and the focus ring. For example, the danger icon on its hover tint is 4.2:1, which passes as an icon. If a real light text pair fails, stop and ask, because fixing it would change light mode (MODE-5).
6. **axe misses some contrast.** axe can't measure text over see-through or mixed backgrounds, such as a lane tinted during a drag, and it skips the charts' drawing, which is hidden from screen readers. The token test covers those colors.
7. **Dark mode looks wrong in the browser.** The dark values come from a contrast script, not from a mockup. If something reads badly in phase 2, such as black panels on the teal page or the Midnight dialogs, raise it with the user before drifting from the brand.
8. **Tests leak the mode.** Playwright gives each test a fresh browser context, so each starts in light mode. In Vitest, jsdom's `localStorage` and `<html>` attributes carry over between tests in a file, so `mode.test.ts` and `ModeToggle.test.tsx` clear both after each test.
9. **The storage key is written twice,** in `index.html` and in `mode.ts`, since the inline script can't import. The end-to-end reload test fails if they differ.
10. **The token test reads `spec.md`.** If the Colors tables are reformatted, the test breaks. Its failure message names the token, so it's quick to fix.

## Proof

### Unit tests (Vitest)

`frontend/src/styles/tokens.test.ts`, in Node:

- Every color token in `tokens.css` has the light and dark values given in the spec's Colors tables. A brand color or strong fill with a single value has it in both modes.
- In both modes, every text color meets 4.5:1 against each background it's used on, and icons, field outlines and the focus ring meet 3:1. The pairs are listed in the test. Among them:
  - `--ink`, `--ink-muted` and the five text shades on `--panel`, `--page` and `--raised`
  - `--ink-muted-on-lane` on `--lane`
  - `--ink` on every tint and on `--sea-mist-tint`
  - `--on-inverse` and `--on-inverse-muted` on `--inverse`
  - `--midnight` on `--sea-green`
  - `--on-strong` on the three strong fills
  - `--sea-mist` on `--midnight`
  - `--raspberry-text` on `--raspberry-tint` (as an icon)
  - `--field-border` and `--focus` on `--panel` and `--raised`
- No source file in `frontend/src` except `tokens.css` writes a hex, `rgb()`, `rgba()` or `hsl()` color. Test files and `src/test/` are left out.

`frontend/src/lib/mode.test.ts`, in jsdom:

- With nothing set, `readMode()` is light. With `data-theme="dark"` on `<html>`, it's dark.
- `setMode("dark")` sets `data-theme="dark"` and stores `dark`. `setMode("light")` removes `data-theme` and stores `light`.
- `setMode` sets `data-switching` and removes it on the next frame.

`frontend/src/ui/ModeToggle.test.tsx`, in jsdom:

- In light mode the button is named "Switch to dark mode" and shows the moon. Clicking it switches to dark mode, stores `dark`, and the button is then named "Switch to light mode" and shows the sun.
- Starting in dark mode, it's named "Switch to light mode", and clicking it goes back to light.
- Focus stays on the button after a click, and Enter and Space work it.

`frontend/src/ui/Layout.test.tsx`, one more test:

- The top bar holds the toggle, and it comes just before "New deal".

The existing tests for the charts, badges, buttons, dialogs and the pipeline keep passing unchanged.

### End-to-end tests (Playwright)

`e2e/mode.spec.ts`:

1. **Light mode is the default, even when the computer is set to dark.** With the computer's color scheme emulated as dark, `/` has no `data-theme` and a `#F0F4F5` page, and the toggle is named "Switch to dark mode".
2. **The toggle switches everything at once and leaves the page as it was.** On `/contacts?status=lead` with "a" typed in the search, the toggle sets dark mode. The page is `#04232E`, panels are black, `color-scheme` is dark, nothing is animating, and the address and the search are unchanged. The button is now named "Switch to light mode", and works again from the keyboard.
3. **The choice is remembered.** After switching to dark mode, the page is still dark after a reload, in a new tab, and after the data is reset and the page reloaded. After switching back, it's light after a reload.
4. **A dark page is dark before the app's code runs.** With `dark` stored and the request for `/src/main.tsx` blocked, `/` still has `data-theme="dark"` and a `#04232E` page. The blocked request's console error is allowed.
5. **Light mode keeps its colors.** In light mode, the computed colors are today's values for:
   - the page, a panel and the main text
   - the current section in the top bar
   - the primary and secondary buttons
   - a link, a stage badge and a Late badge
   - the focus ring, and a dialog's background
6. **Dark mode reaches the charts, dialogs and messages.** In dark mode:
   - the revenue chart's grid lines are `#1A2E35` and its line is `#06D6A0`
   - the won and lost bars are Sea Green and slate
   - a form dialog and the card menu are Midnight
   - the message after adding an organization is Midnight with Sea Mist text
7. **axe passes in dark mode everywhere.** With dark stored before the first page loads, axe passes on:
   - every route (`/`, the three tables with one record of each, `/contacts?status=customer`, `/pipeline` and `/nowhere`)
   - every route again with no data
   - a form dialog with the organization list open, and a deal form with the calendar open
   - a delete dialog and the card menu
   - an activity being edited in place
   - a tooltip, and the message after a save

The existing end-to-end tests keep passing in light mode, including the axe checks in `a11y.spec.ts` and `frame.spec.ts`.

### Requirements to proof

| ID | Phase | Proof |
|---|---|---|
| MODE-1 | 3, 4 | `ModeToggle.test.tsx`; `Layout.test.tsx`; `mode.spec.ts` test 2 |
| MODE-2 | 3, 4 | `mode.test.ts` (light with nothing set); `mode.spec.ts` test 1 |
| MODE-3 | 3, 4 | `mode.test.ts` (stores the mode); `mode.spec.ts` tests 3 and 4 |
| MODE-4 | 1, 2, 4 | `tokens.test.ts` (dark values, no colors outside the tokens); `mode.spec.ts` tests 2, 6 and 7 |
| MODE-5 | 0, 2, 3 | `tokens.test.ts` (light values match the spec); `mode.spec.ts` test 5; the phase 0 screenshots matching after phases 2 and 3 |
| UI-1 | 1 to 4 | As MODE-4 and MODE-5 |
| A11Y-3 | 1, 4 | `tokens.test.ts` (contrast pairs in both modes); `mode.spec.ts` test 7; the existing light-mode axe checks |
