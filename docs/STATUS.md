# Status

The MVP in `docs/plan.md` is built: all ten phases, with every test in the plan's Proof section written and passing.

## Running Accountable

### Install the two prerequisites, once

Accountable needs **Node.js 24 or later** and **uv**. Everything else installs itself on the first run, which needs the internet once; after that it works offline.

| | Node.js 24+ | uv |
|---|---|---|
| Mac | Download the LTS installer from https://nodejs.org, or `brew install node` | `curl -LsSf https://astral.sh/uv/install.sh \| sh`, or `brew install uv` |
| Linux | The LTS from https://nodejs.org, or your package manager if it has 24+ (`node --version` to check) | `curl -LsSf https://astral.sh/uv/install.sh \| sh` |
| Windows | Download the LTS installer from https://nodejs.org | In PowerShell: `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 \| iex"` |

Open a new terminal afterwards, so both are on the path.

### Commands, from the repo root

| Command | What it does |
|---|---|
| `npm run dev` | Installs what's missing, starts the backend and the frontend, and opens the dashboard in Chrome (or the default browser). Ctrl+C stops both. The first run takes a minute or two |
| `npm run seed` | Replaces all the data with fresh sample data. Asks you to type `yes` first |
| `npm run clear` | Deletes all the data, to start empty. Asks you to type `yes` first |
| `npm test` | Runs Vitest, pytest and Playwright in turn (about 2 minutes), all three even if one fails, then prints a summary and exits 1 if any test failed. Uses its own database and ports, so it's safe while `npm run dev` is running. Needs Google Chrome installed |

The data lives in `data/accountable.db`, created and filled with sample data the first time the backend starts.

## Done

- **Plan:** `docs/intent.md` updated with the answers from the intent interview (delete rules, required fields, close dates, the pipeline's Won and Lost columns, contact timelines, stage probabilities, scale, a start-empty command, date format, keyboard access).
- **Design, part 1:** `docs/spec.md` written: requirements with IDs, the architecture, data model, API, screens, visual design (brand colors with AA-safe shades), sample data and testing, plus a list of concerns.

- **Design, part 2:** three mockups of the dashboard and pipeline in `docs/mockups/` (A: sidebar, B: top bar, C: Midnight), each with a screenshot of both screens taken with Playwright in Chrome.

- **Design, part 3:** chose B's top bar and dashboard with A's pipeline board. Built them together as `docs/mockups/d-chosen.html`, with screenshots, and updated `docs/spec.md` to match (the frame, dashboard layout, stepped funnel, follow-ups, pipeline lanes and cards, and colors).

- **Design, part 4:** mockup D confirmed as the chosen design, and every concern in Part 3 of `docs/spec.md` marked as decided.

- **Build, part 1:** `docs/plan.md` written: the files that change, ten phases of work, the risks and what to do about each, and the unit and end-to-end tests that prove it. A traceability table at the end maps all 79 spec IDs to their phase and tests, with a one-line command to check none is missing. The code structure was then revised: the backend grouped by business area (`backend/crm/`, one module per resource), and the frontend by feature (`src/features/`, with generic pieces in `src/ui/`).

- **Build, phase 1 (skeleton, commands, test harness):** root `package.json` with `frontend/` as a workspace, `pyproject.toml` with uv, a Vite + React placeholder page, the backend's settings, database, all six tables and the stage table, `GET /api/health` and `GET /api/stages`, `scripts/dev.mjs`, and a smoke test in Vitest, pytest and Playwright. `npm test` passes while `npm run dev` is running, and leaves `data/accountable.db` alone.
  - Differences from the plan: Playwright starts its web servers before `globalSetup`, so the previous run's test database is deleted by `e2e/serve-backend.mjs` just before uvicorn starts, instead of by `e2e/global-setup.ts`. Starlette's TestClient now wants `httpx2`, so that replaces `httpx`. Vite 8 already answers a proxy error with 502, so `vite.config.ts` needs no handler of its own.

- **Build, phase 2 (backend records and deletes):** the DATA field rules in `backend/fields.py` with one plain message per field on a 422, create, read, edit and delete for organizations, contacts, deals and activities, the list counts and names the tables need, new deals at the top of their column, the activity follow-up rules, and the `delete-impact` counts. Short optional text fields (email, phone, job title, industry) are limited to 200 characters and websites to 2,000; the spec doesn't give a limit for these.

- **Build, phase 3 (deal rules and timelines):** `save_deal` in `backend/crm/stages.py` applies STAGE-2 to STAGE-7 for create, edit and `/move` alike; `/move` places a card at an index, clamped, renumbering both columns in one transaction; the deal and contact timelines, newest first, with "Became a customer" above the stage change that caused it.

- **Build, phase 4 (dashboard data, sample data, commands):** `GET /api/dashboard` with every DASH figure, using the plan's definitions for upcoming follow-ups, the funnel and the chart months; `backend/sample_data.py` with the spec's exact counts from a fixed seed, dated from today (checked for six different "todays", including the 1st of a month and 1 Jan); a new database file is seeded on startup and an existing one is left alone; `npm run seed` and `npm run clear` ask for `yes` and work while the app is running; the test-only reset route. On the large set every endpoint answers in about 5 ms.

- **Build, phase 5 (frontend foundations):** tokens and global styles, bundled fonts and the favicon; the frame (skip link, top bar with the five sections and "New deal"); every route with its page title, as stubs; `lib/api.ts` turning failures into "server down", "not found" and field errors; a query client that refreshes every cached query after any successful change; the logic and its Vitest tests (`format`, `deleteMessages`, `table`, `stages`, `followUps`, `api`); the `ui/` components; and the e2e tests for the frame and the server-down message, with axe passing on every page.

- **Build, phase 6 (tables and forms):** `DataTable` on TanStack Table 9 (search, sortable headings with `aria-sort`, empty values last both ways, 25 rows a page, the paging line, empty and no-results states, Edit and Delete named for their record); the Organizations, Contacts (status filter in `?status=`, counts following the search) and Deals tables; the three forms in 520-pixel dialogs with the backend's rules and messages, focus on the first error and 422s mapped onto fields; the deal form's stage autofill, live expected revenue and contact picker; deletes with the counted message; "added" toasts with a link. Bugs the tests caught and fixed: a `labelId` prop leaking onto inputs; edits sending nothing, because React Hook Form only tracks `dirtyFields` when render reads it; and Escape in an open picker closing the whole form.

- **Build, phase 7 (record pages and timelines):** the organization page (facts, notes, website in a new tab, contacts and deals side by side with the open count and value, "New contact" and "New deal" with the organization filled in); the contact page (organization link, mailto and tel links, their deals, their timeline); the deal page (every DEAL-1 fact, Late badge, the six-stage control applying STAGE-2); the timeline with its three kinds of entry, "Deal: …" links on contact timelines, follow-up chips with a Done checkbox in the alert style when overdue; the log form and editing in place; deletes from a record page going back to its table; NotFound for missing records. Bugs the tests caught and fixed: a delete from a record page did nothing, because the delete hook treated the page's `null` record as "nothing to delete"; and `/organizations/abc` sent a request for `NaN`.

- **Build, phase 8 (pipeline):** the board from the deals list, lane headings with count, total and expected revenue, cards as in the mockup; the card menu ("Move to" and "Open deal"); dragging with the mouse (into the middle of a lane, within a lane, onto an empty lane); dragging with the keyboard, worked out from lane and place rather than screen position, with each step spoken; the instant update with `applyMove`, put back with a message if the save fails; "Add deal to …" in each lane; the open totals and the bar of open value by stage; lanes that fill the window and scroll on their own, and a board that scrolls sideways below 1440 pixels. `applyMove` and `/move` run the same nine cases from `backend/tests/move_cases.json`.
  - Fixes found along the way: the above/below decision for a mouse drop was made only when the pointer entered a card, so it now runs on every pointer move; after a drop the board keeps showing the new place until the cache has it, which stops a one-frame flicker and keeps keyboard focus on the moved card; muted text on the lane grey was 4.48:1, under AA, so lanes use a slightly darker shade (`--ink-muted-on-lane`, 5.17:1), a token the spec's color table doesn't list.

- **Build, phase 9 (dashboard):** the headline panel (greeting, today's date, the four figures, the revenue line chart with its 12-month total and the highest and latest months labelled); the won and lost bar chart, labelling every other month when narrow; the stepped funnel in HTML and CSS with each value past its bar; follow-ups grouped with date blocks and "Mark done"; recent activity in two columns of five; each chart as a figure with a name, a one-line summary and a table for screen readers; an empty state in every panel. The dashboard is fetched again each time it's opened.

- **Build, phase 10 (hardening and sign-off):** the remaining end-to-end tests: keyboard-only journeys, accessibility (axe on every route with sample and empty data and with each dialog and menu open, named icon buttons, `aria-sort`, reduced motion), dates and money formats, the seed and clear commands against a running app, speed on the large set, and the startup test that runs `scripts/dev.mjs`, stops it with Ctrl+C and starts it again. Totals: 67 Vitest, 184 pytest and 95 Playwright tests, with three full Playwright runs in a row passing.
  - Bugs found and fixed: dialogs opened from code (all of ours) dropped focus to the page when they closed, because Radix returns focus to a `Trigger` they don't have; they now give it back to what opened them. Form dialogs start in their first field, not on Close. The calendar's day buttons were named "Sunday, November 1st, 2026", which doesn't contain the visible "1" (WCAG 2.5.3) or use the app's date format; they now read "Sunday, 1 Nov 2026". Its weekday headings and the picker's "None" option were under AA contrast. A move on a 300-card board took about 290 ms to show, because new sensor option objects on each render made all 300 cards re-render; it now takes about 70–120 ms.
  - Test reliability: per-test Playwright traces are off. Twice, a full run failed inside Playwright while saving a trace (ENOENT on its own trace file), never in the app; I couldn't reproduce it with the folder watched, so this works around it rather than fixing a confirmed cause. Turning traces off made the runs faster, which exposed three races in the tests themselves (reading lanes before the board loaded, typing before a picker's list arrived, pressing an arrow before dnd-kit was listening); each now waits the way a person would.
- **Check by hand (criterion 9), 15 Nov 2026:**
  1. A fresh clone of `mvp`, with no `node_modules`, `.venv` or `data/`: `npm run dev` installed the npm packages, Python 3.12 and the backend's packages, created and seeded `data/accountable.db`, and opened the browser on the dashboard. Ctrl+C stopped both servers.
  2. Used it as a salesperson would: added an organization (toast with its link, live search); added a deal from the top bar, where choosing Won filled 100% and today and picking Elena Novak filled Halden Freight; dragged a card into the middle of another lane with the mouse (expected revenue rose by the right $9,000); moved a card with the keyboard only (each step announced, focus kept on the card); Elena Novak became a customer with a "Became a customer" entry. The e2e suite covers the rest of every section and action, mouse and keyboard.
  3. Compared the dashboard and pipeline at 1440 × 900 with `d-chosen-dashboard.png` and `d-chosen-pipeline.png`. They match closely. Fixed along the way: the bar chart's axis ran to 4 where the mockup stops at 3. Left as it is: the highlighted item in the card menu has a focus ring where the mockup shows only a light background, so keyboard users can see it.
  4. Chrome's console stayed empty apart from Vite's and React's development notices, except during step 5.
  5. Stopped the backend with the app open: the page showed "Accountable's server isn't responding. Check that `npm run dev` is still running, then try again." After starting it again, Try again brought the data back. The one console error in the session was that refused connection.
  6. `npm run seed` and `npm run clear`: answering anything but `yes` printed "Cancelled. Nothing was changed."; `yes` replaced or cleared the data, and the browser showed it after a refresh.
- **`npm test` runs every suite, 15 Nov 2026:** it used to chain the suites with `&&`, so a failing Vitest test stopped the run before pytest and Playwright (checked: exit 1, the other two never started). `scripts/test.mjs` now runs all three in turn whatever happens, prints a PASS/FAIL line for each, and exits 1 if any failed. Checked with one deliberately failing test in each suite: all three ran, all three showed FAIL, exit 1. A test left with `.only` now fails the run (`--allowOnly=false` for Vitest, `--forbid-only` for Playwright), where before the other tests were quietly skipped. AGENTS.md has a Testing section. Totals unchanged: 67 Vitest, 184 pytest, 95 Playwright, all passing.
- **Match with mockup D, 15 Nov 2026:** compared the dashboard and pipeline at 1440 × 900 in Chrome with `d-chosen.html`, measuring the position, size, font and color of the same text and chart parts on both, then fixed every difference found. Each one now measures the same as the mockup.
  - Top bar: the wordmark had a fixed 180-pixel width, so the nav sat 22 pixels right of the mockup's. It now takes its natural width. The right padding is 12 pixels, as in the mockup, not 10.
  - Dashboard: the "Overdue" heading in follow-ups was grey, not raspberry, because `.fuGroup`'s color came later in the stylesheet than `.alertText`'s. It now has its own class. The group headings had the headings' 1.25 line height, so the list crept up 10 pixels; they now have 1.5. The "Mark done" checkbox is 2 pixels lower, level with the mockup's. The 12-month total had a 1.5 line height, which pushed the line chart 4 pixels down.
  - Charts: Recharts' `Area` applies a default 0.6 fill opacity on top of the fill's own 0.16, so the area under the line was too pale. Chart margins put the line chart's plot 4 pixels right and 6 pixels short, and the bar chart's baseline 4 pixels high. The y-axis labels now sit where the mockup puts them, through a small `ValueTick`.
  - Pipeline: each card was 2 pixels taller, from the money row's line height. The figures above the bar were spaced 3 pixels wider, because of the text space after each number. The title had the headings' line height. The lanes now stop 24 pixels above the window's bottom, the page margin, not 20. The card menu sits 6 pixels below its button and hangs 60 pixels past the card's right edge, as in the mockup, and keeps 24 pixels from the window's edge on the last lane.
  - Left as they are: the follow-up checkbox is 20 pixels, the app's size everywhere, against the mockup's 18. Lost's dot in the card menu has the slate ring the lane heading uses, since Sea Mist alone barely shows on white. Lane text uses `--ink-muted-on-lane`, as before. Figures and times differ a little because the sample data isn't the mockup's hand-written data, and the greeting follows the time of day.
  - `npm test` failed once during the work: the startup test runs the app on ports 8200 and 5373, which the comparison copy of the app was using. With that copy stopped, all three suites passed.

## Differences from the spec and plan, for review

- `--ink-muted-on-lane` (`#4A6670`), a token the spec's color table doesn't have, for muted text on the lane grey.
- Short optional text fields have a 200-character limit and websites 2,000; the spec gives no limit.
- `httpx2` replaces `httpx` in the dev dependencies, and `e2e/serve-backend.mjs` replaces `e2e/global-setup.ts` (both explained under phase 1).
- Playwright traces are off by default (see phase 10). `npx playwright test --trace on` records them when needed.
- `npm install` prints a warning that `fsevents` has install scripts not covered by `allowScripts`. It's harmless: an optional macOS file-watching package that the app doesn't need.

## Next

- **Test stage** of the course. Optional, from the plan's risks: run the end-to-end tests in parallel, with a database and servers per worker.
