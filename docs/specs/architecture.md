# Running and architecture

How Accountable runs on a developer's computer, in local mode, and how it's built: the servers, the folders, the commands, the settings, the libraries and the sample data. The summary and the index of area files are in `docs/spec.md`.

See also `deployment.md` for the built app on Render and Supabase, `data-and-api.md` for the database tables and the API, `users.md` for signing in, and `testing.md` for the tests and checks.

## Requirements

### Running and data (RUN)

- **RUN-1** `npm run dev`, run from the repo root on Mac, Linux or Windows, starts the backend and the frontend together. Once both are ready it opens the dashboard in Google Chrome, or in the default browser if Chrome isn't found. The first run installs what's missing by itself. The only prerequisites are Node.js 24 or later and uv. If either is missing, it says how to install it, and if a port it needs is already in use, it names the port.
- **RUN-2** Once it's installed, `npm run dev` and the tests need no internet connection. The fonts and every other asset are bundled with the app. The built app needs one, for Supabase (DEPLOY-2).
- **RUN-3** In local mode the data lives in one SQLite file, `data/accountable.db`, which git ignores. If the file doesn't exist when the backend starts, or has no tables, the backend creates it, brings it up to the latest migration and fills it with the sample data, all in one transaction, so if the sample data fails to load, the next start tries again. A file with tables is brought up to the latest migration and otherwise left as it is, even an empty one left by `npm run clear`. A file made before sign-in keeps its data, and its records show the local user as the person who added them.
- **RUN-4** Every change is saved as soon as the person saves it. It's still there after a browser refresh and after the app restarts, and everyone else sees it the next time their page loads its data.
- **RUN-5** `npm run seed` replaces all the data with fresh sample data. `npm run clear` deletes all the data so the user can start empty. Each command says what it will do and asks the user to type `yes`. Any other answer prints "Cancelled. Nothing was changed." and changes nothing. Both work while the app is running, and the browser shows the new data after a refresh. They work on the local file only, never on the team's data.
- **RUN-6** The tests use a database and ports of their own, so they never touch `data/accountable.db` or Supabase, and `npm test` works while the app is running. They need no internet connection and no secrets.
- **RUN-7** `npm run dev`, `npm run seed`, `npm run clear`, the tests and ui-check run in **local mode**: the SQLite file and the built-in local user (AUTH-7). Local mode ignores `DATABASE_URL` and the Supabase settings, even when `.env` holds them. Only the built app uses Supabase (DEPLOY).

## Design

### How it fits together

In local mode:

```
Chrome  --->  Vite dev server (React app)  --- /api --->  FastAPI  --->  SQLite file
              127.0.0.1:5173                proxy         127.0.0.1:8000  data/accountable.db
```

- The browser only talks to the Vite server. Vite passes every `/api` request to FastAPI, so there's one address and no cross-origin setup.
- Both servers listen on `127.0.0.1` only, so nothing outside the computer can reach them.
- In local mode the backend answers only requests addressed to `127.0.0.1` or `localhost`, and any other `Host` gets a 400. That stops a web page from reaching it by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite checks the `Host` itself too. The backend reads only JSON bodies sent as `application/json` and approves no cross-site (CORS) requests, so another site can't post a form to it.
- The backend owns every rule in the spec's requirements: who's signed in, who added and changed each record, stage changes, probabilities, close dates, customers, delete counts, search and the dashboard's figures. The frontend shows the results and only works out what it needs for an instant response, such as the pipeline's totals after a drop.
- Each request gets one connection and one transaction. A request that can change data waits for any other write under way before it starts: on SQLite by taking the write lock as it begins (`BEGIN IMMEDIATE`), and on Postgres by taking one advisory lock for its transaction (decision 31). So two saves at the same time wait for each other, up to 5 seconds, instead of failing with "database is locked" or interleaving. A read never waits. A save is committed before its reply goes out, so a refetch straight after it sees the change.
- **Local mode or the built app**: one setting decides. `ACCOUNTABLE_LOCAL=1`, which `npm run dev`, the test runners and the seed and clear commands set, means local mode. Without it the backend is the built app: one FastAPI server that serves the built frontend too, on Render or through `npm start` (`deployment.md`), and needs the three Supabase settings (DEPLOY-5).

#### Folders

```
package.json        npm scripts, with frontend/ as a workspace
render.yaml         the Render web service (deployment.md)
scripts/dev.mjs     starts both servers and opens the browser
scripts/test.mjs    runs the three test suites in turn
scripts/check.mjs   runs every check in turn, the tests included
lefthook.yml        the pre-commit hook
.github/workflows/  ci.yml, which runs every check but the end-to-end tests on each push
.claude/hooks/      Claude Code's hooks
.claude/agents/     Claude Code's subagents: reviewer and ui-check
frontend/           React 19, Vite 8 and TypeScript 7
  src/features/     one folder per area: its pages, forms, data hooks and logic
  src/ui/           generic pieces that know nothing about deals or contacts
  src/lib/          the API client, formatting, form helpers, the delete wording and the light
                    or dark mode
  src/styles/       design tokens for both modes, and global styles
  dist/             the built frontend, for the built app (git ignores it)
backend/            FastAPI app on Python 3.12: settings, database, sign-in, people, field
                    rules, sample data, the seed and clear command
  crm/              the CRM: one module per resource, search, the stage rules, the tables, and
                    routes.py, which gathers every module's routes
  migrations/       Alembic migrations, for SQLite and Postgres both
backend/tests/      pytest
e2e/                Playwright Test
data/               the SQLite file (git ignores it)
pyproject.toml, uv.lock
```

#### How the code is organized

- **Backend, by business area.** `backend/crm/` holds the CRM. Each resource (organizations, contacts, deals, activities, the dashboard and search) is one module with its Pydantic models, its queries and its routes, and `crm/routes.py` gathers their routers into one. `crm/stages.py` holds the stage rules, since the create, edit and move routes all use them, and `crm/tables.py` holds the whole schema. `backend/auth.py` holds the sign-in check and `backend/users.py` the people and `/api/me`. ERP will go in `backend/erp/` beside the CRM, sharing `db.py`, `settings.py`, `fields.py` and `auth.py`.
- **Frontend, by feature.** A feature can use `ui/`, `lib/` and another feature's `api.ts`; the pipeline reads deals through `features/deals/api.ts`. A new area is a new folder and a line in `routes.tsx`.
- **Two databases, one code.** The same queries run on SQLite and Postgres. SQL that only one of them understands, such as SQLite's pragmas and Postgres's advisory lock, lives only in `backend/db.py` and the migrations. Every table is on one SQLAlchemy MetaData, every route takes its connection through `Conn` in `backend/db.py`, and the person through `CurrentUser` in `backend/auth.py`.
- **Kept out:** repository or service layers, base classes for create, read, update and delete, generic resource factories, a dependency injection framework, and a state library beside TanStack Query.

#### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs `scripts/dev.mjs`, which uses only Node's built-in modules so it can work before anything is installed. It checks for Node 24+ and uv, and checks that ports 8000 and 5173 are free. If `node_modules` is missing it runs `npm install`. Then it starts the backend in local mode with `uv run uvicorn` (uv installs Python 3.12 and the Python packages by itself), waits until `GET /api/health` answers, starts Vite and opens the dashboard in Chrome, or in the default browser if Chrome isn't found. Ctrl+C stops both, on Windows too |
| `npm test` | Runs `scripts/test.mjs`: Vitest, pytest and Playwright Test in turn, all three even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. A test left with `.only` fails the run. On a Mac it keeps the computer awake until the run ends |
| `npm run test:unit`, `test:backend`, `test:e2e` | One suite each |
| `npm run check` | Runs `scripts/check.mjs`: Prettier, ESLint, ruff format, ruff check, tsc, ty, gitleaks and `npm test` in turn, all of them even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. Needs gitleaks installed |
| `npm run check:quick` | The same checks without the end-to-end tests |
| `npm run format` | Formats the frontend with Prettier and the backend with ruff |
| `npm run seed` | `uv run python -m backend.cli seed`, in local mode: asks for `yes`, then replaces everything in the local file with fresh sample data in one transaction |
| `npm run clear` | `uv run python -m backend.cli clear`, in local mode: asks for `yes`, then deletes everything in the local file in one transaction, people included. The local user comes back at the next sign-in |
| `npm run build` | Builds the frontend into `frontend/dist/` with `vite build`. Render runs it too |
| `npm start` | Runs the built app as Render does, on the team's data (DEPLOY-6): builds the frontend, reads `.env`, checks that the database is at the latest migration, and serves the app and the API at http://127.0.0.1:8080. Needs the internet |

#### Settings

| Environment variable | Default | What it does |
|---|---|---|
| `ACCOUNTABLE_LOCAL` | Off | `1` is local mode (RUN-7): the SQLite file and the local user. `npm run dev`, the tests and `npm run seed` and `clear` set it. Off, the backend is the built app and needs the three settings below |
| `ACCOUNTABLE_DB` | `data/accountable.db` | Local mode's database file. The tests set it to a file in a temporary folder |
| `ACCOUNTABLE_TEST_MODE` | Off | `1` adds the test-only reset route, in local mode only: the built app never has it, since it wipes the data |
| `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT` | 8000, 5173 | The backend's and Vite's ports, so the tests can run beside a running app |
| `BROWSER` | Chrome when it's found | The browser `npm run dev` opens. A value already set, such as `none`, is left alone |
| `DATABASE_URL` | None | The built app's database: the Supabase session pooler's connection string (decision 35). Local mode ignores it |
| `SUPABASE_URL` | None | The Supabase project's address, for signing in and for its public signing keys. Local mode ignores it |
| `SUPABASE_PUBLISHABLE_KEY` | None | The key the browser signs in with. It's made to be public, and the backend hands it to the browser through `GET /api/config`. Local mode ignores it |
| `PORT`, `RENDER_EXTERNAL_HOSTNAME` | Set by Render | The port the built app listens on, and the host name it answers besides `127.0.0.1` and `localhost` |
| `TZ` | The computer's own | The time zone of "today" (STAGE-10). `render.yaml` sets the team's |

`DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` live in `.env`, which git ignores and only the person edits, and in Render's dashboard. `npm start` reads `.env`. `npm run dev` doesn't, and the tests don't either.

#### Libraries

Popular, well-supported libraries, as `TECH_STACK.md` asks.

| Need | Library |
|---|---|
| Routing | React Router 8 |
| Fetching and caching data, instant updates | TanStack Query 5 |
| Tables (sorting, filtering, paging) | TanStack Table 9 |
| Charts | Recharts 3. The drawing is hidden from screen readers, and each chart's name, summary and table carry its figures (A11Y-8) |
| Drag and drop with keyboard support | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`) |
| Dialogs, menus, popovers, checkboxes, toasts | Radix UI (`radix-ui`) |
| Searchable pickers | Downshift's `useCombobox`, since Radix has no combobox |
| The calendar in date fields | react-day-picker |
| Forms and validation | React Hook Form |
| Date formatting | date-fns (`d MMM yyyy`; `Intl` in Chrome writes "Sept" for September). Plain dates are read with `parseISO`, as local dates, so they don't shift a day west of UTC |
| Icons | Lucide (`lucide-react`) |
| Fonts, served locally | Fontsource: `@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource-variable/jetbrains-mono` |
| Signing in, in the browser | supabase-js (`@supabase/supabase-js`), for its email and password sign-in and the session it keeps and renews |
| Backend | FastAPI, Pydantic, SQLAlchemy Core, Uvicorn |
| Postgres | psycopg 3, SQLAlchemy's Postgres driver |
| Migrations | Alembic, on the same SQLAlchemy MetaData |
| Checking sign-in tokens | PyJWT with `cryptography`, against Supabase's public signing keys |
| Checks | lefthook; Prettier; ESLint with typescript-eslint, react-hooks and jsx-a11y; ruff; ty; gitleaks |
| Tests | Vitest with Testing Library, jsdom and V8 coverage; pytest with pytest-cov, `time-machine` (fixed dates and time zones) and `httpx2` (for FastAPI's TestClient); Playwright Test with `@axe-core/playwright` |

Styling is plain CSS: design tokens as CSS custom properties in one file, with a light and a dark value for each, and a CSS module per component. No CSS framework.

### Sample data

Created by `backend/sample_data.py` from a fixed random seed, so it's the same every time on the same day. Its dates are counted back and forward from the day it's loaded, so it always looks current. It's what a new local file starts with (RUN-3), and what the team's database starts with (DEPLOY-4).

- **3 made-up teammates**, with `.example` emails, who added and last changed the records and activities below, spread across them. They're rows in `users` with no sign-in, so nobody can sign in as them. In local mode the local user is a fourth person, who added none of the sample data.
- **12 organizations** across software, manufacturing, healthcare, retail, logistics, financial services, education and hospitality, with made-up names, websites on `.example` addresses, and notes on about half.
- **36 contacts**: 14 leads, 10 qualified and 12 customers. Two belong to no organization. Emails use `.example` addresses and phones use the 555-01xx range, so none of it is real.
- **40 deals**:
  - 21 open: 6 New, 6 Qualified, 5 Proposal and 4 Negotiation. They're due to close over the next four months, and 4 of them are already late.
  - 13 won over the past 12 months, including two this month, with close dates between the 1st and today so they stay in this month on any day.
  - 6 lost.
  - Values run from $2,000 to $120,000. One open deal has no main contact, and two deals have a probability set by hand.
- **Stage history** for every deal, in date order and leading to its current stage. Every won deal's main contact is a customer, with a matching "Became a customer" entry.
- **About 120 activities** over the past six months, with 12 open follow-ups (3 overdue, 2 due today and 7 in the next three weeks) and a handful already done.

A **large set** (300 organizations, 300 contacts, 300 deals and 2,000 activities) exists for the speed tests, loaded only through the test-only reset route.

## Decisions and limits

11. **Fonts work offline.** The brand names Google Fonts, but `npm run dev` and the tests must work without the internet, so the same fonts are bundled from npm through Fontsource. The built app uses the same bundled fonts, so it asks Google for nothing.
12. **One command on first run.** `npm run dev` installs the npm packages itself. Node.js 24+ and uv have to be installed beforehand, and `docs/STATUS.md` says how. The first run needs the internet once.
13. **Chrome first.** The app opens in Chrome when it's installed, and in the default browser otherwise.
14. **Known hosts only.** The backend answers only `127.0.0.1` and `localhost`, and in the built app Render's address too, so a web page that points its own domain at the backend (DNS rebinding) gets a 400. Another address, such as a domain of the team's own, will need adding.
30. **Local mode is the one that's switched on.** The built app is what runs when nothing is set, and it won't start without its settings, so a setting left out stops the team's Accountable rather than turning it into one with a password-free sign-in. Local mode switched on by mistake on Render would answer nothing, since it accepts only `127.0.0.1` and `localhost` as hosts.
31. **Writes take turns on Postgres too.** The stage rules, the card positions and the Won rule were written for SQLite, where writes take turns. Postgres lets them overlap, so each request that can change data takes one advisory lock for its transaction, and they take turns there too. A small team's saves are quick enough that nobody notices the wait.
