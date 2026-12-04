# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Look in:
   - the change's section of `docs/STATUS.md`, for the review's findings and the differences from the plan
   - `git log main..HEAD`, and the diff of the review fixes
   - the change's Claude Code sessions, the `.jsonl` files in `~/.claude/projects/` under the repo's path with each `/` as `-`, from the dates of the branch's commits. The person's corrections, their answers to questions and the Stop hook's failures are often only there. Leave out the session you're in, which holds what you've printed
   - the subagents' own sessions, in `<session id>/subagents/` next to each `.jsonl`, for what a subagent really did, such as the arguments it gave a tool. Its report says only what it thinks it did
   - the tool calls in those sessions, for rules broken that nobody flagged, such as a command `docs/STANDARDS.md` rules out. Count them: a review only sees the diff
2. For a mistake that has happened twice, in this change or an earlier one, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
   - Match mistakes by their cause, not by how they showed up. A drag test that only lets go in the middle of a lane and a test that loads a stylesheet by hand are the same mistake: each checks something other than what a person meets.
   - Check "Seen once" below and the earlier reviews in `docs/STATUS.md` for the first time it happened.
   - Put the correction where the agent that would make the mistake reads it: AGENTS.md for building, docs/REVIEW.md for reviewing.
   - If a mistake comes back after its correction, the correction was too general to act on. Name the new ways it showed up, as examples the agent can recognize.
3. For a mistake seen for the first time, add a line to "Seen once" below, so the next round can tell when it comes back. Take a line out once its correction is made.
4. Remove anything out of date.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- **Explaining away something odd instead of checking it** (multi-user, Test). ui-check's dashboard screenshots showed the initials' tooltip open after it picked a theme. Its report didn't mention it, and the main session put it down to the pointer being left there. It was a bug, and the person had to ask again before all 20 screenshots were looked at.
- **An error that names the rule but not what to do** (multi-user, Build). `npm start` on the empty team database said only that decision 33 leaves migrating to Render, and the person had to ask what was wrong.
- **A test-only route reachable in the built app** (multi-user, review). `ACCOUNTABLE_TEST_MODE=1` would have mounted the reset route, which wipes the data, for every signed-in person.
- **A reply that lands after the person has moved on** (multi-user, review). A 401 that came back after Sign out switched the screen to "Your sign-in has ended".
- **A `STATUS.md` line that went stale** (multi-user, second review). The Build section said nothing was committed, which stopped being true at the next commit.
