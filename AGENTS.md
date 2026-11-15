# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

## Testing

Run `npm test` from the repo root before you say a piece of work is done. It runs every suite in turn, even when an earlier one fails, then prints a summary and exits 1 if any test failed:

1. Frontend unit tests: Vitest (`npm run test:unit`)
2. Backend unit tests: pytest (`npm run test:backend`)
3. End-to-end tests: Playwright in Chrome (`npm run test:e2e`)

It takes about 2 minutes. The tests start the app themselves on their own ports and database, so nothing else needs to be running and your data is left alone. A test left with `.only` makes the run fail, so every test runs. Run one suite with the `test:*` scripts above while you're working on something.

Update `docs/STATUS.md` when you finish a piece of work
