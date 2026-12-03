# Running and architecture

How Accountable runs on one computer and how it's built: the servers, the folders, the commands, the settings, the libraries and the sample data. The summary and the index of area files are in `docs/spec.md`.

See also `data-and-api.md` for the database tables and the API, and `testing.md` for the tests and checks.

## Requirements

### Running and data (RUN)

- **RUN-1** `npm run dev`, run from the repo root on Mac, Linux or Windows, starts the backend and the frontend together. Once both are ready it opens the dashboard in Google Chrome, or in the default browser if Chrome isn't found. The first run installs what's missing by itself. The only prerequisites are Node.js 24 or later and uv. If either is missing, it says how to install it, and if a port it needs is already in use, it names the port.
- **RUN-2** Once it's installed, nothing needs an internet connection. The fonts and every other asset are bundled with the app.
- **RUN-3** The data lives in one SQLite file, `data/accountable.db`, which git ignores. If the file doesn't exist when the backend starts, the backend creates it and fills it with the sample data. A file that already exists is left as it is, even an empty one left by `npm run clear`.
- **RUN-4** Every change is saved as soon as the user saves it. It's still there after a browser refresh and after the app restarts.
- **RUN-5** `npm run seed` replaces all the data with fresh sample data. `npm run clear` deletes all the data so the user can start empty. Each command says what it will do and asks the user to type `yes`. Any other answer prints "Cancelled. Nothing was changed." and changes nothing. Both work while the app is running, and the browser shows the new data after a refresh.
- **RUN-6** The tests use a database and ports of their own, so they never touch `data/accountable.db`, and `npm test` works while the app is running.

## Design

### How it fits together

```
Chrome  --->  Vite dev server (React app)  --- /api --->  FastAPI  --->  SQLite file
              127.0.0.1:5173                proxy         127.0.0.1:8000  data/accountable.db
```

- The browser only talks to the Vite server. Vite passes every `/api` request to FastAPI, so there's one address and no cross-origin setup.
- Both servers listen on `127.0.0.1` only, so nothing outside the computer can reach them.
- The backend answers only requests addressed to `127.0.0.1` or `localhost`, and any other `Host` gets a 400. That stops a web page from reaching it by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite checks the `Host` itself too. The backend reads only JSON bodies sent as `application/json` and approves no cross-site (CORS) requests, so another site can't post a form to it.
- The backend owns every rule in the spec's requirements: stage changes, probabilities, close dates, customers, delete counts and the dashboard's figures. The frontend shows the results and only works out what it needs for an instant response, such as the pipeline's totals after a drop.
- Each request gets one connection and one transaction. A request that can change data takes SQLite's write lock as it starts (`BEGIN IMMEDIATE`), so two saves at the same time wait for each other, up to 5 seconds, instead of failing with "database is locked". A read never waits. A save is committed before its reply goes out, so a refetch straight after it sees the change.

#### Folders

```
package.json        npm scripts, with frontend/ as a workspace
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
backend/            FastAPI app on Python 3.12: settings, database, field rules, sample data,
                    the seed and clear command
  crm/              the CRM: one module per resource, the stage rules and the tables
backend/tests/      pytest
e2e/                Playwright Test
data/               the SQLite file (git ignores it)
pyproject.toml, uv.lock
```

#### How the code is organized

- **Backend, by business area.** `backend/crm/` holds the CRM. Each resource (organizations, contacts, deals, activities and the dashboard) is one module with its Pydantic models, its queries and its routes. `crm/stages.py` holds the stage rules, since the create, edit and move routes all use them, and `crm/tables.py` holds the whole schema. ERP will go in `backend/erp/` beside it, sharing `db.py`, `settings.py` and `fields.py`.
- **Frontend, by feature.** A feature can use `ui/`, `lib/` and another feature's `api.ts`; the pipeline reads deals through `features/deals/api.ts`. A new area is a new folder and a line in `routes.tsx`.
- **Ready for Postgres.** There's no SQLite-only SQL outside the pragmas in `backend/db.py`, every table is on one SQLAlchemy MetaData, and every route takes its connection through `Conn` in `backend/db.py`, so a sign-in check can be added the same way later.
- **Kept out:** repository or service layers, base classes for create, read, update and delete, generic resource factories, a dependency injection framework, and a state library beside TanStack Query.

#### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs `scripts/dev.mjs`, which uses only Node's built-in modules so it can work before anything is installed. It checks for Node 24+ and uv, and checks that ports 8000 and 5173 are free. If `node_modules` is missing it runs `npm install`. Then it starts the backend with `uv run uvicorn` (uv installs Python 3.12 and the Python packages by itself), waits until `GET /api/health` answers, starts Vite and opens the dashboard in Chrome, or in the default browser if Chrome isn't found. Ctrl+C stops both, on Windows too |
| `npm test` | Runs `scripts/test.mjs`: Vitest, pytest and Playwright Test in turn, all three even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. A test left with `.only` fails the run. On a Mac it keeps the computer awake until the run ends |
| `npm run test:unit`, `test:backend`, `test:e2e` | One suite each |
| `npm run check` | Runs `scripts/check.mjs`: Prettier, ESLint, ruff format, ruff check, tsc, ty, gitleaks and `npm test` in turn, all of them even when one fails. It prints PASS or FAIL for each and exits 1 if any failed. Needs gitleaks installed |
| `npm run check:quick` | The same checks without the end-to-end tests |
| `npm run format` | Formats the frontend with Prettier and the backend with ruff |
| `npm run seed` | `uv run python -m backend.cli seed`: asks for `yes`, then replaces everything with fresh sample data in one transaction |
| `npm run clear` | `uv run python -m backend.cli clear`: asks for `yes`, then deletes everything in one transaction |

#### Settings

| Environment variable | Default | What it does |
|---|---|---|
| `ACCOUNTABLE_DB` | `data/accountable.db` | The database file. The tests set it to a file in a temporary folder |
| `ACCOUNTABLE_TEST_MODE` | Off | `1` adds the test-only reset route |
| `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT` | 8000, 5173 | The backend's and Vite's ports, so the tests can run beside a running app |
| `BROWSER` | Chrome when it's found | The browser `npm run dev` opens. A value already set, such as `none`, is left alone |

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
| Backend | FastAPI, Pydantic, SQLAlchemy Core, Uvicorn |
| Checks | lefthook; Prettier; ESLint with typescript-eslint, react-hooks and jsx-a11y; ruff; ty; gitleaks |
| Tests | Vitest with Testing Library, jsdom and V8 coverage; pytest with pytest-cov, `time-machine` (fixed dates and time zones) and `httpx2` (for FastAPI's TestClient); Playwright Test with `@axe-core/playwright` |

Styling is plain CSS: design tokens as CSS custom properties in one file, with a light and a dark value for each, and a CSS module per component. No CSS framework.

### Sample data

Created by `backend/sample_data.py` from a fixed random seed, so it's the same every time on the same day. Its dates are counted back and forward from the day it's loaded, so it always looks current.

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

11. **Fonts work offline.** The brand names Google Fonts, but the app must work without the internet, so the same fonts are bundled from npm through Fontsource.
12. **One command on first run.** `npm run dev` installs the npm packages itself. Node.js 24+ and uv have to be installed beforehand, and `docs/STATUS.md` says how. The first run needs the internet once.
13. **Chrome first.** The app opens in Chrome when it's installed, and in the default browser otherwise.
14. **Local hosts only.** The backend answers only `127.0.0.1` and `localhost`. Deploying it elsewhere will need that host name added.
