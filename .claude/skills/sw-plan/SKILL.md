---
name: sw-plan
description: >
  Planning stage of the sw-flow flow, called by sw-run (or directly for one planning document
  in an sw-flow project): batch interview, proposal, PRD, tech spec, test plan and ticket YAML,
  with tiers, traceability and fresh-agent reviews. Use for "write the PRD/spec/test plan/
  tickets" or "update the spec" in a project that has flow.config.yaml and tools/flow.
---

# sw-plan: planning (v2)

Produces the planning files that sw-build consumes. sw-run owns phases, gates and state;
this skill does the work inside the `interview`, `proposal`, `prd`, `spec_tests` and
`tickets` phases. Templates are in `assets/`: read the one you need right before writing.

| Output | Template | Budget (words) |
|---|---|---|
| `docs/interview.md` | `assets/interview.md` | N/A |
| `docs/prod_spec.md` | `assets/prod_spec.md` | `docs.budgets_words.prd` |
| `docs/voice.md`, `docs/copy.yaml` (UI only) | `assets/voice.md`, `assets/copy.yaml` | N/A |
| `docs/tech_spec.md` | `assets/tech_spec.md` | `docs.budgets_words.tech_spec` |
| `docs/test_plan.md` + `testcases/{feature}.yaml` | `assets/test_plan.md`, `assets/testcases.yaml` | `docs.budgets_words.test_plan` |
| `tickets/{feature}/T-NNN.yaml` | `assets/ticket.yaml` | `docs.budgets_words.ticket` |

## Rules
- **Draft, then correct.** Propose concrete content and let the user correct it. Never ask
  what you can reasonably propose. Never pick between real alternatives silently: offer them
  with a recommendation.
- **Batch questions** with the question tool: up to 4 per batch, grouped by theme, options
  first, recommended option first and marked. Free text only for facts you cannot guess.
- **Writing:** frontmatter on every MD doc (`id, type, feature, tier, status, version,
  updated, tags`); no revision history (git is history); reference IDs instead of restating;
  `N/A` for empty sections. Stay under the word budget; `tools/check budgets` warns.
- **Tiers** (`critical|high|med|low`) follow `tier-rules.yaml`: the highest signal that applies.
  Tiers go on FRs, spec sections, test cases, tickets and decisions. Lowering one needs
  `tools/flow decide`. Priority (P0..Px) is separate: how important, not how risky.
- **IDs:** `FR-n` (PRD), `NFR-n`, `TC-NNN` (test cases), `T-NNN` (tickets), `AC-n` per ticket.
  Never renumber; retire with a note.
- Log each real decision with `tools/flow decide` (step = the phase).
- Models: run `tools/flow model ROLE` before each Agent call and pass model and effort.
  Roles: `planning` (you, for PRD and spec drafting when delegated), `spec_review`,
  `test_plan`, `tickets`.

## interview
Read `assets/interview.md`. Ask its themes in 2 to 4 batches: problem and users, scope and
non-goals, rough features, guardrails (data, money, destructive actions, platforms), UI or
not. Save the answers, compressed, to `docs/interview.md`.

## proposal
Propose in one message (at most 40 lines): the feature list with P0..Px, the top risks, the
domain tier signals for `tier-rules.yaml` `domain_signals`, and whether this is a UI project.
The user corrects once. Then write `domain_signals`, set `project.ui` in `flow.config.yaml`,
and log the decision.

## prd
1. Write `docs/prod_spec.md` from the template. Each FR has a priority, a tier and Given/When/Then
   acceptance criteria; the acceptance agent writes tests from these.
2. UI projects: draft `docs/voice.md` and `docs/copy.yaml`. Offer a mockup (`mockups/*.html`) or
   a flowchart of the most critical flow only if it would change a decision.
3. **Auto-reviews:** run the `spec-reviewer` agent twice in parallel, as UX and as architect
   (`tools/flow model spec_review`). Give it the PRD path and its lens; it returns findings
   only. Apply what you agree with; list the rejected ones, with a reason, in the gate digest.
4. Hand back to sw-run for Gate 1.

## spec_tests
1. **Tech spec** from the template: stack and why, architecture, `<api_design>`,
   `<data_model>`, tiered risks with mitigations, alternatives considered. UI projects also get
   a style budget, mirrored into `flow.config.yaml` `ui.style_budget` and `ui.paths`.
2. **Stack commands:** write the lint and unit-test commands into tech spec §1 and CLAUDE.md
   Stack (exclude `tests/acceptance/`, which fails until a feature is built). Leave
   `flow.config.yaml` `commands:` empty: sw-build turns the commit checks on when the build
   starts, because before that there are no tests to run. Add allow rules for them to `.claude/settings.json`
   `permissions.allow` (e.g. `Bash(uv run pytest:*)`). Add the lockfile and dev dependencies.
3. Auto-reviews: `spec-reviewer` as PM (PRD alignment), QA (testability) and, if UI, UX.
4. **Test plan:** strategy in `docs/test_plan.md`; cases in `testcases/{feature}.yaml`. Depth
   follows `tests.depth_by_tier`. Every case has `traces_to` (FR ids and/or `T-NNN#AC-n`).
   Acceptance cases trace to FRs now; unit and edge cases are added at the tickets step.
5. Hand back to sw-run for Gate 2.

## tickets
1. One YAML file per ticket in `tickets/{feature}/T-NNN.yaml` from `assets/ticket.yaml`.
   Order: walking skeleton first, then riskiest first; unknowns become time-boxed spike tickets.
2. Size is scope, not time: S (one module, under ~150 lines changed), M (a few modules),
   L (cross-cutting; split it if you can). Tier is the highest tier of what the ticket implements.
3. Every FR maps to a ticket and a test case. For each ticket AC, add one case per type its
   tier requires (`tests.depth_by_tier`, e.g. unit + edge for critical), tracing to
   `T-NNN#AC-n`; Dev tags unit tests with these ids. No cycles.
4. Run `tools/tk index` then `tools/check`. Fix every ERROR before Gate 2b; list WARNs in the digest.
5. Hand back to sw-run for Gate 2b.

## Updating an approved document
Edit in place (no addendum docs, no history sections) and bump `version`/`updated`. Log the
change with `tools/flow decide`, and `tools/tk stale` the tickets it affects. Then sw-run
re-runs that document's gate.
