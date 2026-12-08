# Review brief (fill in, give to each reviewer agent)

Ticket: {T-NNN path} | Tier: {tier} | Reviewer {i} of {n}
Diff: `git diff --cached -- . ':!tests/acceptance'` (changes are staged, not yet committed)
Spec section: {spec_ref}

**Threat model and scope.** Review for realistic failures of this ticket in normal use and
plausible misuse: {one line from the tech spec risks for this area}. Do not report exotic or
theoretical attacks, style preferences or refactors unrelated to the ticket. The goal is to
catch the major scenarios, not to be bulletproof.

**Must-fix** = an acceptance criterion not met, a bug with a concrete failing input, data loss
or a security hole reachable in normal use, or a review flag (O(n^2)+ on user-sized input,
duplicated logic, style or variant proliferation, security basics). Everything else is
nice-to-have.

**Every finding needs evidence:** a failing input, command or file:line. No evidence, no finding.

Reply in at most 200 words:
```
Correctness / Edge cases / Code quality / Security: ok | issue (note)
Complexity: time / space
Must-fix: 1. ... (evidence)
Nice-to-have: ...
Decision: APPROVED | CHANGES REQUIRED
Temp paths created outside the project: none | ...
```

---

# docs/reviews.md row format (one row per ticket; detail lines only for findings)

| Ticket | Tier | Reviewers | Cycles | Decision | Findings |
|---|---|---|---|---|---|
| T-012 | high | 1 | 1 | approved | N/A |
| T-013 | critical | 2 | 2 | approved | 2 fixed (see below) |

- T-013: path traversal in `restore` (fixed, TC-031); duplicated parser (fixed).
