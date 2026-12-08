---
id: SPEC-{project}
type: tech_spec
feature: {project}
tier: {highest section tier}
status: draft
version: 1
updated: YYYY-MM-DD
tags: []
---
# Tech spec: {Project}

## 1. Stack
| Choice | Why | Alternatives considered |
|---|---|---|
Commands (mirror into flow.config.yaml `commands:` and CLAUDE.md): lint `{cmd}`, test `{cmd}`.

## 2. Architecture
{Components and data flow; one diagram if it helps. Name the walking skeleton.}

## 3. Interfaces
<api_design>
{CLI commands / endpoints / functions with inputs, outputs, errors. This is the contract the
acceptance agent tests against.}
</api_design>

## 4. Data model
<data_model>
{Entities, fields, types, constraints, file formats.}
</data_model>

## 5. FR mapping
| FR | Approach | Section | Tier |
|---|---|---|---|

## 6. Risks
| Risk | Tier | Mitigation |
|---|---|---|

## 7. Style budget (UI only)
font sizes <= {n}, input styles <= {n}, colors <= {n}; UI code in {paths}. Mirror to
flow.config.yaml `ui:`. Otherwise N/A.

## 8. Open questions
N/A
