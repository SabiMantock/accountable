# Status

The MVP in `docs/changes/mvp/plan.md` is built: all ten phases, with every test in the plan's Proof section written and passing.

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
| `npm run check` | Runs every check in turn: Prettier, ESLint, ruff, tsc, ty, gitleaks and `npm test` (about 3 minutes), then prints a summary and exits 1 if any failed. Needs gitleaks, below |
| `npm run check:quick` | The same checks without the end-to-end tests |
| `npm run format` | Formats the frontend (Prettier) and the backend (ruff) |
| `npm start` | Builds the frontend and runs the built app at http://127.0.0.1:8080 against Supabase, the way Render runs it. Needs `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env` (`docs/specs/deployment.md`) |

`npm run check` also needs **gitleaks**: `brew install gitleaks` on a Mac, `winget install gitleaks` on Windows, or a release from https://github.com/gitleaks/gitleaks/releases.

The data lives in `data/accountable.db`, created and filled with sample data the first time the backend starts. `npm run dev` opens on a sign-in screen with one button, "Sign in as local user": local mode has no password.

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

## Review against `docs/REVIEW.md`, 15 Nov 2026

The branch reviewed against `main`: bugs, security, and a match with `spec.md` and `plan.md`. `npm test` passed before the review (67 Vitest, 184 pytest, 95 Playwright). Found:

1. **Important. The deal edit form could save a different close date or probability from the one it showed.** After a change of stage, a field set back to the deal's saved value wasn't sent, since the form sends only changed fields and React Hook Form counts a field set back to its starting value as unchanged. The backend then applied the new stage's default. Reproduced in Chrome: a Negotiation deal closing 10 Nov, edited to Won with 10 Nov picked again, saved as 15 Nov (today). The same happened to a hand-set probability typed back in, and to a close date cleared after choosing Won. Breaks STAGE-2 and STAGE-3. Plan risk 9 assumed the result would be "right either way".
2. **Bug. A card dragged off the board and let go still moved** to the last lane it passed over, because the drop ignored whether the pointer was over a lane. A pass over Won could make a contact a customer, which doesn't undo. Found by reading the code.
3. **Bug. Two writes that overlapped failed with "database is locked" (a 500) instead of waiting.** Each request's transaction started deferred, and every write route reads before it writes, so SQLite's busy timeout (plan risk 10) didn't apply. Proven with the app's own engine. Unlikely for one person, since each write holds the database for milliseconds.
4. **Security. The backend didn't check the `Host` header**, so a web page using DNS rebinding could read and change every record. A request sent with `Host: attacker.example:8000` got all 36 contacts. Cross-site form posts were already refused (FastAPI only reads JSON bodies sent as `application/json`), and Vite checks `Host` itself.
5. **Nit.** `skipRefresh` in `frontend/src/lib/queryClient.ts` was declared as mutation metadata but never set or read.
6. **Nit.** The "Differences from the spec and plan" list below didn't mention the Testing section added to `AGENTS.md` or `scripts/test.mjs` replacing the plan's `&&` chain.
7. **Nit (UI-5).** A server error on the Organization or Main contact picker, or a date field, couldn't take focus, because those fields didn't pass React Hook Form's `ref` on. When it was the first error, focus went nowhere.

Found while testing the fixes:

8. **Bug. A save was committed after its reply was sent**, since FastAPI runs a `yield` dependency's cleanup after the response by default. The frontend refetches as soon as a save answers, so that refetch could read the data from before the save. Proven with a test that looks at the database as the reply goes out: the new record wasn't there yet. It surfaced as an end-to-end flake: after the test reset loaded the large data set, the speed test read the previous data's deals and then opened one that no longer existed.

### Fixed, 15 Nov 2026

Each fix has a test that failed before it and passes after it.

1. `dealEdit` in `frontend/src/features/deals/stages.ts`: after a change of stage, an edit sends the probability and close date the form shows, along with the fields that changed. Vitest covers it, and so does `deals.spec.ts` ("set back to the saved ones"), which repeats the Chrome case and fails without the fix.
2. The board is a drop area of its own (`BoardArea` in `PipelinePage.tsx`). Let go off the board, the card goes back and nothing is saved; let go between lanes, it stays where it was last shown. A keyboard drop is unchanged. `pipeline.spec.ts` ("every way a mouse drag can end") drags a Proposal card over Won and lets go over the page heading.
3. `get_conn` starts a request that can change data with `BEGIN IMMEDIATE`, so it waits for a write already under way, up to the 5-second busy timeout. GET requests still start a plain `BEGIN` and never wait. `test_transactions.py` covers both.
4. The backend answers only `127.0.0.1` and `localhost` (`TrustedHostMiddleware` in `backend/main.py`), and any other `Host` gets a 400. `test_meta.py` covers it, and the pytest clients now call the app as `127.0.0.1` (`local_client` in `backend/tests/helpers.py`).
5. `skipRefresh` removed.
6. Both added to the list below.
7. `Combobox` and `DateField` take React Hook Form's `ref`, and every form passes it. `deals.spec.ts` deletes the chosen organization while the form is open, saves, and checks that focus lands on the picker.
8. Every route takes its connection through `Conn` in `backend/db.py`, which is `get_conn` with `scope="function"`, so a save is committed before its reply. `test_transactions.py` covers it.

`npm test` after the fixes: 70 Vitest, 188 pytest and 98 Playwright tests, all passing.

Two earlier full runs with the same code failed in the end-to-end suite, each in a different way. In one, an edit dialog in `deals.spec.ts` ("edit sends only what changed") closed by itself before Save was clicked. In the other, Chrome stalled for minutes on a click in the stage control test and on a page load in the dialogs-and-menus accessibility test. Each test passes on its own, and the edit test passed 15 times in a row. I ruled out a closing dialog's late focus return, since Radix keeps a modal dialog open when focus leaves it. I found no cause in the app, so these failures are unexplained, not fixed. If either comes back, run it with `--trace on` to see what happened. (Explained later: the Mac was asleep during both runs. See the second review below.)

Restart `npm run dev` to pick up the backend changes. A running backend keeps the old code until it restarts.

### Tests widened to each finding's kind, 15 Nov 2026

Each finding now has tests for every place it could happen, not only the one where it was found. I checked that each new test fails when the fix it guards is taken out, then put the fix back.

- **Every route that changes data** is listed once in `WRITES` (`backend/tests/helpers.py`), and `test_every_write_is_listed` fails if a new route is missing from it. For every route on that list:
  - The change is in the database when the reply goes out (finding 8). Without `scope="function"`, all 13 fail.
  - A body another site can send without a CORS preflight (text/plain, form data, or no type) is refused, and nothing changes (finding 4).
  - Every route refuses a foreign `Host`, the test reset route included, and no route approves another site's CORS preflight. `test_security.py` covers these. Taking out the host check, letting FastAPI read non-JSON bodies, and allowing CORS for everyone each make it fail.
- **Saves at the same time** (finding 3), in `test_transactions.py` and `test_cli.py`:
  - 12 moves into one column at once all land, and the positions run 0 to 11.
  - 25 saves of every kind at once all succeed.
  - `npm run seed` waits for a save in progress.
  - Edits made while a seed runs wait for it, instead of failing with a 500.
  - Without `BEGIN IMMEDIATE`, these fail. The seed test runs the edit route because it reads before it writes; a create didn't catch the bug.
  - `test_every_route_that_uses_the_database_commits_before_replying` also checks that every route that changes data has a transaction.
- **What an edit form shows is what's saved** (finding 1), in every edit form (`e2e/edits.spec.ts`). Each case changes some values and sets some back, then saves and opens the form again. For deals:
  - a stage chosen and then put back;
  - Lost with the filled-in close date cleared;
  - a hand-set probability kept when only the name changes (STAGE-4);
  - Won back to an open stage keeping its close date (STAGE-5);
  - an organization filled in from the contact and then set back to None.

  The organization, contact and activity forms each get one such case. With the deal fix taken out, the Lost case fails.
- **Every way a mouse drag can end** (finding 2), in `pipeline.spec.ts`. A drop off the board, Escape, and a drop on the card itself each leave the board as it was and send no move. A drop in the gap between two lanes lands where the board showed the card. Without the board as a drop area, the gap case fails.
- **A server error lands on its field** (nit 7), for every field the backend can refuse, in every form: 21 fields across the organization, contact, deal and activity forms (`e2e/form-errors.spec.ts`). The message shows under the field, the field is described by it for screen readers, and the field takes focus. An error with no field of its own shows at the top of the form. Vitest covers `showServerErrors`.
- **Dead code and unused imports** (nit 5):
  - A Vitest test type-checks the frontend and the end-to-end tests with `tsc` (`frontend/src/typecheck.test.ts`). Before this, nothing in `npm test` checked types, so it also catches the unused imports, variables and parameters `tsconfig.json` rules out. The end-to-end tests have their own `e2e/tsconfig.json` for it.
  - `test_code_and_docs.py` fails on an unused import in any backend module, using Python's own `ast`.
- **Docs drift** (nit 6): `test_code_and_docs.py` runs the plan's traceability check, so every spec ID has a row in `plan.md`.
- **The servers as they run**: `e2e/hosts.spec.ts` checks that Vite refuses a foreign `Host` for pages and for the API behind its proxy, and so does the backend.

Bugs the wider tests found, all fixed:

- **The activity form lost a server error on its type.** The message was set but never shown. It now shows under the Type choices, which are described by it, and the first one takes focus.
- **A server error on an activity's time showed only at the top of the form.** It now shows under When and focuses the time. `showServerErrors` can now map a backend field to a form field of another name.
- **Unused imports:** `create_app` in `backend/tests/test_cli.py` and `createDeal` in `e2e/dashboard.spec.ts`. In `e2e/speed.spec.ts`, a value was typed as `{}` where it held timings.

Not done: adding `ruff` as a dev dependency, a linter for the whole backend, was blocked by a permission check, so the dependencies are unchanged. The `ast` check covers unused imports only.

`npm test` afterwards: 78 Vitest, 238 pytest and 133 Playwright tests, all passing, up from 70, 188 and 98.

## Second review against `docs/REVIEW.md`, 15 Nov 2026

The branch reviewed again, with the fixes and tests above in it. The eight earlier findings are all fixed and tested. Found:

1. **Important. Off the board, the pipeline showed the card landing where it wouldn't land.** It came in with the fix for finding 2: letting go off the board puts the card back, but while the pointer was off the board, the last lane it passed over kept the card's gap and stayed tinted. The spec says "a gap opens where it will land. The lane under it is tinted". Reproduced in Chrome: a Proposal card dragged over Won and then up to the page heading left Qualified tinted with a gap open, and Escape put the card back in Proposal. The cause: `onDragMove` in `PipelinePage.tsx` did nothing when the pointer was over nothing, so the board kept showing the last lane. The "let go off the board" test only looked at the board after letting go.
2. **Nit.** A server error on an activity's type showed under the Type choices and described them, but didn't mark them invalid (`aria-invalid`), as every other field with an error is.
3. **Nit. The end-to-end failures listed above as unexplained were the Mac going to sleep.** The review's first `npm test` run failed one test, which hung for 2.9 minutes. The Mac's power log (`pmset -g log`) shows it asleep on battery from about 14:00 to 14:12, in the middle of that run. pytest counted 9.9 seconds of its own time but took 562 seconds on the clock. The two earlier failed runs match too: the Mac woke at 13:16 just before the first one reported, and slept through part of the second, a 14-minute run, waking at 13:28 and 13:33. Run again with the Mac kept awake (`caffeinate -i`), every suite passed.

### Fixed, 15 Nov 2026 (second review)

1. While the pointer is off the board, the board shows the card back in its own place, and no lane is tinted (`onDragMove` and `offBoard` in `PipelinePage.tsx`). Between lanes it still stays where it was last shown. In `pipeline.spec.ts`, "let go off the board" now checks the board while the pointer is over the page heading, and a new test drags off the board and back onto Won, then lets go and checks the move is saved. Both failed before the fix.
2. The Type choices are a radio group (`role="radiogroup"` on their fieldset), so a server error marks them invalid as a whole. `form-errors.spec.ts` now checks that every one of the 21 fields is marked invalid and described by its message, type included. Before, it skipped both checks for the type. Only the type failed before the fix.
3. `scripts/test.mjs` keeps a Mac awake with `caffeinate -i` until the run ends. Checked by hand: during a run, `pmset -g assertions` shows caffeinate "asserting on behalf of" the `npm test` process, and it stops when the run ends. A closed lid still sleeps.

`npm test` afterwards: 78 Vitest, 238 pytest and 134 Playwright tests, all passing.

## Third review against `docs/REVIEW.md`, 15 Nov 2026

The branch reviewed again, uncommitted changes included, with style nits left out. `npm test` passed before the review (78 Vitest, 238 pytest, 134 Playwright). At the time, the fixes from the first two reviews and their tests weren't committed. Found:

1. **Important. A card let go between two cards, or on a lane's heading, went to the bottom of the lane.** PIPE-4 says a card stays where it was dropped. The cause: when the pointer wasn't over a card, `onDragMove` in `PipelinePage.tsx` put the card at the end of the lane, whatever the pointer's height. That happened in the 8-pixel gap between two cards, on the heading and in the lane's padding. Reproduced in Chrome:
   - A Proposal card held between Won's 2nd and 3rd cards showed there. A 1-pixel move inside the same gap sent it to the bottom, and it was saved 14th of 14.
   - Let go on Won's heading, a card was saved 14th of 14 too.

   The drag tests always let go over a card or the middle of a lane, so they missed it.
2. **Bug, not blocking.** A record address with an id too big for SQLite, such as `/deals/99999999999999999999`, showed "Something went wrong on the server (500)" instead of "This deal doesn't exist" (UI-7). The backend answers 500 to any id or deal value above 2^63 − 1, the most SQLite holds. The forms can't send one, since `parseMoney` caps values.
3. **Nit (security).** `.mcp.json` runs `@playwright/mcp@latest`, so each new release runs without anyone looking at it first. It's development tooling, not the app.

### Fixed, 15 Nov 2026 (third review)

1. Where a card lands in a lane now follows the pointer's height: after every other card whose middle is above the pointer (`dropIndex` in `board.ts`, used by `onDragMove` in `PipelinePage.tsx`). In a gap, the card lands between the two cards. On the heading, it lands at the top, or above the first card in view when the lane is scrolled down. Over a card, it now goes by the pointer, as the gaps do, where before it went by the middle of the dragged card. Vitest covers `dropIndex`. Three new tests in `pipeline.spec.ts` let go in the gap between two of Won's cards, on Won's heading, and on the heading of Won scrolled down by three cards. The first two failed before the fix. The third fails when the "first card in view" part is taken out. The mouse-drag tests in `pipeline.spec.ts` passed 5 runs in a row, and the scrolled-lane test 3.
2. The cause, confirmed: SQLite's driver raises `OverflowError: Python int too large to convert to SQLite INTEGER`, and nothing caught it. Now nothing that size reaches the database:
   - Every route's id is a `RecordId` (`backend/fields.py`): a whole number from 1 to `MAX_INTEGER` (`backend/db.py`), the largest the database holds. `validation_errors` in `backend/main.py` answers an id outside that, or one that isn't a number, with a 404. So `/deals/99999999999999999999` shows "This deal doesn't exist" (UI-7). A 404 also replaces the 422 that `/api/organizations/abc` used to get.
   - A linked organization, contact or deal with an id outside that range is a record that doesn't exist (`could_be_an_id`), with the same message as a missing one, such as "Choose an organization from the list".
   - A deal's value is at most $9,007,199,254,740,991, the largest whole number a browser holds exactly. The form and the backend share the limit and say "Enter a value of $9,007,199,254,740,991 or less". The form used to refuse such values as "Enter a whole number of dollars".

   Tests that failed before the fix: `test_an_id_no_record_can_have_is_404_on_every_route` (all 17 routes with an id, each with an id too big, too small, 0 and `abc`), the too-big cases in `test_deals.py`, `test_contacts.py` and `test_activities.py`, the value cases in `forms.test.ts`, and `/deals/99999999999999999999` in `errors.spec.ts`.
3. `.mcp.json` runs `@playwright/mcp@0.0.85`, the version this computer was already using. `test_every_tool_the_coding_agent_runs_names_its_version` in `test_code_and_docs.py` fails on `@latest` or any other npx package without an exact version.

`npm test` afterwards: 83 Vitest, 242 pytest and 137 Playwright tests, all passing.

## Docs reorganized for future changes, 17 Nov 2026

On the `harness` branch.

- `docs/intent.md` and `docs/plan.md` moved to `docs/changes/mvp/`, unchanged. From now on each change has its own `docs/changes/<branch name>/` folder with its `intent.md` and `plan.md`.
- `docs/spec.md` rewritten to describe the whole product as it stands today. It takes in the intent's problem statement, what Accountable is, who uses it and what isn't in it yet. Everything that made the intent the authority is gone, including the table that mapped requirements to the intent's success criteria. It also describes what was built beyond the old spec: everything in the list below except the `fsevents` warning, plus the test-only reset route, the port and browser settings, Downshift and react-day-picker, the drop rules from the reviews, the funnel and follow-up group edge cases, the not-found cases and the testing setup. The spec's concerns are now "Decisions and limits". All 79 requirement IDs are kept, and none were added.
- `AGENTS.md`: read `docs/spec.md` first; read only the current change's folder; a change updates `docs/spec.md`.
- `docs/REVIEW.md`: a pass that flags code `docs/spec.md` doesn't describe, and "the change's plan.md" in place of "plan.md".
- Code: one test changed, at the user's choice. `test_every_spec_requirement_is_traced_in_a_plan` in `backend/tests/test_code_and_docs.py` opened `docs/plan.md` by a fixed path and failed after the move (FileNotFoundError). It now accepts an ID traced in any `docs/changes/*/plan.md`, so a later change's new IDs can be traced in its own plan. Checked that it still fails on an untraced ID.

## Code standards linked, 24 Nov 2026

On the `harness` branch.

- `AGENTS.md` points to `docs/STANDARDS.md`, and `docs/REVIEW.md` has a pass that checks each change against it. `docs/STANDARDS.md` is the user's own and wasn't changed.

`npm test` afterwards: 83 Vitest, 242 pytest and 137 Playwright tests, all passing.

## One command for every check, 24 Nov 2026

On the `harness` branch. `npm run check`, `npm run check:quick` and `npm run format` added; `docs/spec.md` (Checks) says what each runs. No rule is switched off, and there are no suppressions in the code (the old `noqa` and `type: ignore` comments are gone).

- **Formatting.** `frontend/` and `backend/` were formatted for the first time, with lines of up to 120 characters, the width closest to the code as it was.
- **TypeScript 6 beside 7.** typescript-eslint can't use TypeScript 7, so the repo root has 6 (`@typescript/typescript6`) for ESLint. The frontend still builds and type-checks with 7, and `typecheck.test.ts` now runs the frontend's own copy.
- **ESLint 10.** eslint-plugin-jsx-a11y declares support up to ESLint 9, which is out of support, so `package.json` overrides that one peer range. Its rules run on 10: planted problems are caught.
- **Complexity.** `load_sample` (20), `DealForm` (30), `ContactForm` (21) and the pipeline's `finish` (17) were split up. The sample data was compared row by row with the old loader's for five different "todays" and is the same.
- **Types.** PATCH models use `NOT_SENT` (`backend/fields.py`) as the default for a field that isn't sent. Rows are added with `add_row` (`backend/db.py`).
- **React.** `PipelinePage` no longer reads or writes refs while rendering, and `DataTable` no longer sets state in an effect.
- **Coverage.** The frontend had unit tests for its logic only: 17% of everything in `frontend/src`. Component tests (Testing Library and jsdom, in `frontend/src/test/`) bring it to 98% of statements and 97% of branches. The backend is at 94%.
- **One visible change.** A date's calendar inside a dialog opens with focus on the chosen day, or today, as it does on a page. It used to open on "Go to the Previous Month". This came with replacing react-day-picker's `autoFocus`, which the accessibility rules refuse.
- **Not covered by the checks.** `e2e/` and `scripts/` aren't formatted or linted, since the request was for the frontend and the backend. ESLint finds four `any`s in `e2e/api.ts` and one unused parameter in `e2e/contacts.spec.ts`. A Vitest test still type-checks `e2e/`.

Each check was proved to fail on a planted problem: formatting, a missing effect dependency, a missing `alt`, an `any`, complexity 16, a type error (both languages), coverage below 80%, a secret in an untracked file, and a committed `.env`.

Noticed while writing the tests and not fixed. Only the first is confirmed in Chrome:

1. After logging an activity, focus is lost to the page instead of moving to the description (`setFocus` straight after `reset` in `ActivityForm.tsx`).
2. In a picker, clearing the text and tabbing away may leave the box empty while the old choice stays, so a save keeps it (`Combobox.tsx`). Seen in jsdom; one try in Chrome showed the old choice in the box again.
3. After a failed keyboard or menu move on the board, focus is lost, and the announcer still says "Dropped".
4. Pressing a card's menu item and sliding more than 6 pixels starts a drag of the card.
5. Unused code: `locate` in `board.ts`, `sortRows` in `table.ts` (only its test uses it) and `TIME_PATTERN` in `TimeInput.tsx`.

`npm run check` afterwards: all nine checks pass, with 446 Vitest, 242 pytest and 137 Playwright tests.

## Hooks, 24 Nov 2026

On the `harness` branch. A lefthook pre-commit hook and two Claude Code hooks; `docs/spec.md` (Checks) says what each does. `package.json` allows lefthook's install script, which puts the git hook in place on `npm install`.

Tested:

- **Pre-commit:** real commits in a scratch clone. Badly formatted TypeScript and Python were committed formatted, in about 2 seconds, and a partly staged file kept its unstaged part out of the commit. An ESLint error, a ruff error, a type error in each language, deleting a file others import, a secret and a force-added `.env` were each refused. A failing test wasn't. A fresh `npm ci` installs the hook, and outside a git repo `npm ci` still succeeds.
- **Stop hook:** run directly with a clean copy (exit 0), three planted problems (exit 2, with each one's file and error) and `stop_hook_active` (exit 0). Then real `claude -p` sessions: one was blocked, fixed the formatting and stopped; one, told to change nothing, was blocked once and then stopped.
- **`.env` hook:** 72 calls, 47 that must be blocked and 25 that mustn't, all as they should be. Live, it blocked a Write and a Bash command in the session that added it, and a Bash command in a `claude -p` session.

## CI, 24 Nov 2026

On the `harness` branch. `.github/workflows/ci.yml` runs every check on each push; `docs/spec.md` (Checks) says how. Playwright had no HTML report to upload, so `playwright.config.ts` now writes one when `CI` is set.

Tested on a Mac, in scratch clones, with Node 26 and `CI=true`:

- `npm ci` and `npm run check`: all nine checks pass.
- A fake token committed and then removed fails the scan step.
- A planted failing end-to-end test exits 1 and leaves `playwright-report/`. Without `CI`, no report is written.
- gitleaks' Linux download matches the checksum in the workflow.

Not tested: the workflow on GitHub itself, which needs a push. The speed tests (`e2e/speed.spec.ts`, `test_speed.py`) have time limits that only a fast machine has been run against, so a slower runner may miss them.

## First CI run on GitHub, 1 Dec 2026

The first run (28 Nov) failed two end-to-end tests. Both are fixed:

- **`a11y.spec.ts`, dialogs and menus:** it expected Booking engine's delete message to count its activities, but Booking engine has only the random ones the sample spreads from today's date, and on 26 of 92 days checked (28 Nov among them) it gets none. The test now uses Depot cameras, which has a follow-up and a call in the sample on any day.
- **PERF-3, dropping a card:** the figures took 294 ms on GitHub's runner, against a 200 ms limit; about 70 ms on a Mac. A profile showed each move redrawing every card in both lanes involved, menus included, several times over. Now a card's contents are redrawn only when something it shows changes (not for a new position alone), a lane's cards are listed again only when they change, and `money()` reuses one formatter. With Chrome's CPU slowed 3x (GitHub's runner behaved like about 2.5x), a move went from about 360 ms to 125 ms.
- **A race in the keyboard tests, found on the way:** dnd-kit listens for the arrow keys only from a timer it sets at a pick-up, after the board has announced it. With the board faster, three tests in `pipeline-keyboard.spec.ts` pressed an arrow before that timer ran, and it was lost (9 runs in 10). They now wait for a timer of their own first (`arrowsListening` in `e2e/board.ts`): 50 runs in 50 pass. A person can't press an arrow that fast.

The second run (1 Dec) passed all of those, and failed one more test:

- **`frame.spec.ts`, the skip link:** it pressed Tab as soon as `goto` returned, but React draws the page after the load event `goto` waits for. With Chrome's CPU slowed 4x the link wasn't there yet in 10 runs out of 10, and focus stayed on the page body. The test now waits for the link first. It was the only test pressing a key straight after `goto`.

The third run (1 Dec) failed `startup.spec.ts`, at the `goto` after the restart (`net::ERR_ABORTED`):

- **Cause:** the page was still open on the app when the test stopped it, and Vite's client in that page polls for the server once a second and reloads the page as soon as it's back. When that reload came just after the test's own `goto`, it cut the `goto` off. Reproduced locally in 1 run of 40 with the restart's timing varied. The "connection reset" page in CI's report came after: the test's `finally` stopped the app while Vite's reload was loading.
- **Fix:** the test leaves the app (`about:blank`) before stopping it, so nothing polls during the restart. 40 runs of 40 pass with the timing varied, with no polling during the restart and one page request after it.

## Improving the harness, 2 Dec 2026

On the `harness` branch. `docs/IMPROVE.md` added: the steps for improving the harness after each change. `AGENTS.md` (Changes) says to follow it at Deploy, after the review fixes and before the merge.

## Differences from the spec and plan, for review

Since 17 Nov 2026, `docs/spec.md` describes each of these except the `fsevents` warning, so they're now differences from the MVP's plan only.

- `--ink-muted-on-lane`, a token the spec's color table didn't have at the time, for muted text on the lane grey. It was `#4A6670`; dark mode moved it to `#49656F`.
- Short optional text fields have a 200-character limit and websites 2,000; the spec gives no limit.
- A deal's value is at most $9,007,199,254,740,991, the largest whole number a browser holds exactly (third review, finding 2); the spec gives no limit.
- `httpx2` replaces `httpx` in the dev dependencies, and `e2e/serve-backend.mjs` replaces `e2e/global-setup.ts` (both explained under phase 1).
- Playwright traces are off by default (see phase 10). `npx playwright test --trace on` records them when needed.
- `AGENTS.md` has a Testing section, although the plan says `AGENTS.md` doesn't change during the build. `npm test` runs `scripts/test.mjs`, which runs all three suites even when one fails, where the plan chained them with `&&`. Both came from the "`npm test` runs every suite" work, and the spec's "fails if any of them fails" still holds. On a Mac, `scripts/test.mjs` also keeps the computer awake while it runs (second review, nit 3).
- The backend answers only requests addressed to `127.0.0.1` or `localhost` (review finding 4), and, in the built app on Render, its own host name (`RENDER_EXTERNAL_HOSTNAME`, added on `multi-user`).
- `npm install` prints a warning that `fsevents` has install scripts not covered by `allowScripts`. It's harmless: an optional macOS file-watching package that the app doesn't need.

## Next

- The rest of the Deploy steps in `docs/changes/multi-user/plan.md`: set up Supabase and the Render service, merge, then `npm start` against the team's data, and the checks under "Not checked yet" in its Build section below.

## Ideas for later

- Move the navigation from the top bar into a sidebar.
- Run the end-to-end tests in parallel, with a database and servers per worker (decision 17).
- Show an animation on the loading screens instead of the text.
- Center the loading screens on the page.

## Dark mode (branch `dark-mode`)

- **Intent:** `docs/changes/dark-mode/intent.md`, with the answers from the intent questions: the brand's dark surfaces as written, an icon button toggle, and a dark-mode axe sweep plus a token contrast test as proof.
- **Spec:** `docs/spec.md` describes the product with dark mode: the MODE requirements, a light and a dark value for every color token, the new tokens that split `--ink` and the strong shades by job, and decisions 18 to 22.
- **Plan:** `docs/changes/dark-mode/plan.md`: the files that change, six phases (a light-mode baseline, tokens, components, the switch, end-to-end tests, screenshots), ten risks, and the unit and end-to-end tests, with a table tracing MODE-1 to MODE-5, UI-1 and A11Y-3 to their proof.
- **Build, 2 Dec 2026:** all six phases done, with every test in the plan's Proof section written and passing.
  - `tokens.css` holds the light values on `:root` and the dark ones under `:root[data-theme="dark"]`, each with its `color-scheme`. Every component and chart uses tokens only. `lib/mode.ts` switches and stores the mode, an inline script in `index.html` sets it before the page is drawn, and `ModeToggle` sits in the top bar just before "New deal".
  - Tests: `tokens.test.ts` (every token against the spec's tables, contrast pairs in both modes including lanes tinted under a dragged card, and no colors outside `tokens.css`), `mode.test.ts`, `ModeToggle.test.tsx`, a top bar check in `Layout.test.tsx`, and 9 tests in `e2e/mode.spec.ts`. Each end-to-end test was checked to fail with its feature broken: no transition rule, no inline script, and a different storage key. Totals: 599 Vitest, 242 pytest and 146 Playwright tests. `npm run check` passes.
  - Light mode: 23 baseline screenshots (every route, the dialogs, calendar, card menu, tooltip, message, focus rings and a drag) match after phases 2 and 3, apart from three things. The lane text change below. The revenue chart's fill, one red level lighter on 648 pixels where it crosses two grid lines, because `rgba()` stored 16% as 41/255 and the token form keeps 0.16. And Chrome anti-aliasing a few icons and rounded corners slightly differently (at most 24/255, on up to 78 pixels a page) once the toggle's icon is in the top bar. An empty button there doesn't do it. The wordmark and the sections are where they were.
  - Screenshots: `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png` and `pipeline-dark.png` in `docs/changes/dark-mode/`, taken with `npm run dev` on spare ports and a scratch database, so `data/accountable.db` was left alone.
  - Differences from the plan:
    - `--ink-muted-on-lane` moved one shade, to `#49656F` in light mode and `#96ABB2` in dark mode, as agreed with the user. Muted text on the Lost lane tinted under a dragged card was 4.49:1 in light mode, already under AA before this change, and 4.41:1 in dark mode. Both are now above 4.5:1, and the spec's table says so.
    - `setMode` keeps `data-switching` for two animation frames, not one. Removed in the first frame's callback, it would go in the same style pass as the new colors, and the transitions would run.
    - The revenue chart's fill is `color-mix(in srgb, var(--sea-green) 16%, transparent)`, not `var(--sea-green)` at `fillOpacity` 0.16. Recharts passes the area's `fillOpacity` on to its dots, which made them nearly invisible.
    - The calendar's today color (`--rdp-today-color` in `DateField.module.css`) uses `--cerulean-text`. `--cerulean-strong` on the Midnight calendar would fail AA. That file wasn't in the plan's list.
    - The toggle group has `margin-left: -40px`, so the sections stay where they were. Without it they move 20 pixels left.
    - `index.html` links `tokens.css` and `global.css`, and `main.tsx` no longer imports them (see the review below).
- **Review, 3 Dec 2026** (`docs/REVIEW.md`): one Important finding and two small ones, all fixed.
  - **A white frame on loading a dark page (MODE-3).** In development the styles came only through `main.tsx`, so until its imports loaded the page had no background and Chrome drew its default white. Recorded with Chrome's screencast: on every reload of a dark page, one white frame of 15 to 55 ms between two dark ones (4 runs of 4). With the dark background inlined in the HTML as a control, none (3 of 3). The end-to-end test missed it because it added the stylesheets by hand after blocking `main.tsx`. Fix: `index.html` links `tokens.css` and `global.css`, so Chrome waits for them before drawing. The test no longer adds them, and it failed before the fix (`rgba(0, 0, 0, 0)` for `#04232E`) and passes after. With the fix, no white frame in 4 runs of 4. `vite build` still bundles both.
  - **The spec and the light-mode change.** MODE-5 and decision 19 now name the one light-mode change, `--ink-muted-on-lane`.
  - **The spec's folder list** now says `src/lib/` holds the light or dark mode.
- **Harness improved, 3 Dec 2026** (`docs/IMPROVE.md`). What went wrong on this change: the review's three findings above, one correction from the person (the lane token, during the build), and from the checks one Prettier fix and the Stop hook failing at the end of Design. Two mistakes had happened before:
  - **A test that passed with the bug in place**, because it did something other than what a person does. Here the MODE-3 test added the stylesheets by hand. In the MVP's three reviews, the drag tests only looked at the board after letting go, and only let go over a card or the middle of a lane. Each Important finding in all four reviews was found in Chrome with the tests passing. `AGENTS.md` (Testing) now says a test mustn't do by hand what the app should do, and should check what the person sees along the way and at the edges. `docs/REVIEW.md` (Bugs) now says to try each requirement in Chrome and look at how the new tests differ from real use. No check added: a tool could ban adding a stylesheet in a test, but not the mistake itself.
  - **A departure recorded in `STATUS.md` but not everywhere in the spec.** Here MODE-5, decision 19 and the folder list. In the MVP, the "Differences from the spec and plan" list. `AGENTS.md` (Changes) now says to update the spec in the same step and search it for every line the change makes untrue.
  - `docs/IMPROVE.md` now says where to find the person's corrections and the checks' failures (the session transcripts, as well as `STATUS.md` and git), to match mistakes by cause, and keeps a "Seen once" list so the next round can spot a repeat. The Stop hook failing at Design is its first entry.
  - Out of date: the MVP list above gave `--ink-muted-on-lane` as `#4A6670` and said the spec didn't have it.

## Subagents (branch `subagents`), 3 Dec 2026

Two Claude Code subagents in `.claude/agents/`, both on Sonnet. `docs/spec.md` (Folders, Checks and a new Subagents section) and `AGENTS.md` (Hooks) describe them.

- **reviewer** (`reviewer.md`): reviews a branch (the current one against `main` by default), a commit or a range against `docs/REVIEW.md`, and reports Important findings, at most five nits, the steps to try in Chrome and what it couldn't check. Tools: Read, Grep, Glob and Bash. A PreToolUse hook in its frontmatter runs `.claude/hooks/read-only-bash.mjs`, which reads each command the way a shell would and lets it through only if every part is on a list of commands that only read: `git` with its reading subcommands (`git branch`, `git tag` and `git stash` only list), `grep`, `rg`, `ls`, `find`, `cat`, `head`, `tail`, `wc`, `sort` and a few more. It refuses a redirect into a file, `$(...)`, backticks, subshells, a variable set in front of a command, the flags that make a reader write or run something (`find -delete` or `-exec`, `sort -o`, `rg --pre`, `git diff --output`, `git -c`), and any mention of `.env`.
- **ui-check** (`ui-check.md`): opens the running app (`http://127.0.0.1:5173` unless told otherwise) through the Playwright MCP server at 1280 by 800, screenshots each page in light and dark mode as `.playwright-mcp/ui-check-<page>-<mode>.png`, and reports what's broken, off-brand or different from the spec. Every route in the spec by default, or the pages it's asked for. The `brand` skill is preloaded. Tools: Read, Grep, Glob and the Playwright browser tools, without the tools to fill in forms, upload, drag or edit files. It's told not to save, delete or drag, since the app uses the real database, and to leave the browser in light mode.
- **Checked:**
  - The hook, given the same JSON on stdin that Claude Code sends: 34 commands a review needs went through (exit 0) and 68 that write, run something or read `.env` were blocked (exit 2), each with the right reason. Also run through the shell-expanded command in the frontmatter.
  - Both frontmatter blocks parse as YAML, with `hooks` in the same shape as `.claude/settings.json`. Claude Code 2.1.335's own schema accepts `tools`, `model`, `skills` and `hooks` in an agent file, and an agent whose `hooks` block is invalid isn't loaded at all.
- **Since run:** each once on this branch, then on `multi-user` the reviewer twice and ui-check four times. ui-check's run here saved its four screenshots at the repo root, and they were committed by accident with this change. Fixed on `multi-user` (its Harness improved section).
- **Difference from `docs/REVIEW.md`:** its Bugs pass asks for each requirement to be tried in Chrome, but the reviewer only reads, so it lists the steps under "Try in Chrome" for the main session to run.

## Quicker CI (branch `subagents`), 3 Dec 2026

`.github/workflows/ci.yml` now runs `npm run check:quick` instead of `npm run check`, so CI leaves out the end-to-end tests. On the last full run (dark-mode, 3 Dec) they took 5.6 of its 9 minutes. They now run only in `npm run check` on your own computer, so run it before each merge. `docs/spec.md` (Folders, Checks) and `AGENTS.md` (Checks) say so.

- **Taken out:** the step that uploaded the Playwright report, and the HTML reporter in `playwright.config.ts` that wrote that report only when `CI` was set. Nothing else in the workflow was there only for the end-to-end tests: gitleaks, Node, uv and `npm ci` are all still needed.
- **Checked:** the workflow parses, with seven steps ending in `npm run check:quick`. `CI=true npm run check:quick`, the command CI now runs, passes all nine checks. `npm run check` passes too, with 146 end-to-end tests, and leaves no `playwright-report/`.
- **Not checked yet:** a run on GitHub, which needs a push.
- Out of date: the "CI, 24 Nov 2026" section above says CI runs every check and that Playwright writes an HTML report on CI.

## Spec split by area (branch `multi-user`), 3 Dec 2026

`docs/spec.md` is now a short summary of the whole product with an index, and the detail is in one file per product area in `docs/specs/`. Nothing the spec says has changed, only where it lives.

- **The area files:** `organizations`, `contacts`, `deals`, `activities`, `pipeline`, `dashboard`, `records` (the field rules, tables, record pages, forms and deleting), `ui` (the frame, routes, wording and accessibility), `visual-design`, `light-and-dark-mode`, `architecture`, `data-and-api` and `testing`. Each has up to three parts, Requirements, Design and Decisions and limits, taken from the old Parts 1 to 3. Each requirement group sits whole in one file, except DATA, whose field tables went to each record's own file. Decisions keep their numbers, 1 to 22. The card order paragraph moved from the data model to `pipeline.md`.
- **Wording changed only where it pointed at the old layout:** the intro, "Part 1 says exactly how each one behaves", "Part 2 of this spec" in UI-1, "every rule in Part 1" under How it fits together, and "this spec" three times under Testing and Subagents. Each area file starts with a line on what it covers and which other files to see.
- **`AGENTS.md`:** read `docs/spec.md` first, then only the area files the change touches. A change keeps the area files it affects, and the index, up to date in the same change, and searches every area file for lines it makes untrue.
- **`docs/REVIEW.md`:** the two spec passes check the change against the area files it touches and that it updated them, and search every area file before flagging code the spec doesn't describe.
- **Also updated to match:** the reviewer and ui-check subagents, which pointed at "Part 1" and "Part 2" of the old file, and one line in `docs/IMPROVE.md`.
- **Code, agreed with the user:** two tests read `docs/spec.md` directly. `tokens.test.ts` now reads the Colors tables from `docs/specs/visual-design.md`, and `test_every_spec_requirement_is_traced_in_a_plan` reads `docs/spec.md` and every file in `docs/specs/`. Only the paths changed, plus the comment at the top of `tokens.css`.
- **Checked:** a script compared the old spec with the new files: every line of the old spec is in exactly one new file, apart from the headings and the cross-references above, and all 84 requirement IDs are there, each once. Each of the two tests fails when an area file is broken on purpose (an untraced STAGE-99 in `deals.md`, a wrong `--page` value in `visual-design.md`). `npm run check` passes all nine checks, with 146 end-to-end tests.
- **Not changed:** the comments in `docs/mockups/tokens.css` and `shared.js` still name `docs/spec.md`, since the mockups are a record.

## Design: the spec for sign-in, search and the user menu (branch `multi-user`), 3 Dec 2026

The spec now describes Accountable as it will be once `docs/changes/multi-user/intent.md` is built: a small team sharing one Accountable on Render, signed in through Supabase.

- **New area files:** `users.md` (AUTH and USER: the sign-in screen, the local sign-in, the name asked at the first sign-in, the menu under your initials, who added each record; decisions 24 to 27), `search.md` (SEARCH: the top bar's search box; decisions 28 and 29) and `deployment.md` (DEPLOY: Render, Supabase, `render.yaml`, migrations, `npm start`; decisions 32 to 35).
- **Changed:** MODE-1 and MODE-2 (the theme moves into the menu, with System as the default), MODE-3 to MODE-5, RUN-2 to RUN-6, new RUN-7 (local mode), STAGE-10 (today in the team's time zone, decision 23), UI-6 (a server-down message for the built app), A11Y-1, ORG-1, CON-2, DEAL-1, ACT-2, PERF-1 and PERF-2, new PERF-4 (unit tests under a second), the data model (`users`, `created_by`, `updated_by`, row level security), the API (`/api/config`, `/api/me`, `/api/search`, 401s), commands, settings, libraries, sample data and testing. Decisions 11, 14, 15, 20 and 21 rewritten, and 30, 31, 36 and 37 added.
- **Brand:** the initials button is Marigold with Midnight initials (7.46:1, computed). The sign-in screen's tagline is the second use of Instrument Serif. No new colors, so `tokens.css` and its test are unaffected.
- **Checked:** decisions 1 to 37 each appear once, and every requirement ID the spec mentions is defined. The traceability test fails on the 31 new IDs until `docs/changes/multi-user/plan.md` has its Traceability table.
- **Found while timing the unit tests (PERF-4):** two backend tests already take a second or more, `test_seed_waits_for_a_save_the_app_is_making` (1.11s) and `test_a_read_doesnt_wait_for_a_write` (1.01s). Every Vitest test is under a second; the slowest is the type-check at 0.5s.
- **Out of date until the build:** `docs/TECH_STACK.md` (local SQLite only, "later, Supabase") and `.claude/agents/ui-check.md` (the top bar's mode toggle).

## Plan for sign-in, search and the user menu (branch `multi-user`), 3 Dec 2026

`docs/changes/multi-user/plan.md` is written. No code yet.

- **Eight parts, none sharing a file**, so each can go to its own agent: the backend's database, sign-in and who did it (the critical path); the frontend's sign-in; "Added by" on records; running and deploying (`render.yaml`, `npm start`, local mode in `npm run dev` and the tests); the end-to-end sign-in tests; search; the top bar, which has a step in phases 2 and 3 so it keeps one owner; and the menu with the theme. The main session keeps `STATUS.md`, `TECH_STACK.md` and the spec.
- **Three phases:** sign-in and the database, then search, then the user menu, each ending with `npm run check` and ui-check.
- **New dependencies, with the case for each:** alembic, psycopg, pyjwt and supabase-js.
- **Risks found while planning:** SQLite table rebuilds deleting rows through foreign keys; Postgres `INTEGER` being too small for the deal value limit; a Supabase project still on the legacy JWT secret; two first sign-ins racing on `auth_id`. Each has a fix and a test in the plan.
- **Checked:** `test_every_spec_requirement_is_traced_in_a_plan` passes, now that the Traceability table has the 31 new IDs and the 19 changed ones.

## Build: sign-in, search and the user menu (branch `multi-user`), 3 Dec 2026

`docs/changes/multi-user/plan.md` is built: all three phases, with every test in its Proof section written and passing. `npm run check` passes all nine checks after the review's fixes: 666 Vitest, 348 pytest and 172 Playwright tests, with backend coverage at 95%.

- **Phase 1, sign-in and the database:** Alembic migrations for SQLite and Postgres, the `users` table and `created_by` and `updated_by` on every record, `CurrentUser` on the whole API router, `/api/config` and `/api/me`, the sign-in, local sign-in and name screens, "Added by" on record pages and the name on timeline activities, `render.yaml`, `npm start`, the built app's startup checks, and the one-second limit on unit tests. End-to-end: `sign-in.spec.ts`, `first-sign-in.spec.ts` and `added-by.spec.ts`; every OpenAPI route but the two open ones answers 401 without a sign-in.
- **Phase 2, search:** `GET /api/search` (`backend/crm/search.py`) and the top bar's search box (`features/search/`), on Downshift's `useCombobox`. End-to-end: `search.spec.ts`, a PERF-2 test (results within half a second on the large set), and the top bar at 1280 pixels in `frame.spec.ts`.
- **Phase 3, the user menu:** System as a third theme that follows the device, both in `lib/mode.ts` and in `index.html`'s inline script; the initials button and its menu (`features/users/UserMenu.tsx`); the Change name dialog. The mode button (`ui/ModeToggle.tsx`) is deleted. End-to-end: `mode.spec.ts` rewritten around the menu, and the new `menu.spec.ts`. ui-check's instructions now sign in locally and pick Light and Dark from the menu.
- **Shared pieces pulled out on the way:** `ui/Menu.module.css` (the card menu and the user menu), `ui/Tooltip.tsx` (`WithTooltip`, used by `IconButton` and the initials button), `ui/SearchField.module.css` (the tables' search boxes and the top bar's), `StageDot` in `ui/Badge.tsx`, and the wordmark as its own component.
- **Differences from the plan, each now in the spec:**
  - The CRM's routes are gathered in `backend/crm/routes.py` (`MODULES`), not `crm/__init__.py`. `auth.py` and `users.py` read `crm/tables.py`, which loads the package's `__init__.py` first, and a router there loads the route modules, which need `auth.py`: Python stops with a circular import (tried: "cannot import name 'CurrentUser' from partially initialized module 'backend.auth'").
  - `created_by` and `updated_by` are on records in lists, single replies and timelines, not on the short summaries inside other replies (`data-and-api.md`).
  - `render.yaml` sets only `NODE_VERSION` and `TZ`; Python's version comes from `.python-version`. The migrations run in its start command, since the free plan has no pre-deploy step. `TZ` is `America/New_York` as a placeholder until the team gives its own.
  - The server-down message picks local mode's wording from `/api/config`, and before that answer comes, from whether this is `npm run dev`.
  - An unnamed person shows as "No name yet"; any Supabase refusal other than a wrong password or no connection shows "Supabase refused the sign-in:" and Supabase's message.
  - Search: an organization with no industry has no detail; each result is one line cut short at its end; screen readers hear each result as "name, detail" and a status line ("8 results", "Showing 15 of 23 results"); while the next answer loads, the list keeps the last one only if one text starts with the other.
  - The initials button is named "AR, menu for Ana Ruiz", not "Menu for Ana Ruiz": axe's label-in-name rule (WCAG 2.5.3) fails when the visible "AR" isn't part of the name. The menu is not modal, like the card menu, since a modal one hid the page from screen readers while the page could still take focus (axe's aria-hidden-focus). The Change name dialog opens once the menu has closed, so focus comes back to the button.
- **Bugs the tests caught on the way:** the top bar's search label matched the tables' `getByLabel("Search organizations")`, so those tests now match exactly; a test reading the theme right after a click found the menu still fading out, so it waits for the menu's own animation to finish first; and, in a later full run, `search.spec.ts`'s keyboard test found "ecker" in the box after typing "becker". Choosing a result left Downshift holding it, and the next action wiped the box to match the empty choice, so when that action was the next key typed, the key was lost. The unit test that would have caught it clicked the box before typing, and the click used up the wipe. `SearchBox.test.tsx` now types straight after choosing, which failed with "epot" for "depot", and the search box now ignores that change. The end-to-end test then passed 15 times out of 15.
- **Review** (`reviewer` subagent, branch against `main`): one Important finding and five nits.
  - **Fixed, Important: a short Supabase outage signed everyone out.** PyJWT's key client keeps the keys for five minutes by default (`lifespan=300`), then fetches them again. A failed fetch raised `PyJWKClientConnectionError`, which `claims()` turned into a 401 like any bad token, and the browser answers a 401 by signing out (AUTH-5). The code's docstring and the spec said the keys were "fetched once", and the test of that passed only because it ran inside five minutes. Proved with a new test that moves PyJWT's clocks on 301 seconds with the stand-in Supabase down: 401 before the fix. Now a failed fetch carries on with the last keys (`_KeyClient` in `backend/auth.py`), and the five-minute refresh stays, so a key Supabase revokes stops working within five minutes; the same test checks that too. `users.md` (the backend's check, decision 25) and `deployment.md` say so.
  - **Fixed, nit: test mode in the built app.** `ACCOUNTABLE_TEST_MODE=1` would have mounted the reset route, which wipes the data, for every signed-in person. Only local mode reads it now (test first, which failed before).
  - **Fixed, nit: a late 401 after Sign out.** A request refused after the person signed out switched the screen to "Your sign-in has ended" (unit test first, which failed before). A 401 now leaves a sign-out as it is (`signInEnded` in `lib/session.ts`). AUTH-6 says so.
  - **No change:** deleting an organization or contact unlinks its records through the database's `ON DELETE SET NULL`, which changes neither their last-changed time nor who last changed them, as USER-3 has it. Search on the large set is already timed in `test_speed.py`. `README.md` is the course's guide and stays as it is.
- **Checked by hand:**
  - A unit test slowed to 1.2 seconds on purpose fails pytest and Vitest, and passes both with `CI=1` (PERF-4). Removed afterwards.
  - The built `index.html` (`npm run build`, served from `frontend/dist`): with the app's JavaScript blocked, every frame Chrome drew was dark for Dark, and for System on a dark computer, and light for Light on a dark computer. Vite puts its one bundled stylesheet after the app's module script, which is fine, since module scripts run only after the page has been read.
  - ui-check, at the end of each phase, and on every page in both modes at the end: nothing broken or off-brand. It found the initials button's new name and the local user's menu having no email line, both now in the spec (`users.md`). Its dark full-page screenshots of the tables stopped at 800 pixels; a plain Playwright full-page screenshot is the page's full 1,441 pixels in both modes, so that's the screenshot tool, not the app.
  - A later ui-check run's dashboard screenshots, though not its report, showed the initials' tooltip stuck open after it picked a theme. Radix opens a tooltip whenever its button takes focus, and the menu and the Change name dialog both give focus back to the button when they close. Proved in Chrome (picking Light with the mouse left "Local user" open, and so did Cancel in Change name) and with a new test in `e2e/menu.spec.ts`, which failed before the fix. Now `giveFocusBack` in `ui/returnFocus.ts` marks that focus, `WithTooltip` stays shut for it, and the menu gives focus back through it, unless the person clicked elsewhere, as Radix does. Hover and Tab still open the tooltip. It also stops a row's Edit and Delete tooltips opening when their dialog closes, which was already so on `main`. A11Y-4 (`ui.md`) and the initials button (`users.md`) say so.
  - The same run's other findings came from `main`, not this change, and are left as they are: the pipeline scrolls sideways at 1280 pixels, as PIPE-2 has it; the revenue chart's label on the current month sits close to the line; and `useRecordId` reads a 20-digit id as a rounded number, which still shows "not found".
- **Not checked yet:**
  - `npm run check` without `.env`. It passes with the `.env` on this computer; only the person edits `.env`, so the run without it is theirs (plan, Checks by hand).
  - Everything under Deploy: setting up Supabase, the Render service, `npm start` against the team's data, a removed person not getting back in (USER-7), and the service refusing to start with sign-ups on.
  - `npm start` run before the merge got as far as the database: the settings were all there, the frontend built and Supabase's keys checked out. It then stopped, as DEPLOY-6 says it should, because the team's database had no tables: Render makes them on its first deploy of main, after the merge (plan, Deploy steps 3 and 4). Its message only named decision 33, so for an empty database it now also says to merge and let Render deploy first, or else that `DATABASE_URL` isn't Render's database (`test_built_app.py`).
- **Out of date above:** the Design section's note that `docs/TECH_STACK.md` and `.claude/agents/ui-check.md` are out of date. Both are updated now.

## Second review: fixes to the nits (branch `multi-user`), 4 Dec 2026

A second `reviewer` run on the branch against `main` found nothing Important and four nits, all now fixed. `npm run check` passes all nine checks: 666 Vitest, 351 pytest and 173 Playwright tests, with backend coverage at 95%.

- **Anonymous sign-ins got in.** `claims()` in `backend/auth.py` checked only for the `authenticated` role, and Supabase's anonymous sign-ins have that role too, marked only by an `is_anonymous` claim (Supabase's docs, "Anonymous Sign-Ins"). Proved with a new case in `test_auth.py`, an anonymous token, which got a 200 from `GET /api/me` before the fix. Such tokens are now refused. Whether Supabase already blocks anonymous sign-ins while sign-ups are off isn't checked; the backend refuses them either way. `users.md` (the backend's check, decision 26) says so.
- **A failed first load never loaded the sample data.** The migrations and the sample data were two transactions, and "new" was decided as "no tables" (Render) or "no file" (local mode) before either ran. If the sample data failed to load, the next start found the tables and skipped it for good. Proved with a new test for each, in `test_migrations.py` and `test_startup.py`, both failing before the fix. Now `prepare` in `backend/migrate.py` loads the sample data inside the migrations' transaction, through `upgrade`'s new `then`, so a failed load leaves no tables, and both Render and local mode decide "new" as "no tables". A file emptied by `npm run clear` keeps its tables, so it still stays empty. RUN-3 and DEPLOY-4 say so.
- **Stale line:** the Build section above said nothing was committed. Removed.
- **Misplaced comment:** `signOut`'s doc comment in `frontend/src/lib/session.ts` sat above `signInEnded`. Moved.
- **Not done:** the reviewer's optional second guard, refusing to start when Supabase's settings report anonymous sign-ins on. The token check already closes it.

## Harness improved (branch `multi-user`), 4 Dec 2026

Followed `docs/IMPROVE.md`. What went wrong on this change: the two reviews' findings above, the Stop hook failing at the end of Design, the person asking twice for ui-check's findings to be fixed, ui-check's screenshots landing at the repo root, a startup error the person had to ask about, and, found in the sessions' tool calls, the build running `python3` directly. Five mistakes had happened before:

- **Relying on how a library, service or tool behaves without checking.** Here: PyJWT's five-minute key cache (the first review's Important finding), Supabase's anonymous users having the `authenticated` role, Downshift holding a chosen result, and `ui-check.md` saying a screenshot named without a folder goes in `.playwright-mcp/`. Before: React Hook Form's "unchanged" field, SQLite's deferred transactions skipping the busy timeout, FastAPI's cleanup after the reply (MVP), and Recharts passing `fillOpacity` on to its dots (dark-mode). `AGENTS.md` (Testing) now says to read the docs or source for the case the code relies on, and test it. `docs/REVIEW.md` (Bugs) says to list what the change takes for granted about each and check it.
- **A test that passes with the bug in place**, three times despite last round's correction: the search unit test clicked the box before typing, the key cache test finished inside the five minutes, and the theme tests didn't look at what else was on the screen, where the initials' tooltip stayed open. `AGENTS.md` (Testing) now names each: take only the person's steps, check what else is on the screen, and try what time and failure bring. The second review's sample data that never loaded after a failed first start is one of the last kind.
- **The Stop hook failing at the end of Design**, in dark-mode and again here, on 31 new IDs with no `plan.md` yet. Agreed with the person: while the branch's folder has `intent.md` but no `plan.md`, the Stop hook sets `ACCOUNTABLE_BEFORE_PLAN`, and `test_every_spec_requirement_is_traced_in_a_plan` skips. `npm run check` and CI never set it. Checked: with `plan.md` moved aside, the test fails on its own (31 IDs), skips with the variable, and the Stop hook passes. With `plan.md` back and an untraced STAGE-99 planted in `deals.md`, the Stop hook still fails on that test. `testing.md` and `AGENTS.md` (Hooks) say so.
- **ui-check's screenshots at the repo root**, in four of its five runs, starting on the `subagents` branch. The Playwright MCP server saves a filename without a folder at the workspace root, as its README says (`--output-dir` only covers unnamed files) and as its own output showed (`path: './ui-check-signin-light.png'`). Only the runs that put `.playwright-mcp/` in the filename saved there. Four were committed by accident in `a233550`, and the Test stage's run overwrote two of them. `ui-check.md` now gives the folder in the filename, and the four files are deleted, as the person agreed.
- **Running `python3` instead of `uv run`**, against `docs/STANDARDS.md`: 175 of the build session's 792 distinct shell commands, mostly `python3 - <<'EOF'` scripts that edit files, and 5 in the MVP's sessions. Nobody flagged it, since a review only sees the diff. A new PreToolUse hook, `.claude/hooks/python-through-uv.mjs`, blocks a shell command that starts Python itself and says to use `uv run python`, or Edit and Write to change a file. Checked: 22 commands to block and 18 to let through, all right. Replaying the 3,210 distinct shell commands in this repo's sessions blocked 181, each a `python3 -` script or `python3 --version`, and nothing run through uv. Live, it blocked `python3 --version` and let `uv run --no-project python --version` through. `testing.md` and `AGENTS.md` (Hooks) describe it.

Seen once, now in `docs/IMPROVE.md`: explaining away the tooltip in ui-check's screenshot instead of checking it, an error that named decision 33 without saying what to do, a test-only route reachable in the built app, a 401 landing after Sign out, and a stale `STATUS.md` line. The Stop hook entry is taken out.

`docs/IMPROVE.md` now also says to read the subagents' own sessions, where the screenshot paths were found, and to search the sessions' tool calls for rules broken that nobody flagged, which is how the `python3` count was found.

Out of date, now fixed above: the Render host name in the MVP's differences list, the account avatar under Ideas for later (now the initials button), Next (still the MVP's Test stage), and the Subagents section's "neither subagent has run".

`npm run check` passes all nine checks, with the same tests as before: 666 Vitest, 351 pytest and 173 Playwright.
