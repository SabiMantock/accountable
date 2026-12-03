# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. Try each requirement the change touches in Chrome, the way a person would, rather than relying on the tests passing. Look at how each new test differs from real use, such as doing by hand what the app should do, or checking only the end state.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and the change's plan.md:** the change does what those documents say, with nothing missing and nothing extra.
- **Code spec.md doesn't describe:** flag any code, such as a route, screen, field or rule, that `docs/spec.md` doesn't describe.
- **Standards:** the change follows `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.