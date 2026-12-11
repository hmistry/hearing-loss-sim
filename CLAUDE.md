# CLAUDE.md

## Project
Hearing Loss Simulator: offline single-file page that simulates hearing loss and hearing aids. Built with the sw-flow idea-to-build flow: run `/sw-run` to start or resume.

## Stack
Vanilla JS ES modules in `src/` (`dsp/`, `core/` pure), built by `npm run build` to `dist/hearing-loss-simulator.html`.
Lint `npx eslint .`; test `node --test "tests/unit/**/*.test.js"`; browser `npx playwright test`.
Mirror lint and test in `flow.config.yaml` `commands:` so the commit hook runs them.

## Structure
```
docs/        prod_spec.md, tech_spec.md, test_plan.md (+ voice.md, copy.yaml for UI)
testcases/   {feature}.yaml
tickets/     index.md, index.json, {feature}/T-NNN.yaml
tests/       unit tests; tests/acceptance/{feature}/ (locked after the acceptance agent writes it)
mockups/     visual deliverables only
tools/       tk, check, flow, usage_check, cleanup, statusline, hooks (sw-flow)
state.md     phase, approved gates, one-line next action
decisions.jsonl, metrics.jsonl   append-only logs
flow.config.yaml, tier-rules.yaml   flow settings (this project's models live here)
delete/      files moved here instead of deleted
```

## Rules
- Follow the sw-run flow and gates. Ask when unclear; never pick between interpretations silently.
- Tickets: one at a time, branch per feature, commit per ticket. Never push.
- Use `tools/tk` for ticket status and notes, `tools/flow` for config, models, state and
  decisions. Do not hand-edit generated files (tickets/index.*, dashboard.html).
- Writing: reference IDs instead of restating, deltas not recaps, `N/A` for empty sections,
  no revision history in docs. Ticket note max 140 chars. Log lines max 120 chars.
- Tests: Dev writes unit tests first and confirms they fail. Acceptance tests are written by a
  separate agent and never edited during Dev. Every test traces to an AC or test-case id.

## Safety
- Never delete files: move them to `delete/`. No `rm`, `rmdir`, `unlink`.
- Never run `git push`, `git reset --hard`, `git clean`, `sudo`, `curl | sh`. Never read `.env`,
  `~/.ssh` or credentials.
- A hook block is a project rule, not an error: do not reword or work around it. Stop, ask
  the user, and note it in the ticket.
- Register temp dirs created outside the project with `tools/cleanup add PATH`; never delete them.
- Stop at a ticket boundary at the usage soft stop (`tools/usage_check`). Save state in `state.md`.
