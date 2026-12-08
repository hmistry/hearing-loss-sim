---
id: PRD-{project}
type: prd
feature: {project}
tier: {highest FR tier}
status: draft
version: 1
updated: YYYY-MM-DD
tags: []
---
# PRD: {Project}

## 1. Problem
{One paragraph. Quantify: who, how often, what it costs.}

## 2. Users
| Persona | Need | Context |
|---|---|---|

## 3. Goals and non-goals
- Goals: {measurable outcomes}
- Non-goals: {explicit}

## 4. Functional requirements
One block per FR. Tier from tier-rules.yaml (highest signal). Acceptance criteria feed the
acceptance tests directly.

### FR-1: {title}
- Priority: P0 | Tier: high | Feature: {feature-slug}
- Acceptance:
  - AC-1: Given {state}, when {action}, then {observable result}
  - AC-2: Given ..., when ..., then ...

## 5. Non-functional requirements
- NFR-1: {performance, reliability, privacy, accessibility; with a number}

## 6. Success metrics
| Metric | Target | How measured |
|---|---|---|

## 7. Risks and open questions
| Item | Tier | Note |
|---|---|---|
