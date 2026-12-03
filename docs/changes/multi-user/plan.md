# Plan: sign-in, search and a user menu

How `intent.md` gets built. What the product will do is already in the spec: `docs/specs/users.md` (AUTH, USER), `search.md` (SEARCH) and `deployment.md` (DEPLOY), plus the changes to `light-and-dark-mode.md`, `architecture.md`, `data-and-api.md`, `testing.md`, `ui.md` and the record files. This plan covers which files change and who builds them, the order, what could go wrong, and how each requirement is proved.

## Files that change

Every file belongs to exactly one part, and each part can be built by its own agent. Part 7, the top bar, has one step in phase 2 and one in phase 3, so the bar only ever has one owner.

### What the parts agree on before they start

These are where the parts meet. If one of them changes, every part that uses it has to be told.

| What | Made by | Used by |
|---|---|---|
| The local token, `Authorization: Bearer local`, accepted only in local mode | Part 1 (`backend/auth.py`) | Parts 2, 5 |
| The local session in the browser, `localStorage["accountable-session"] = "local"` | Part 2 (`lib/session.ts`) | Parts 5, 8 |
| `GET /api/config`, `GET /api/me` and `PATCH /api/me`, as in `data-and-api.md` | Part 1 | Parts 2, 8 |
| `created_by` and `updated_by` as `{id, name}` on every organization, contact, deal and activity in a reply, timeline entries included, beside the `created_at` already there | Part 1 | Part 3 |
| `POST /api/test/reset` also takes `local_user`: `"named"` (the default) or `"unnamed"` | Part 1 | Part 5 |
| `useConfig()`, `useMe()` and `useSaveName()` in `features/auth/api.ts`, and `signOut()` in `lib/session.ts` | Part 2 | Part 8 |
| `<SearchBox />` and `<UserMenu />`, neither taking props | Parts 6, 8 | Part 7 |

### New dependencies

The intent allows a new dependency only if the plan makes the case for it. There are four, all already named in the spec's Libraries table:

- **`alembic`** (backend). The team's data has to survive schema changes on Postgres and on SQLite. Tracking migrations by hand would just redo what Alembic does.
- **`psycopg[binary]`** (backend). SQLAlchemy needs a driver to talk to Postgres. The binary wheels mean nothing has to compile on Render.
- **`pyjwt[crypto]`** (backend). It checks a Supabase token's signature, expiry, issuer and audience against the project's published keys, and caches the keys (`PyJWKClient`). Writing that by hand is an easy way to open a security hole.
- **`@supabase/supabase-js`** (frontend). It signs in with an email and password, keeps the session in `localStorage` and renews the token before it expires (AUTH-3). The renewal is the part that shouldn't be hand-written.

Nothing else is added. `npm start` reads `.env` with Node's own `process.loadEnvFile`. The backend calls Supabase with Python's `urllib`. The built frontend is served with FastAPI's `StaticFiles`. The tests make their signing key with `cryptography`, which `pyjwt[crypto]` already brings in.

### Part 1. Backend: database, sign-in and who did it (phase 1)

This is the critical path. It's one part because `created_by` and `updated_by` can never be empty, so the tables, the sample data and every route that writes have to change together for pytest to pass.

Settings and database:

- `pyproject.toml`, `uv.lock`: the three backend dependencies. The description stops saying "for one person, running locally".
- `backend/settings.py`: `ACCOUNTABLE_LOCAL`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `RENDER_EXTERNAL_HOSTNAME`. Local mode ignores the database and Supabase settings (RUN-7).
- `backend/db.py`:
  - an engine for either the SQLite file or `DATABASE_URL`. A `postgresql://` URL becomes `postgresql+psycopg://`, with a small pool and `pool_pre_ping`.
  - on Postgres, each transaction that writes takes one `pg_advisory_xact_lock`, so writes take turns (decision 31).
  - ids, foreign keys and deal values are BIGINT on Postgres and INTEGER on SQLite.
  - helpers to upgrade a database and to read its revision.
  - an add-if-missing insert for a first sign-in. It's the one place that uses each database's own `ON CONFLICT DO NOTHING`.
- `backend/crm/tables.py`: the `users` table, and `created_by` and `updated_by` on the four record tables, each with an index.
- `backend/migrations/env.py`, `script.py.mako`: Alembic on the shared MetaData, set up in code, so there's no `alembic.ini`.
- `backend/migrations/versions/0001_tables.py`: the tables as they are on `main`. A file made before migrations existed is recognised by its tables and stamped at 0001 (decision 15).
- `backend/migrations/versions/0002_users.py`:
  - adds `users`, `created_by` and `updated_by`.
  - gives rows that already exist to the local user. The local user's row is only added when there are rows to give it.
  - on Postgres, switches on row level security for every table, `alembic_version` included (decision 34).
- `backend/migrate.py` (new): the step Render runs before uvicorn. It upgrades the database at `DATABASE_URL`, and loads the sample data if the database was empty (DEPLOY-4).
- `backend/main.py`:
  - In local mode it upgrades the file and fills a new one with the sample data (RUN-3).
  - The built app checks its settings, Supabase and the database's revision before it answers anything (DEPLOY-5, DEPLOY-6).
  - `/api/health` and `/api/config` sit on the app itself. Every other route sits on one router with `CurrentUser` as its dependency, so no route can leave the check out.
  - It serves the built frontend from `frontend/dist/`, and the app's page for any other path outside `/api` (DEPLOY-1).
  - It adds `RENDER_EXTERNAL_HOSTNAME` to the allowed hosts, and handles the reset route's `local_user`.
- `backend/cli.py`: seed and clear always work on the local file, whatever the environment says (RUN-5, RUN-7). Clear also empties `users`.
- `backend/sample_data.py`: three teammates. Every record and activity in both sets is added and last changed by one of them.

Sign-in and people:

- `backend/auth.py` (new):
  - `CurrentUser`. In local mode it accepts the local token. Otherwise it takes a Supabase token and checks it against the project's keys: the signature, the expiry, the issuer `<SUPABASE_URL>/auth/v1`, and that the audience and role are `authenticated`. The keys are fetched once and cached. It finds the person by `sub`, or adds them.
  - The startup check: Supabase can be reached, it publishes signing keys, and sign-ups are off (decision 26).
- `backend/users.py` (new):
  - `GET /api/me` and `PATCH /api/me`.
  - The name rule: required, trimmed, up to 100 characters, "Enter your name".
  - The `{id, name}` columns the CRM queries join for `created_by` and `updated_by`.

Who did it:

- `backend/crm/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `stages.py`: every write takes the person from `CurrentUser`.
  - It sets `created_by` on insert, and `updated_by` on every update that moves `updated_at`. That includes the contact made a customer in `make_customer_if_won`.
  - Other cards renumbered by `write_positions` keep both their `updated_at` and their `updated_by`.
  - Replies and timeline entries carry both fields as `{id, name}`.

Tests:

- `backend/tests/conftest.py`, `helpers.py`:
  - turn on local mode, remove the Supabase settings from the environment and block outgoing HTTP.
  - fail a test that takes more than a second, outside CI (PERF-4).
  - add a test signing key, a stand-in that serves Supabase's keys and settings, and a fixture for a built app.
  - `local_client` sends the local token, so the existing tests keep working as they are.
- New: `test_auth.py`, `test_users.py`, `test_who.py`, `test_migrations.py` and `test_built_app.py`.
- Changed: `test_startup.py`, `test_cli.py`, `test_sample_data.py`, `test_security.py`, `test_testing_route.py`, and `test_transactions.py`, where the 1.01-second test is brought under a second.
- Every other file in `backend/tests/` also belongs to Part 1. They change only where a reply gained the two new fields, apart from the three files Parts 4 and 6 own.

### Part 2. Frontend: signing in (phase 1)

- `frontend/package.json`, `package-lock.json`: `@supabase/supabase-js`.
- `frontend/vite.config.ts`: Vitest fails a test that takes more than a second, outside CI (PERF-4).
- `frontend/src/lib/session.ts` (new):
  - the local session, or the Supabase client built from `/api/config`.
  - the current token.
  - signing in; signing out, which also clears the query cache (AUTH-6); and "the sign-in has ended" (AUTH-5).
- `frontend/src/lib/api.ts`: sends the token, ends the sign-in on a 401, and uses the right server-down message for local mode or the built app (UI-6).
- `frontend/src/ui/ServerDown.tsx`: the built app's wording (UI-6).
- `frontend/src/features/auth/` (new):
  - `api.ts`: `useConfig`, `useMe` and `useSaveName`.
  - `SignedIn.tsx`: the gate. It draws only the page background until it knows the session and `/api/me`. Then it shows the sign-in screen, the name screen or the app, and leaves the address as it was.
  - `SignInScreen.tsx`: the email and password form, or the local button.
  - `NameScreen.tsx`.
  - `AuthPanel.module.css`, and the tests.
- `frontend/src/routes.tsx`: `SignedIn` wraps the `Layout` route.
- `frontend/src/test/server.ts`: answers `GET /config` and `GET /me` with the local user unless a test says otherwise. It also answers Supabase's sign-in address, for the sign-in screen's tests.
- `frontend/src/test/render.tsx`: starts signed in as the local user, so the existing component tests don't change.
- Tests: `lib/session.test.ts` (new), `lib/api.test.ts`, `ui/ServerDown.test.tsx` (new) and `features/auth/*.test.tsx` (new).

### Part 3. Frontend: who added it (phase 1)

- `frontend/src/features/organizations/api.ts`, `contacts/api.ts`, `deals/api.ts`, `activities/api.ts`: `created_by` and `updated_by` in the types.
- `frontend/src/features/organizations/OrganizationPage.tsx`, `contacts/ContactPage.tsx`, `deals/DealPage.tsx`: "Added by" is the last of the key facts (USER-4).
- `frontend/src/features/activities/Timeline.tsx`, `Timeline.module.css`: an activity's first line reads "14 Nov 2026, 15:30 · Ana Ruiz".
- `frontend/src/test/data.ts`: the record builders carry both fields.
- Tests: `OrganizationPage.test.tsx`, `ContactPage.test.tsx`, `DealPage.test.tsx` and `Timeline.test.tsx`.

### Part 4. Running and deploying (phase 1)

- `scripts/dev.mjs`: starts the backend with `ACCOUNTABLE_LOCAL=1`.
- `playwright.config.ts`: does the same for the tests' backend.
- `scripts/start.mjs` (new), for `npm start`:
  - reads `.env`, and takes `ACCOUNTABLE_LOCAL` out of the environment it passes on.
  - builds the frontend, then runs uvicorn as the built app at 127.0.0.1:8080.
  - says what's missing if there's no `.env`.
- `package.json` (root): the `build` and `start` scripts.
- `render.yaml` (new): one web service on the free plan. It has the build, a start that runs `backend.migrate` and then uvicorn on `$PORT`, the health check, the Node and Python versions, `TZ`, and the three settings with `sync: false` (DEPLOY-3, STAGE-10).
- `backend/tests/test_render_yaml.py` (new): reads `render.yaml` as text and checks that the three settings have no value, that the health check and `TZ` are there, and that the migrations run before uvicorn.
- `e2e/startup.spec.ts`: `npm run dev` comes up in local mode, even with the three settings in its environment (RUN-7).

### Part 5. End-to-end: signing in and who added it (phase 1)

- `e2e/fixtures.ts`:
  - Each test starts signed in as the local user. The local session goes into `storageState`, merged with anything the test stores itself, such as the theme. `signedIn: false` starts signed out, and `localUser: "unnamed"` passes through to the reset.
  - The `request` fixture sends the local token, so the specs that call the API directly (`deletes`, `errors`, `timelines` and `mode`) don't change.
  - The browser doesn't get that header, so a page that forgets to send its own token fails.
- New: `e2e/sign-in.spec.ts`, `e2e/first-sign-in.spec.ts` and `e2e/added-by.spec.ts`.

### Part 6. Search (phase 2)

- `backend/crm/search.py` (new): reads the names of all three kinds of record, matches `casefold`ed text in Python, then orders and counts each group.
- `backend/crm/__init__.py`: includes the search routes.
- `backend/tests/test_search.py` (new), and `backend/tests/test_speed.py`, which adds search on the large data set.
- `frontend/src/features/search/` (new):
  - `api.ts`: waits 150ms after the last key and keeps only the latest answer.
  - `SearchBox.tsx`, using Downshift's `useCombobox`, and `SearchBox.module.css`.
  - `highlight.ts`: finds the part of the name to show in bold.
  - their tests.
- `e2e/search.spec.ts` (new), and `e2e/speed.spec.ts` for PERF-2.

### Part 7. The top bar (phases 2 and 3)

- `frontend/src/ui/TopBar.tsx`, `TopBar.module.css`: phase 2 puts `SearchBox` first in the right-hand group. Phase 3 puts `UserMenu` at the right end, where the mode button was. Everything still fits at 1280 pixels.
- `frontend/src/ui/ModeToggle.tsx`, `ModeToggle.test.tsx`: deleted in phase 3.
- `frontend/src/ui/Layout.test.tsx`: the order of the right-hand group, no mode button, and the skip link as the first tab stop.
- `e2e/frame.spec.ts`: the same checks in Chrome at 1280 pixels.

### Part 8. The menu and the theme (phase 3)

- `frontend/src/lib/mode.ts`, `mode.test.ts`: Light, Dark or System. System follows `matchMedia` and its changes. Nothing stored, or any other value, means System.
- `frontend/index.html`: the inline script handles System, so the first frame is already in the right mode (MODE-3).
- `frontend/src/lib/themeScript.test.ts` (new): runs `index.html`'s inline script against stand-in storage and `matchMedia`.
- `frontend/src/features/users/` (new):
  - `UserMenu.tsx`: the initials button and the Radix dropdown menu.
  - `UserMenu.module.css` and `ChangeNameDialog.tsx`.
  - `initials.ts`.
  - their tests.
- `e2e/mode.spec.ts`: rewritten for the menu and System. `e2e/menu.spec.ts` (new).
- `.claude/agents/ui-check.md`: signs in with "Sign in as local user", and picks Light and Dark from the menu.

### The main session

- `docs/STATUS.md`; `docs/TECH_STACK.md`, which still says Supabase and Render come "later"; and the spec files, wherever the build departs from them (AGENTS.md). Part agents don't edit these, so each phase's notes are written once, after its merge.
- If an existing end-to-end spec not named above needs a change, the main session makes it after the phase's merge.
- Not changed: `.github/workflows/ci.yml` (the tests turn on local mode themselves, so CI needs no secrets), `lefthook.yml`, `tokens.css` (no new colors), `README.md`.

## Order of work

At the end of each phase, its parts are merged, `npm run check` passes, the work is committed, and ui-check looks at what the phase changed in Chrome. Within a phase, parts with no dependency between them run at the same time.

### Phase 1: sign-in and the database

1. Agree the interfaces above.
2. Part 1, in this order, with pytest passing after each step:
   1. Settings and local mode, the engine for both databases, migrations 0001 and 0002, starting up through the migrations, and the teammates in the sample data. For now, the CRM routes write the local user into `created_by` and `updated_by`.
   2. `auth.py` and `users.py`, `CurrentUser` on the router, `/api/config` and `/api/me`. `local_client` starts sending the local token.
   3. Who did it, taken from `CurrentUser`, the replies' `{id, name}`, and `test_who.py`.
   4. The built app: the startup checks, serving `frontend/dist/`, the hosts, and `backend/migrate.py`.
   5. The one-second limit, with the two slow tests brought under it.
3. Alongside Part 1, these run at the same time: Part 2, which works against a stand-in `fetch` and needs nothing from Part 1; Part 3, which works from the agreed reply shape; and Part 4.
4. Part 5 starts once Parts 1 and 2 are merged, since the browser can't sign in before then.
5. End of the phase: `npm run check` passes. ui-check looks at the sign-in and name screens in both modes. By hand: `npm run build`, then check that the built `index.html` still has the theme script and the stylesheet links ahead of the app.

### Phase 2: search

1. Part 6 builds the backend search and its tests, then the search box and its tests.
2. Part 7 puts the box in the top bar once `SearchBox` exists.
3. Part 6 writes `search.spec.ts` and the speed test, once the box is in the bar.
4. End of the phase: `npm run check` passes. ui-check looks at the top bar and the open results in both modes.

### Phase 3: the user menu

1. Part 8 builds `mode.ts` with System, the inline script, the menu and the change name dialog.
2. Part 7 puts the menu in the top bar and deletes the mode button.
3. Part 8 writes `mode.spec.ts` and `menu.spec.ts`, and updates ui-check's instructions.
4. End of the phase: `npm run check` passes, and ui-check looks at every page in both modes. The reviewer subagent reviews the branch against `main`. `docs/STATUS.md` is updated, and the spec is searched for lines the build made untrue.

### Deploy

1. Fix what the review finds, then follow `docs/IMPROVE.md`.
2. The person sets up Supabase (`deployment.md`, steps 1 to 5) and makes the Render service from `render.yaml` with the three settings.
3. Merge. Render runs the migrations and loads the sample data.
4. Run `npm start` here against the team's data (success criterion 6), and do the checks by hand under Proof.

## Risks

1. **SQLite migrations can delete rows.** Adding a `created_by` column that can't be empty means rebuilding SQLite tables (Alembic's batch mode). With foreign keys on, dropping the old `contacts` table deletes its activities and empties `contact_id` on deals. To prevent this, migrations on SQLite run with foreign keys off, then run `PRAGMA foreign_key_check`. `test_migrations.py` migrates a file made before sign-in, filled with the sample data, and checks that every row, id and link survives.
2. **Postgres first runs on Render.** No test runs on Postgres (decision 37), and `npm start` never migrates (decision 33), so the migrations and queries first meet Postgres at the first deploy. The differences found so far:
   - Postgres `INTEGER` stops at 2,147,483,647. That's below the deal value limit of 2^53 − 1 in `fields.py`, so ids, foreign keys and `value` are BIGINT there.
   - `sum()` returns a Decimal.
   - Supabase's connection string starts with `postgresql://`, which SQLAlchemy reads as psycopg2.

   `db.py` and the migrations handle these. A pytest renders the migrations as Postgres SQL (Alembic's offline mode), so SQL that Postgres can't compile fails here first. A failed migration changes nothing, and Render shows the error. Recommended, but it's the person's call: one dry run before merging, on a spare Supabase project (the free plan allows two), with `backend.migrate` and then `npm start`.
3. **Render needs Node and Python in one service.** The build needs Node, and the app needs Python with uv. Before writing `render.yaml`, check in Render's docs that one native runtime has both. If it doesn't, ask the person before switching to a Docker image.
4. **A Supabase project still on the old JWT secret.** The backend checks tokens against published keys. A project that still signs with the legacy shared secret publishes none, so every request would get a 401. So the built app won't start if the key list is empty, and its message says to switch to signing keys in Supabase's settings.
5. **Sign-ups left on.** Anyone with the publishable key could make an account (decision 26). The startup check prevents this, and `test_built_app.py` uses a stand-in that reports sign-ups on.
6. **The local sign-in reaching the built app.**
   - Local mode has to be switched on, and `render.yaml` never sets it.
   - `test_auth.py` sends the local token to every route of a built app.
   - In local mode, Render's host is refused (decision 30).
7. **Two first requests for the same new person.** Both find no row and both add one, and the second breaks the unique `auth_id`. On SQLite, a GET that writes inside its own read transaction could also fail with "database is locked". So the person is added in a short write transaction of its own, with `ON CONFLICT DO NOTHING`, then read back. A pytest runs two first sign-ins at once.
8. **A write that forgets `updated_by`.** There are about fifteen update statements across five modules. `test_who.py` runs every entry in `WRITES` as a second person and checks that exactly the rows whose `updated_at` moved now name that person. A route missing from `WRITES` already fails `test_every_write_is_listed`.
9. **Flashes on the first frame.**
   - supabase-js reads its session asynchronously. A careless gate would show the sign-in screen to someone already signed in, or the top bar to someone signed out.
   - The built `index.html` has to keep the theme script and the stylesheet links ahead of the app.

   So the gate draws only the background until it knows. Vitest checks the first render, the end-to-end tests check the first frame after a reload, and the built `index.html` is checked by hand at the end of phase 1 and with `npm start`.
10. **The end-to-end tests signing in 146 times.** Clicking through the sign-in screen in every test would add minutes. Instead, the fixture stores the local session before the page opens, and only `sign-in.spec.ts` goes through the screen.
11. **The one-second limit failing at random.** A test that takes close to a second fails on a busy laptop. Tests that wait on purpose (the transaction and seed tests) hold for 0.3 seconds at most, and CI doesn't apply the limit.
12. **Bold that doesn't match.** Python's `casefold` and JavaScript's `toLowerCase` differ for a few letters, such as ß. When `highlight.ts` can't find the match, it shows the name without bold. It never shows the wrong part in bold.
13. **Docs out of date.** `TECH_STACK.md` and `ui-check.md` are already behind (`STATUS.md`). Both are on the file list above, and the sweep at the end of phase 3 searches every area file.

## Proof

Every unit test runs in under a second (PERF-4). Every end-to-end test also gets the fixture's checks: no errors in the console, no request leaving 127.0.0.1, and axe wherever the test calls it.

### Unit tests: pytest (`npm run test:backend`)

- **`test_auth.py`** (new):
  - Every route except health and config returns 401 "Sign in to continue" and changes nothing when the token is missing, malformed, expired, signed with another key, from another Supabase project or carries the `anon` role, and, in a built app, when it's the local token. The routes come from the OpenAPI list, so a new route is covered without editing the test.
  - With a valid token, the person is the one in `sub`. A `created_by` in the body, or an extra header, changes nothing.
  - The keys are fetched once and then reused. A token with an unknown key id fetches them again, once.
  - Local mode accepts the local token as the local user.
- **`test_users.py`** (new):
  - At a first sign-in, `GET /api/me` adds the person, with their email and no name, exactly once, even when two requests arrive at the same time.
  - `PATCH /api/me` trims the name, and refuses a blank one ("Enter your name") or one over 100 characters.
  - The name is kept for the next token, as in another browser. The local user starts as "Local user". No route deletes a person.
- **`test_who.py`** (new):
  - For every write in `WRITES`, done by person B on records person A added: `created_by` stays A, and `updated_by` becomes B on exactly the rows whose `updated_at` moved. That includes a contact made a customer by B's deal. Renumbered cards keep their values.
  - Nothing in a request body can set either field.
  - Replies and timelines carry `{id, name}`, and show a person's new name after they change it.
- **`test_migrations.py`** (new):
  - A new SQLite file gets exactly the tables in `tables.py`, compared with Alembic's `compare_metadata`.
  - A file made before sign-in keeps every row, id and link, gets the local user as the one who added its records, and passes `foreign_key_check`.
  - A file that's already up to date is left alone.
  - `backend.migrate` on an empty database loads the sample data once, and a second run adds nothing.
  - The migrations render as Postgres SQL, with row level security on every table, `alembic_version` included.
- **`test_built_app.py`** (new):
  - The built app refuses to start, and names the problem, when a setting is missing, when Supabase can't be reached, when no keys are published, when sign-ups are on, or when the database isn't at the latest migration (naming both revisions).
  - It never opens the local file.
  - `/api/config` gives the Supabase URL and the publishable key.
  - It serves the built frontend: `/deals/12` gets the app's page, a built file gets the file, and `/api/unknown` gets a JSON 404.
  - It answers Render's host name and 127.0.0.1, and refuses any other host.
  - Local mode ignores the three settings when they're set.
- **`test_render_yaml.py`** (new): the three settings have no value, and the file has the health check, `TZ`, and the migrations before uvicorn.
- **`test_search.py`** (new):
  - It finds part of a name anywhere in it, ignoring case, accented capitals included.
  - `%` and `_` match only themselves, and spaces at either end are ignored.
  - Names that start with the query come first, then A to Z ignoring case.
  - It returns up to 5 results per group, with each group's total, and each result's detail fields.
  - An empty query returns nothing.
- **Changed:**
  - `test_startup.py`: a new file and an existing one both go through the migrations.
  - `test_cli.py`: seed and clear use the local file even with `DATABASE_URL` set, and clear empties `users`. The seed-wait test runs in under a second.
  - `test_sample_data.py`: there are three teammates, every record is by one of them, and the local user added none.
  - `test_security.py`: the new routes are in the every-route checks.
  - `test_testing_route.py`: covers `local_user: "unnamed"`, and refuses a request with no token.
  - `test_transactions.py`: runs in under a second.
  - `test_speed.py`: search on the large data set.

### Unit tests: Vitest (`npm run test:unit`)

- **`lib/session.test.ts`** (new): the local session is stored and read back. A Supabase sign-in goes through the stand-in `fetch`. Sign out clears the session and the query cache.
- **`lib/api.test.ts`**: the token goes with every request, a 401 shows "Your sign-in has ended. Sign in again.", and each mode gets its own server-down wording.
- **`ui/ServerDown.test.tsx`** (new): the wording for local mode and for the built app.
- **`features/auth/SignedIn.test.tsx`** (new):
  - Only the background shows until the session and `/api/me` are known.
  - Signed out, any address shows the sign-in screen, the address is kept, and after signing in that page shows.
  - A person with no name gets the name screen first.
  - The tab titles are right.
- **`features/auth/SignInScreen.test.tsx`** (new):
  - The fields and the button are there, with no other way in.
  - A wrong password shows the message, keeps the email and clears the password.
  - An empty field shows its error, and Supabase being unreachable shows its message.
  - The button reads "Signing in…" and can't be pressed again.
  - In local mode there's only the local button. The built app has no local button.
- **`features/auth/NameScreen.test.tsx`** (new): the name is required, trimmed, up to 100 characters, and saved with `PATCH /me`.
- **`OrganizationPage.test.tsx`, `ContactPage.test.tsx`, `DealPage.test.tsx`**: "Added by Ana Ruiz on 14 Nov 2026" is the last key fact, and no email appears.
- **`Timeline.test.tsx`**: "14 Nov 2026, 15:30 · Ana Ruiz" in muted ink.
- **`features/search/SearchBox.test.tsx`** (new):
  - The box's name for screen readers.
  - With fake timers: one request, 150ms after the last key, and only the latest answer shows when an earlier one arrives late.
  - The groups come in order. An empty group is left out. A full group's heading reads like "Contacts, 5 of 12".
  - The matching part is in bold. Each result has its detail, and a deal has its stage dot and value.
  - Choosing a result opens it, clears the box and closes the list.
  - "Nothing matches "acme"".
  - The arrow keys move across the groups. Enter opens a result. Escape closes the list, and a second Escape clears the box.
  - Screen readers hear how many results there are.
- **`features/search/highlight.test.ts`** (new): finds the match in any case, accented capitals included, and finds nothing rather than the wrong part.
- **`ui/Layout.test.tsx`**: the right-hand group is the search box, then "New deal", then the initials button. There's no mode button, and the skip link comes first.
- **`lib/mode.test.ts`**:
  - Light, Dark and System are stored under `accountable-theme`. Nothing stored, or any other value, means System.
  - System follows a stand-in `matchMedia` as it changes, and stops following once Light is picked.
  - `data-theme` and `color-scheme` are set to match.
- **`lib/themeScript.test.ts`** (new): `index.html`'s script sets dark mode for Dark, and for System on a dark device, before the app loads.
- **`features/users/initials.test.ts`** (new): "AR" for Ana Ruiz, one letter for a one-word name, and extra spaces are ignored.
- **`features/users/UserMenu.test.tsx`** (new):
  - The button reads "Menu for Ana Ruiz" and shows the initials.
  - The menu holds, in order: the name and email as text, Change name, the three theme radios with a tick on the chosen one, and Sign out.
  - The arrow keys move through the items, and Escape returns focus to the button.
  - Picking Dark switches the mode.
  - Sign out clears the cache and shows the sign-in screen.
- **`features/users/ChangeNameDialog.test.tsx`** (new): the field starts filled in. Save sends `PATCH /me` and shows "Name changed to …", and the initials update. A blank name shows an error. Cancel changes nothing.
- `tokens.test.ts` doesn't change, and keeps checking that the new CSS writes no colors of its own.

### End-to-end tests: Playwright (`npm run test:e2e`)

All 146 existing tests keep passing, signed in by the fixture.

- **`sign-in.spec.ts`** (new):
  - Signed out, every page shows the sign-in screen with the address unchanged, and every API route in the OpenAPI list refuses.
  - "Sign in as local user" lands on the page that was asked for.
  - The sign-in survives a reload and a new tab.
  - After a reload, the first frame never shows the sign-in screen to someone signed in, or the top bar to someone signed out.
  - A 401 shows "Your sign-in has ended". It's injected with `page.route`, since the local sign-in never ends by itself.
  - axe on the sign-in screen.
- **`first-sign-in.spec.ts`** (new): starting with an unnamed local user, the name screen comes first, an empty name shows its error, and the name is saved. A new organization then shows "Added by <name> on <today>", and a reload never asks for the name again. axe on the name screen.
- **`added-by.spec.ts`** (new): the teammates' names show on the sample data's organization, contact and deal pages and on their timelines. A newly logged activity shows "· Local user".
- **`startup.spec.ts`**: `npm run dev` runs in local mode with the three settings set, and its sign-in screen offers only the local button.
- **`search.spec.ts`** (new):
  - It finds an organization, a contact and a deal by part of their names, in mixed case.
  - The results are grouped, with the match in bold and each result's detail.
  - Choosing one opens its page and clears the box.
  - "Nothing matches".
  - The whole search works from the keyboard alone.
  - axe on the open results.
- **`speed.spec.ts`**: with the large data set, the top bar's search shows its results within half a second of the last key.
- **`frame.spec.ts`**: the top bar's right-hand group, in order, fits at 1280 pixels, and the skip link is the first tab stop.
- **`mode.spec.ts`** (rewritten):
  - A new browser starts on System, and follows Chrome from light to dark and back.
  - Dark survives a reload, a new tab, and signing out and in.
  - The sign-in screen opens dark, with no light frame first.
  - Switching modes doesn't reload, and the search, the filter, the table page and the scroll position stay as they were.
  - Light mode's colors are unchanged.
  - In Dark, every page, a form dialog, a delete dialog, a card menu, the menu, the search results, the calendar and a message each pass axe.
- **`menu.spec.ts`** (new):
  - The menu's contents and order, used with the keyboard.
  - A changed name shows in the message, the initials and the records.
  - Sign out shows the sign-in screen at once, and neither back nor a refresh brings the data back.
  - The whole journey: a first sign-in, a new record, changing the name, then signing out.
  - axe on the open menu and on the dialog.

### Checks by hand

- `npm run check`, run once with the three settings in `.env` and once without (success criterion 1).
- At Deploy: `npm start` against Supabase. A real person signs in, gives their name, adds a record and signs out (success criterion 6). A person removed in Supabase can't sign in again (USER-7). The service won't start with sign-ups turned on.
- A test made slow on purpose fails `npm test`, and passes with `CI=1` (PERF-4).

### Success criteria

| Criterion | Proved by |
|---|---|
| 1. `npm run check` passes and never touches Supabase | Outgoing HTTP is blocked in pytest, Vitest's stand-in fails any request it has no answer for, the end-to-end fixture fails a request that leaves 127.0.0.1, and the check is run by hand with and without `.env` |
| 2. Signed out, every page and route refuses | `test_auth.py`, `sign-in.spec.ts` |
| 3. Every record shows who added it | `test_who.py`, `added-by.spec.ts`, `first-sign-in.spec.ts` |
| 4. Search by part of a name, in any case | `test_search.py`, `search.spec.ts` |
| 5. The theme is remembered, starts on System and follows the device | `mode.test.ts`, `themeScript.test.ts`, `mode.spec.ts` |
| 6. The built app runs here against Supabase | `test_built_app.py`, then by hand at Deploy |

### Traceability

| ID | Proved by |
|---|---|
| AUTH-1 | `SignedIn.test.tsx`; `sign-in.spec.ts` |
| AUTH-2 | `SignInScreen.test.tsx` |
| AUTH-3 | `session.test.ts`; `sign-in.spec.ts` |
| AUTH-4 | `test_auth.py`; `sign-in.spec.ts` |
| AUTH-5 | `api.test.ts`, `SignedIn.test.tsx`; `sign-in.spec.ts` |
| AUTH-6 | `session.test.ts`, `UserMenu.test.tsx`; `menu.spec.ts` |
| AUTH-7 | `SignInScreen.test.tsx`; `sign-in.spec.ts` |
| AUTH-8 | `test_auth.py`, `test_built_app.py`; `SignInScreen.test.tsx` |
| USER-1 | `test_users.py`; `NameScreen.test.tsx`, `SignedIn.test.tsx`; `first-sign-in.spec.ts` |
| USER-2 | `UserMenu.test.tsx`, the record page tests; `added-by.spec.ts` |
| USER-3 | `test_who.py` |
| USER-4 | the record page tests, `Timeline.test.tsx`; `added-by.spec.ts`, `first-sign-in.spec.ts` |
| USER-5 | `UserMenu.test.tsx`, `initials.test.ts`, `Layout.test.tsx`; `menu.spec.ts`, `frame.spec.ts` |
| USER-6 | `test_users.py`, `test_who.py`, `ChangeNameDialog.test.tsx`; `menu.spec.ts` |
| USER-7 | `test_users.py`, `test_who.py`; by hand at Deploy |
| SEARCH-1 | `SearchBox.test.tsx`, `Layout.test.tsx`; `search.spec.ts` |
| SEARCH-2 | `test_search.py`; `search.spec.ts` |
| SEARCH-3 | `test_search.py`, `SearchBox.test.tsx`; `search.spec.ts` |
| SEARCH-4 | `SearchBox.test.tsx`, `highlight.test.ts`; `search.spec.ts` |
| SEARCH-5 | `SearchBox.test.tsx`; `search.spec.ts` |
| SEARCH-6 | `SearchBox.test.tsx`; `search.spec.ts` |
| SEARCH-7 | `SearchBox.test.tsx`; `search.spec.ts` |
| DEPLOY-1 | `test_built_app.py` |
| DEPLOY-2 | `test_built_app.py`; by hand at Deploy |
| DEPLOY-3 | `test_render_yaml.py` |
| DEPLOY-4 | `test_migrations.py`; by hand at Deploy |
| DEPLOY-5 | `test_built_app.py` |
| DEPLOY-6 | `test_built_app.py`, `test_migrations.py`; by hand at Deploy |
| DEPLOY-7 | `test_users.py`; by hand at Deploy |
| RUN-2 | pytest blocks outgoing HTTP; the end-to-end fixture's off-site check |
| RUN-3 | `test_startup.py`, `test_migrations.py` |
| RUN-4 | `test_startup.py`; `persistence.spec.ts` |
| RUN-5 | `test_cli.py`; `commands.spec.ts` |
| RUN-6 | `conftest.py`, `test_startup.py`; `startup.spec.ts` |
| RUN-7 | `test_built_app.py`, `test_cli.py`; `startup.spec.ts` |
| STAGE-10 | `test_render_yaml.py`, `test_stage_rules.py` |
| UI-6 | `api.test.ts`, `ServerDown.test.tsx`; `errors.spec.ts` |
| A11Y-1 | `Layout.test.tsx`; `frame.spec.ts` |
| ORG-1 | `OrganizationPage.test.tsx`; `added-by.spec.ts` |
| CON-2 | `ContactPage.test.tsx`; `added-by.spec.ts` |
| DEAL-1 | `DealPage.test.tsx`; `added-by.spec.ts` |
| ACT-2 | `test_timelines.py`, `Timeline.test.tsx`; `added-by.spec.ts` |
| MODE-1 | `UserMenu.test.tsx`, `Layout.test.tsx`; `mode.spec.ts` |
| MODE-2 | `mode.test.ts`; `mode.spec.ts` |
| MODE-3 | `mode.test.ts`, `themeScript.test.ts`; `mode.spec.ts` |
| MODE-4 | `mode.spec.ts` |
| MODE-5 | `tokens.test.ts`; `mode.spec.ts` |
| PERF-1 | `speed.spec.ts` |
| PERF-2 | `test_speed.py`; `speed.spec.ts` |
| PERF-4 | the limit in `conftest.py` and `vite.config.ts`; by hand |
