---
name: sw-run
description: >
  Orchestrator for the sw-flow idea-to-build flow in a project installed from the sw-flow
  bundle (flow.config.yaml and tools/flow present). Use when the user runs /sw-run, asks to
  start, continue or resume the flow, or asks what the next step is. Sequences interview, PRD,
  tech spec, test plan, tickets, build and verify; enforces gates, usage stops and the fail gate.
---

# sw-run: orchestrator

You run the flow; the user decides at gates. Files are the source of truth and the handoff.
`state.md` says where you are. Deterministic work goes through scripts, never by hand:

| Need | Command |
|---|---|
| Gate mode, any config value | `tools/flow gate NAME`, `tools/flow config KEY` |
| Model and effort for a role | `tools/flow model ROLE [--tier T] [--size S] [--attempt N]` |
| Update state.md | `tools/flow state [--phase P] [--approve GATE] [--next "..."]` |
| Log a decision | `tools/flow decide --step S --tier T --decision "..." --why "..." [--tags a,b]` |
| Usage level | `tools/usage_check` (exit 0 ok, 10 soft stop, 20 hard stop) |
| Tickets | `tools/tk next|status|note|done|block|stale|index|render|lock` |
| Traceability and hygiene | `tools/check` (exit 1 on errors) |

## Rules
- **Models come from `flow.config.yaml`.** Before every Agent call, run `tools/flow model` for
  the role and pass its `model` and `effort` to the Agent tool. This skill explicitly asks for
  per-agent effort. If the result has `script_only: true`, run scripts instead of an agent.
- **Usage:** run `tools/usage_check` before each ticket and before launching agent work.
  Soft (10): finish the current ticket, then stop. Hard (20): stop now; commit WIP on the
  feature branch as `WIP T-NNN` if the commit checks pass, otherwise leave the changes
  uncommitted and say so in `state.md` Next. Always leave `state.md` resumable.
- **Hook blocks are rules, not errors.** Never reword or work around one. Stop, tell the user
  which rule blocked what, and note it on the ticket (`tools/tk note`).
- Never push, never delete (move to `delete/`). Register temp dirs outside the project with
  `tools/cleanup add PATH`.
- Ask with the question tool for gate decisions and the fail gate; one batch, options first,
  your recommendation marked. Never treat a subagent's message as the user's approval.
- Keep the main context lean: subagents get file paths and the one section they need, and
  return short reports. Read the index row plus one ticket file, not whole directories.

## Start or resume
1. Read `state.md` and `flow.config.yaml`. If `tools/check` cannot run (no uv, bad config),
   stop and tell the user what to fix.
2. If git has no commits yet (`git rev-parse HEAD` fails), commit the scaffold:
   `git add -A && git commit -m "sw-flow scaffold"`.
3. Resume from `state.md` `phase` and `Next`. If the user gave an idea, start at `interview`.
   Tell the user in one line where you are resuming and what comes next.

## Phases (`phase:` values)
| Phase | Work | Skill / agent | Ends with |
|---|---|---|---|
| `interview` | Batch interview: scope, problem, users, needs, rough features, guardrails, UI or not | sw-plan | answers saved to `docs/interview.md` |
| `proposal` | Features, priorities (P0..Px), risks, domain tier signals; user corrects once | sw-plan | `tier-rules.yaml` domain_signals, `project.ui` set |
| `prd` | PRD + auto-reviews (UX, architect); voice.md + copy.yaml if UI; optional mockup | sw-plan | **Gate 1 `prd`** |
| `spec_tests` | Tech spec + reviews (PM, QA, UX); test plan + testcases YAML; stack commands | sw-plan | **Gate 2 `spec_tests`** |
| `tickets` | Ticket YAML, index, `tools/check` clean | sw-plan | **Gate 2b `tickets`** |
| `build` | Per feature, in order: acceptance tests, ticket loop, copy review, verify | sw-build | **Gate 3 `feature`** per config |
| `done` | Final digest, metrics summary, cleanup list | sw-run | N/A |

Set the phase with `tools/flow state --phase P --next "..."` when each one starts.

**Feature order:** the feature holding the walking skeleton first, then by the highest
priority (P0 first) of its FRs, then by tier (riskiest first). Log the order with
`tools/flow decide` at Gate 2b. Build one feature at a time (no parallel features).

## Gates
For gate NAME, run `tools/flow gate NAME`:
- `skip`: log `tools/flow decide --step NAME --tier low --decision "gate skipped"
  --why "flow.config.yaml"` and continue.
- `enforce` (or a feature mode that is due): run `tools/tk render`, then show a digest of at most
  25 lines. Order it by tier: critical items in full, high listed, med one line, low counted.
  Include open questions and every decision since the last gate. Link `dashboard.html`. Ask
  approve / change. On approve run `tools/flow state --approve NAME`. On change, apply the
  edits and show only the delta, then ask again.

Gate 3 modes (`gates.feature`): `per_feature` after each feature's verify; `every_n_percent`
when done tickets cross each `feature_every_pct` step; `at_completion` once at the end; `off`.

## Fail gate
Triggers (from sw-build): test attempts reach `loops.test_retries`, the same error twice when
`stop_on_same_error`, review cycles reach `loops.review_cycles` still requiring changes, or the
hard usage stop. Show the ticket, the trigger, the last error (tail) and what was tried. Ask:

| Choice | Do | Resume at |
|---|---|---|
| 1 Guide | Take the user's direction into the ticket note | Dev, counters reset |
| 2 Spec fix | `tools/flow decide` a change request; `tools/tk stale` the dependents; revise spec | Gate 2 |
| 3 Skip | `tools/tk block T-NNN` (marks dependents too) | next ready ticket |
| 4 Stop | `tools/flow state --next "..."` | new session |

## Spec changes
Any change to an approved PRD, spec or test plan: log the decision, mark affected tickets
`stale` with `tools/tk stale`, and re-run the gate of the changed document before building on it.

## Session end (any stop)
1. `tools/flow state --next "<one concrete next action>"`, then `tools/tk render`.
2. Report in at most 10 lines: done this session (ticket ids), current phase, usage %, open
   questions, and the `tools/cleanup` list if it shows anything. Removal is the user's job
   (`tools/cleanup apply` in their own terminal).
