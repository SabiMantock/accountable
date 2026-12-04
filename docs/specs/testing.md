# Speed, testing and checks

The speed targets, the three test suites, the checks and hooks that run them, and the Claude Code subagents. The summary and the index of area files are in `docs/spec.md`.

## Requirements

### Speed (PERF)

- **PERF-1** With 300 organizations, 300 contacts, 300 deals and 2,000 activities, every page shows its data within one second of opening on a typical laptop, in local mode.
- **PERF-2** Search, sorting and paging respond as the user types or clicks, with no visible wait. With the same data in local mode, the top bar's search shows its results within half a second of the last key.
- **PERF-3** Dropping a card updates the pipeline's figures immediately.
- **PERF-4** Every unit test, in Vitest and in pytest, runs in under a second on a developer's computer, since CI runs them on a much slower machine. A slower one fails `npm test` there.

## Design

### Testing

`npm test` runs all three suites and fails if any test fails, or if the unit tests cover less than 80% of the frontend or of the backend. Every source file counts, whether or not a test loads it: statements, branches, functions and lines each for the frontend, and lines and branches together for the backend.

- **Vitest** for the frontend's components, with only `fetch` replaced: what each page, form and dialog shows, what it sends and what it does when the server refuses. And for its logic: money and date formatting (in the Los Angeles and Auckland time zones too), the pipeline's totals and `applyMove`, where a drop lands, the late and overdue rules, the delete message wording, table sorting and search, the API client's errors and the forms' server errors. A token test reads `tokens.css` and checks that every color matches the Colors tables in `docs/specs/visual-design.md`, in both modes, that each text color meets A11Y-3 against the backgrounds it's used on, and that no other source file writes a color of its own. The theme choice is tested for what it shows and what it stores, and System for following a stand-in `matchMedia` as it changes. So are the sign-in, local sign-in and name screens, the menu, the search box (its groups, the bold match, the keyboard, and showing only the latest answer), and the API client sending the token and turning a 401 into the sign-in screen. A Vitest test also type-checks the frontend and the end-to-end tests with `tsc`, which rules out unused imports, variables and parameters.
- **pytest** for the backend: each endpoint, the STAGE rules on every route, the delete rules and counts, the timelines, every dashboard figure against data built for the test, the sample data's promises for several "todays", and the seed and clear commands with and without `yes`. Every route that changes data is listed in one place, and each is checked to commit before it replies, to refuse a foreign `Host` and to refuse a body another site could send. Every route is listed too, and each but health and config is checked to refuse no token, an expired one, one signed with another key, one from another Supabase project and, outside local mode, the local token. Also: who added and changed each record, never taken from the body; `/api/me`; search (case, accented capitals, `%` and `_`, the order and the totals); the migrations, which make exactly the tables in `tables.py` and bring a file made before sign-in up to date; and the built app refusing to start without its settings, with sign-ups open, or for `npm start` on a database that isn't up to date. Tokens are signed in the test with a key made for it, and a stand-in serves Supabase's keys and settings, so no test reaches Supabase. Saves at the same time are checked to wait for each other. Checks on the code and docs: no backend module imports what it doesn't use, every requirement ID in the spec is traced in a plan, and every `npx` tool in `.mcp.json` names an exact version. Each test gets a fresh database.
- **Playwright Test** in Chrome (`channel: "chrome"`), for every section and action as a salesperson would use them, including the keyboard-only routes. The tests start their own backend and frontend on ports 8100 and 5273, with their own database in the system's temp folder, deleted at the start of each run. Before each test, the reset route loads the sample, empty or large data, and the test signs in as the local user. Tests run one at a time. Every page and open dialog is checked with axe for WCAG 2.1 A and AA problems, the sign-in and name screens included, and a test fails on any unexpected error in the browser's console or any request that leaves 127.0.0.1, so none reaches Supabase. One test starts signed out and checks that every page shows the sign-in screen and every API route refuses. Another gives a name at the first sign-in, adds a record and sees the name on it, changes the name and signs out. Each test starts with nothing stored and Chrome set to light, so on System in light mode. One test picks Dark and checks that the choice survives a reload and signing out and in. Another sets Chrome to dark and back and checks that System follows it. Another picks Dark, then visits every page and opens a form dialog, a delete dialog, a card menu, the menu, the search results, the calendar and a message, and checks each with axe. The startup test runs `scripts/dev.mjs` on ports 8200 and 5373. Per-test traces are off; `npx playwright test --trace on` records them.

### Checks

`npm run check` runs each of these and fails if any of them fails. `npm run check:quick` leaves out the end-to-end tests.

- **Formatting:** Prettier for `frontend/` and ruff format for `backend/`, both with lines of up to 120 characters.
- **Linting:** ESLint for `frontend/`, with the recommended rules of ESLint, typescript-eslint, react-hooks and jsx-a11y; a warning fails. ruff check for `backend/`, with its default rules. Cyclomatic complexity is at most 15 per function in both (ESLint's `complexity`, ruff's C901).
- **Types:** tsc for `frontend/` and ty for `backend/`. The frontend is built and checked with TypeScript 7. TypeScript 6 is installed at the repo root for typescript-eslint, which can't use 7 yet.
- **Secrets:** gitleaks twice. Over the git history, with its default rules, so a `.env` that has ever been committed is found. And over the files on disk, where the git-ignored `.env` is allowed (`.gitleaks-dir.toml`).
- **Tests:** `npm test`, above.

No rule is switched off, for the whole repo or for a line.

Hooks run some of them by themselves:

- **Before each commit**, lefthook formats the staged files and stages the result, then runs ESLint and ruff check on them, tsc and ty over everything, and gitleaks on what's staged. No tests, so it takes a few seconds. `npm install` sets it up.
- **When Claude Code finishes a turn**, `npm run check:quick` runs. If it fails, the turn goes on once with the failed checks' output, and then may end whatever the result. Between Design and Plan, while the branch's folder in `docs/changes/` has `intent.md` but no `plan.md`, it skips the test that traces every requirement to a plan, since the new requirements have no plan to be traced in yet. `npm run check` and CI never skip it.
- **When Claude Code is about to edit `.env`**, with a file tool or a shell command that names it, the edit is blocked. A command that hides the name isn't seen.
- **When Claude Code is about to run Python itself**, with a shell command that starts `python3`, `python` or a path to one, the command is blocked, and Claude is told to use `uv run python`. Quoted text and heredoc bodies don't count, and a command run inside another, such as `bash -c`, isn't seen.
- **When the reviewer subagent runs a shell command**, the command is blocked unless every part of it only reads (Subagents, below).

**On each push to any branch**, GitHub Actions runs the `check` job in `.github/workflows/ci.yml`. It runs both gitleaks scans first, over the whole history, so a leaked secret fails the run before anything else is installed. Then it installs Node.js 26, the latest uv and the npm packages, and runs `npm run check:quick`. It leaves out the end-to-end tests, which took 5.6 of the 9 minutes of a full run on GitHub's runner, so `npm run check` on a developer's computer is the only place they run, and it has to pass before each merge. The workflow uses no secrets, and its token can only read the repo.

### Subagents

Two Claude Code subagents, in `.claude/agents/`. Both run on Sonnet, and neither changes code.

- **reviewer** reviews a branch, a commit or a range against `docs/REVIEW.md` and reports its findings by severity: Important, then at most five nits. It has Read, Grep, Glob and a shell. Its own hook, `.claude/hooks/read-only-bash.mjs`, lets a shell command through only if every part of it reads, such as `git diff`, `git log`, `git show` or `grep`, and refuses one that writes to a file, runs a command inside another or names `.env`. It can't run the app, so it lists the steps to try in Chrome for the main session.
- **ui-check** opens the running app, from `npm run dev`, through the Playwright MCP server at 1280 by 800 pixels. It signs in with "Sign in as local user", picks Light and Dark from the menu, takes a screenshot of each page in both modes, and checks it against the `brand` skill and the spec. It reports what's broken, off-brand or different from the spec. Its screenshots go in `.playwright-mcp/`, which git ignores. It has only Read, Grep, Glob and the browser tools. It doesn't save, delete or drag anything, since the app it looks at uses the person's local data. It never sees the team's data, which only the built app uses.

## Decisions and limits

10\. **The speed targets** are the numbers in PERF.

17\. **The end-to-end tests run one at a time,** since they share one database, so a full `npm test` takes a few minutes. Running them in parallel would need a database and servers per worker.

37\. **No test runs on Postgres.** The tests use SQLite, so they need no internet, no secrets and no database server, and CI stays as it is. What only Postgres would show, such as a migration it refuses or a query that behaves differently, is kept rare by keeping SQL that only one database understands in `db.py` and the migrations, and first shows when Render deploys (decision 33).
