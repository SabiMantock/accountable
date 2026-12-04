# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. Try each requirement the change touches in Chrome, the way a person would, rather than relying on the tests passing. Look at how each new test differs from real use, such as doing by hand what the app should do, taking a step the person wouldn't, finishing before a cache or token runs out, or checking only the end state. List what the change takes for granted about a library, service or tool, such as a default, how long it keeps something or who a role includes, and check each against its docs or source.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and the change's plan.md:** the change does what those documents say, with nothing missing and nothing extra. The spec is `docs/spec.md` and the area files in `docs/specs/`: check the change against each area file it touches. Check too that the change updated those area files, and the index in `docs/spec.md` if it added an area, so the spec describes the product as it will be once merged. Search every area file for lines the change makes untrue, not only the files it edited.
- **Code the spec doesn't describe:** flag any code, such as a route, screen, field or rule, that neither `docs/spec.md` nor any file in `docs/specs/` describes. Search all the area files before flagging, not only the ones the change touches.
- **Standards:** the change follows `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.