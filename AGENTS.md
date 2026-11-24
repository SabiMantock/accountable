# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the authority on what Accountable does.

- `docs/spec.md`: the whole product, as it stands today
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the code standards. Read it before writing code
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder per change, named after its branch

## Changes

- Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). The MVP's is `docs/changes/mvp/`.
- Read only the current change's folder, the one named after the branch you're on (`git branch --show-current`). The other folders are a record of past changes: don't read them, and don't treat them as a description of the product. If the branch has no folder, work from `docs/spec.md` and the request.
- A change updates `docs/spec.md` so it describes the product as it will be once the change is merged.

## Testing

Run `npm test` from the repo root before you say a piece of work is done. It runs every suite in turn, even when an earlier one fails, then prints a summary and exits 1 if any test failed:

1. Frontend unit tests: Vitest (`npm run test:unit`)
2. Backend unit tests: pytest (`npm run test:backend`)
3. End-to-end tests: Playwright in Chrome (`npm run test:e2e`)

It takes about 2 minutes. The tests start the app themselves on their own ports and database, so nothing else needs to be running and your data is left alone. A test left with `.only` makes the run fail, so every test runs. Run one suite with the `test:*` scripts above while you're working on something.

Update `docs/STATUS.md` when you finish a piece of work
