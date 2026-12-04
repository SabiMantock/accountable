# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product, with an index of the area files in `docs/specs/`, one per product area, such as `docs/specs/deals.md`. Then read only the area files the current change touches. Together, `docs/spec.md` and the area files are the spec: the authority on what Accountable does. To find a requirement by its ID, such as STAGE-2, search `docs/specs/`.

- `docs/spec.md`: the whole product in brief, and the index of area files
- `docs/specs/`: one file per product area, with its requirements, design and decisions
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the code standards. Read it before writing code
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder per change, named after its branch

## Changes

- Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). The MVP's is `docs/changes/mvp/`.
- Read only the current change's folder, the one named after the branch you're on (`git branch --show-current`). The other folders are a record of past changes: don't read them, and don't treat them as a description of the product. If the branch has no folder, work from the spec and the request.
- A change keeps the spec up to date in the same change, so it describes the product as it will be once the change is merged: every area file the change affects, and `docs/spec.md` when the summary or the index changes. A new requirement goes in the file that holds its group, such as STAGE in `deals.md`. A new product area gets its own file in `docs/specs/` and a row in the index.
- When the build departs from the plan, or the person agrees to something new along the way, update the spec in the same step, not only `docs/STATUS.md`. Search `docs/spec.md` and every file in `docs/specs/`, not only the ones you've read, for every line the change makes untrue, such as a requirement, a decision, a table or the folder list, not only the line that names it.
- At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md` to improve the harness.

## Checks

Run `npm run check` from the repo root before you say a piece of work is done. It runs every check in turn, even when an earlier one fails, then prints a summary and exits 1 if any failed:

1. Formatting: Prettier for `frontend/`, ruff format for `backend/` (`npm run format` fixes both)
2. Linting: ESLint for `frontend/`, with warnings counted as failures, and ruff check for `backend/`. A function's cyclomatic complexity is at most 15
3. Types: tsc for `frontend/`, ty for `backend/`
4. Secrets: gitleaks over the git history and over the files on disk. Only the git-ignored `.env` may hold secrets
5. `npm test`

It takes about 3 minutes. `npm run check:quick` runs the same checks without the end-to-end tests, for while you're working.

CI (`.github/workflows/ci.yml`) runs gitleaks and then `npm run check:quick` on every push, so it leaves out the end-to-end tests. A passing CI run doesn't replace `npm run check` here, which is the only place they run: run it before each merge.

Fix what the checks find. Don't weaken a rule, turn one off for a line or a file, or lower the coverage. If a rule doesn't suit the project, ask the user first.

## Hooks

- Before each commit, lefthook (`lefthook.yml`) formats the staged files, then runs lint, types and gitleaks, without the tests
- Claude Code's hooks are in `.claude/settings.json`: `npm run check:quick` runs when a turn ends, and a failure comes back once to be fixed; edits to `.env` are blocked, since only the user edits `.env`; and a shell command that runs `python3` or `python` itself is blocked. Use `uv run python`
- Between Design and Plan, while the branch's folder has `intent.md` but no `plan.md`, the turn-end check skips the test that traces each requirement to a plan. `npm run check` and CI still run it
- The `reviewer` subagent has its own hook, in `.claude/agents/reviewer.md`: its shell runs only commands that read

## Testing

`npm test` runs every suite in turn, even when an earlier one fails, then prints a summary and exits 1 if any test failed or if the unit tests cover less than 80% of the frontend or of the backend:

1. Frontend unit tests: Vitest (`npm run test:unit`)
2. Backend unit tests: pytest (`npm run test:backend`)
3. End-to-end tests: Playwright in Chrome (`npm run test:e2e`)

It takes about 2 minutes. The tests start the app themselves on their own ports and database, so nothing else needs to be running and your data is left alone. A test left with `.only` makes the run fail, so every test runs. Run one suite with the `test:*` scripts above while you're working on something.

A test proves a requirement only if it fails when a person would meet the bug:

- Don't have a test do by hand what the app should do, such as loading a stylesheet or data. If a test needs that to pass, the app is probably missing it: check the app in Chrome before you change the test.
- Take only the steps the person takes, in their order. A test that clicked the search box before typing hid a lost first letter.
- Check what the person sees along the way, not only where things end up, and what else is on the screen, such as a tooltip left open. Try the edges, such as the gap between two cards or the first frame drawn, not only the middle.
- Try what time and failure bring: a cache or a token running out, a service down for a minute, a load that stops partway. Move the clock on rather than finishing inside the window: a test that ran inside PyJWT's five-minute key cache passed, while a short outage would have signed everyone out.
- When the code relies on how a library, service or tool behaves, such as a default, how long it keeps something or who a role includes, read its docs or source for that case and test it, rather than going by memory or the name. Supabase's anonymous users have the `authenticated` role, and the Playwright MCP server saves a screenshot named without a folder at the repo root.

Update `docs/STATUS.md` when you finish a piece of work
