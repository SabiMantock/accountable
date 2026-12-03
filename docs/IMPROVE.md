# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Look in:
   - the change's section of `docs/STATUS.md`, for the review's findings and the differences from the plan
   - `git log main..HEAD`, and the diff of the review fixes
   - the change's Claude Code sessions, the `.jsonl` files in `~/.claude/projects/` under the repo's path with each `/` as `-`, from the dates of the branch's commits. The person's corrections, their answers to questions and the Stop hook's failures are often only there
2. For a mistake that has happened twice, in this change or an earlier one, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
   - Match mistakes by their cause, not by how they showed up. A drag test that only lets go in the middle of a lane and a test that loads a stylesheet by hand are the same mistake: each checks something other than what a person meets.
   - Check "Seen once" below and the earlier reviews in `docs/STATUS.md` for the first time it happened.
   - Put the correction where the agent that would make the mistake reads it: AGENTS.md for building, docs/REVIEW.md for reviewing.
3. For a mistake seen for the first time, add a line to "Seen once" below, so the next round can tell when it comes back. Take a line out once its correction is made.
4. Remove anything out of date.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- **The Stop hook fails at the end of Design** (dark-mode). Once `docs/spec.md` has new requirement IDs, `test_every_spec_requirement_is_traced_in_a_plan` wants a row for each in a plan, and `plan.md` comes at the next step. The agent rightly left it failing rather than write a placeholder plan, but the turn ended on a failure it couldn't fix.
