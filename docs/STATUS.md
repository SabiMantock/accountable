# Status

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

## Next

- **Build:** phase 8 of `docs/plan.md`, the pipeline.
