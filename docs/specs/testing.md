# Speed, testing and checks

The speed targets, the three test suites, the checks and hooks that run them, and the Claude Code subagents. The summary and the index of area files are in `docs/spec.md`.

## Requirements

### Speed (PERF)

- **PERF-1** With 300 organizations, 300 contacts, 300 deals and 2,000 activities, every page shows its data within one second of opening on a typical laptop.
- **PERF-2** Search, sorting and paging respond as the user types or clicks, with no visible wait.
- **PERF-3** Dropping a card updates the pipeline's figures immediately.

## Design

### Testing

`npm test` runs all three suites and fails if any test fails, or if the unit tests cover less than 80% of the frontend or of the backend. Every source file counts, whether or not a test loads it: statements, branches, functions and lines each for the frontend, and lines and branches together for the backend.

- **Vitest** for the frontend's components, with only `fetch` replaced: what each page, form and dialog shows, what it sends and what it does when the server refuses. And for its logic: money and date formatting (in the Los Angeles and Auckland time zones too), the pipeline's totals and `applyMove`, where a drop lands, the late and overdue rules, the delete message wording, table sorting and search, the API client's errors and the forms' server errors. A token test reads `tokens.css` and checks that every color matches the Colors tables in `docs/specs/visual-design.md`, in both modes, that each text color meets A11Y-3 against the backgrounds it's used on, and that no other source file writes a color of its own. The mode toggle is tested for what it shows and what it stores. A Vitest test also type-checks the frontend and the end-to-end tests with `tsc`, which rules out unused imports, variables and parameters.
- **pytest** for the backend: each endpoint, the STAGE rules on every route, the delete rules and counts, the timelines, every dashboard figure against data built for the test, the sample data's promises for several "todays", and the seed and clear commands with and without `yes`. Every route that changes data is listed in one place, and each is checked to commit before it replies, to refuse a foreign `Host` and to refuse a body another site could send. Saves at the same time are checked to wait for each other. Checks on the code and docs: no backend module imports what it doesn't use, every requirement ID in the spec is traced in a plan, and every `npx` tool in `.mcp.json` names an exact version. Each test gets a fresh database.
- **Playwright Test** in Chrome (`channel: "chrome"`), for every section and action as a salesperson would use them, including the keyboard-only routes. The tests start their own backend and frontend on ports 8100 and 5273, with their own database in the system's temp folder, deleted at the start of each run. Before each test, the reset route loads the sample, empty or large data. Tests run one at a time. Every page and open dialog is checked with axe for WCAG 2.1 A and AA problems, and a test fails on any unexpected error in the browser's console or any request that leaves 127.0.0.1. Each test starts in light mode, with nothing stored. One test switches to dark mode and back and checks that the choice survives a reload. Another switches to dark mode, then visits every page and opens a form dialog, a delete dialog, a card menu, the calendar and a message, and checks each with axe. The startup test runs `scripts/dev.mjs` on ports 8200 and 5373. Per-test traces are off; `npx playwright test --trace on` records them.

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
- **When Claude Code finishes a turn**, `npm run check:quick` runs. If it fails, the turn goes on once with the failed checks' output, and then may end whatever the result.
- **When Claude Code is about to edit `.env`**, with a file tool or a shell command that names it, the edit is blocked. A command that hides the name isn't seen.
- **When the reviewer subagent runs a shell command**, the command is blocked unless every part of it only reads (Subagents, below).

**On each push to any branch**, GitHub Actions runs the `check` job in `.github/workflows/ci.yml`. It runs both gitleaks scans first, over the whole history, so a leaked secret fails the run before anything else is installed. Then it installs Node.js 26, the latest uv and the npm packages, and runs `npm run check:quick`. It leaves out the end-to-end tests, which took 5.6 of the 9 minutes of a full run on GitHub's runner, so `npm run check` on a developer's computer is the only place they run, and it has to pass before each merge. The workflow uses no secrets, and its token can only read the repo.

### Subagents

Two Claude Code subagents, in `.claude/agents/`. Both run on Sonnet, and neither changes code.

- **reviewer** reviews a branch, a commit or a range against `docs/REVIEW.md` and reports its findings by severity: Important, then at most five nits. It has Read, Grep, Glob and a shell. Its own hook, `.claude/hooks/read-only-bash.mjs`, lets a shell command through only if every part of it reads, such as `git diff`, `git log`, `git show` or `grep`, and refuses one that writes to a file, runs a command inside another or names `.env`. It can't run the app, so it lists the steps to try in Chrome for the main session.
- **ui-check** opens the running app through the Playwright MCP server at 1280 by 800 pixels, takes a screenshot of each page in light and dark mode, and checks it against the `brand` skill and the spec. It reports what's broken, off-brand or different from the spec. Its screenshots go in `.playwright-mcp/`, which git ignores. It has only Read, Grep, Glob and the browser tools. It doesn't save, delete or drag anything, since the app it looks at uses the real database.

## Decisions and limits

10\. **The speed targets** are the numbers in PERF.

17\. **The end-to-end tests run one at a time,** since they share one database, so a full `npm test` takes a few minutes. Running them in parallel would need a database and servers per worker.
