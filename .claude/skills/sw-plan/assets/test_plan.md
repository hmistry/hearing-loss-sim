---
id: TESTPLAN-{project}
type: test_plan
feature: {project}
tier: {highest case tier}
status: draft
version: 1
updated: YYYY-MM-DD
tags: []
---
# Test plan: {Project}

## 1. Strategy
- Unit: by Dev, test-first (red check), per ticket `test_requirements`.
- Acceptance: separate agent per feature, from PRD Given/When/Then + `<api_design>`; locked
  during Dev (`tests/acceptance/{feature}/`).
- Depth by tier: see flow.config.yaml `tests.depth_by_tier`.
- Smoke: {the one command that proves the app starts}.

## 2. Environment and tools
{Runner, fixtures, test data, what is mocked and why.}

## 3. Cases
In `testcases/{feature}.yaml` (one file per feature). This doc holds strategy only.

## 4. Pass/fail gate
- All unit and acceptance tests pass; `tools/check` has no ERROR.
- Critical cases: edge and error paths covered.
- Runtime budget: full suite under {n} s.
