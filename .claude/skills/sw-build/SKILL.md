---
name: sw-build
description: >
  Build stage of the sw-flow flow, called by sw-run for each feature of an sw-flow project
  (tickets/{feature}/T-NNN.yaml present): acceptance tests, the per-ticket dev, test, review
  and commit loop, copy review and verify. Use for "build/continue the feature" or "run the
  ticket loop" in a project with flow.config.yaml and tools/tk.
---

# sw-build: build loop (v2)

Builds one feature at a time from ticket YAML. sw-run owns gates, usage stops and the fail
gate; this skill reports a trigger to it and does not decide it. Read only what a step needs:
the index row plus one ticket file, and the one spec section in its `spec_ref`.

## Before a feature
1. `git switch -c feat/{feature}` (or switch to it if it exists). Never push. If
   `tools/flow config commands` prints `[]`, copy the lint and unit-test commands from tech
   spec §1 into `flow.config.yaml` `commands:` (a block list) now; commit checks start here.
2. **Acceptance tests** (if `tests/acceptance/{feature}/` does not exist): run the `acceptance`
   agent (`tools/flow model acceptance`). It gets the PRD FRs for the feature, `<api_design>`,
   the feature's test cases and the stack commands. It must not read source code. It writes
   `tests/acceptance/{feature}/` with every test tagged with its TC id. The tests fail until
   the feature is built (that is expected). Then run `tools/tk lock {feature}`. Do not
   commit them on their own: they go into the feature's first ticket commit, which also
   brings the first unit tests (a commit with no unit tests can fail the checks).

## Ticket loop
For each ticket from `tools/tk next --feature {feature}` (empty output: the feature has no
ready tickets; if some are still `todo` or `blocked`, report them to sw-run):

1. **Usage:** `tools/usage_check`. On 10 or 20, hand back to sw-run (it applies the stop).
2. `tools/tk status T-NNN doing`.
3. **Dev:** run the `dev` agent with `tools/flow model dev --tier T --size S --attempt N`.
   Brief: the ticket path, its `spec_ref` section, CLAUDE.md, and the last failure tail if
   N > 1. Dev writes unit tests first from `test_requirements`, confirms they fail (red
   check), then implements; it runs the project test command and returns at most 15 lines:
   files changed, tests added, result.
4. **Run tests** yourself: the commands in `flow.config.yaml` `commands:` (lint + unit tests;
   they exclude `tests/acceptance/`). Also run this feature's acceptance tests for
   information only: they pass as tickets land and never count as failed attempts. Attempts count up
   to `loops.test_retries`. If the same error text (first failing assertion) repeats and
   `loops.stop_on_same_error` is set, stop early. On a trigger, hand the fail gate to sw-run
   with the ticket id, the trigger and the output tail.
5. **Review:** stage everything first (`git add -A`) so new files are in `git diff --cached`.
   Then `tools/flow model review --tier T`:
   - `script_only` (low tier): `tools/check` plus the test run are the review.
   - Otherwise run `reviewers` copies of the `reviewer` agent **in parallel**, each with
     `assets/review_brief.md` filled in (ticket, diff command, threat model, tier). Merge the
     findings; only must-fix items send the ticket back to Dev (step 3, cycle + 1). At
     `loops.review_cycles` cycles with must-fix items left, hand the fail gate to sw-run.
6. **Commit:** `git add -A && git commit -m "T-NNN: {title}"`. The commit hook runs
   `commands:`. If it blocks, treat that as a failed test run (step 4), not something to work
   around.
7. **Record:** `tools/tk done T-NNN --retries R --cycles C --model M --effort E` (updates the
   index, state and metrics). Append one row to `docs/reviews.md` (format in
   `assets/review_brief.md`); add detail lines only for findings.
8. Next ticket. Do not start the next feature without sw-run.

## After the feature's tickets
1. **Copy review** (UI projects; `tools/flow gate copy_review` is not `off`): run the
   `copy-reviewer` agent (`tools/flow model copy_review`) on the feature's UI strings against
   `docs/voice.md` and `docs/copy.yaml`. `auto`: apply the fixes as a ticket-sized change with
   its own commit. `gate`: show the findings and ask before applying.
2. **Verify:** run the `verify` agent (`tools/flow model verify`, fresh context). It checks each
   FR's acceptance criteria against the PRD, runs the acceptance tests and the smoke command,
   and runs `tools/check`: any ERROR fails; WARNs count only for this feature's test cases
   (later features' cases have no tests yet). It returns pass/fail per FR (at most 20 lines).
   Failures become new tickets (`tools/flow decide`, then a T-NNN YAML), not silent fixes.
3. `tools/tk render` and hand back to sw-run for Gate 3.

## Rules
- Dev never edits `tests/acceptance/` (a hook blocks it). If an acceptance test looks wrong,
  stop and ask the user; a contract change goes back to the acceptance agent after approval.
- Every test file contains the literal id `TC-NNN` of each case it covers (a marker, docstring
  or comment, per stack; `test_tc012` does not count). `tools/check` enforces this.
- Review flags: complexity O(n^2) or worse on user-sized input, duplicated logic, style or
  variant proliferation (UI), security basics (input validation, secrets, injection, unsafe file
  operations).
- Hook blocks are rules: never reword or work around them; stop and ask; note the ticket.
- Temp dirs outside the project: `tools/cleanup add PATH` (tell subagents to report theirs).
