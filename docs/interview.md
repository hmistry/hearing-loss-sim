---
id: interview
type: interview
feature: N/A
tier: med
status: draft
version: 1
updated: 2026-12-08
tags: []
---
# Interview

## Answers

### 1. Problem and users
- Normal-hearing people cannot tell what someone with hearing loss hears; this page lets them listen to it.
- Primary: family and friends (non-technical); audiology/education. Secondary: person with hearing loss.

### 2. Scope
- Input: existing audio file or live recording.
- Profiles: normal, common loss presets, custom audiogram; separate left/right.
- Simulation: per-frequency thresholds plus loudness recruitment. No frequency smearing.
- Hearing aid: included, lower priority, adjustable per-band gain and compression; compare original,
  impaired, aided (aid applied to original only, before the impaired ear).
- Extras: built-in samples, editable audiogram chart, WAV export, tinnitus simulation.
- Non-goals: anything not listed above.
- Success measure: proposed in the PRD.

### 3. Rough features
- See sw-run request: input, profiles, impaired playback, hearing aid.

### 4. Guardrails
- One offline .html, no network requests; audio never leaves the device. Source may be built into it.
- Desktop and mobile: current Chrome, Safari, Firefox, Edge, iOS, Android.

### 5. UI
- UI project. Plain language and presets first; dB HL, audiogram and fitting detail expandable.
