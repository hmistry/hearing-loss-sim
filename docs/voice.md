---
id: VOICE-hearing-sim
type: voice
feature: hearing-sim
tier: low
status: draft
version: 1
updated: 2026-12-08
tags: [ui]
---
# Voice and copy rules

- Tone: plain, calm, respectful of people with hearing loss. Address the user as "you".
- Capitalization: sentence case for buttons and titles.
- Glossary:

| Term | Use | Never |
|---|---|---|
| Person affected | "someone with hearing loss" | "impaired person", "sufferer" |
| Processed audio | "With hearing loss" | "processed", "impaired audio", "degraded" |
| Aided audio | "With hearing aid" | "fixed", "restored" |
| Threshold chart | "Audiogram (hearing test chart)" | |

- Error pattern: what happened + why (if known) + what to do next.
- Units: "dB HL", "Hz", "k"; only on chart axes and inside Advanced.
- All user-facing strings live in docs/copy.yaml; code references keys, not literals.
