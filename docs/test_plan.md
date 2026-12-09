---
id: TESTPLAN-hearing-sim
type: test_plan
feature: hearing-sim
tier: critical
status: draft
version: 1
updated: 2026-12-08
tags: [ui, audio]
---
# Test plan: Hearing Sim

## 1. Strategy
- Unit: by Dev, test-first (red check), `tests/unit/`, `node --test`, per ticket `test_requirements`.
- Acceptance: separate agent per feature, from PRD Given/When/Then + `<api_design>`; locked during Dev.
  DSP and state rules: `tests/acceptance/{feature}/*.test.js` (Node). UI rules:
  `tests/acceptance/{feature}/*.spec.js` (Playwright against `dist/hearing-sim.html`).
- Depth by tier: see flow.config.yaml `tests.depth_by_tier`.
- Smoke: `npm run build`, open the file, pick the voice sample, press play.

## 2. Environment and tools
- Node 24; Playwright Chromium, Firefox, WebKit (`npx playwright install`, done at build start).
- Sound picture: heard/faded checked against hand-computed cases per profile.
- Signals are generated in tests (tones, noise, full-scale square); no audio fixtures except small
  WAVs written by a test helper.
- Tone levels are measured as RMS of the middle of a 2 s tone.
- Microphone: Chromium fake media stream; denial and no-device by stubbing getUserMedia.
- Manual, once at the end: iPhone and Android over HTTPS, real mic, M4A and MP3 files, listening check,
  NFR-4 timing, 60 s walkthrough.

## 3. Cases
In `testcases/{feature}.yaml`.

## 4. Pass/fail gate
- All unit and acceptance tests pass; `tools/check` has no ERROR.
- Critical cases: edge and error paths covered.
- Runtime budget: full suite under 180 s.
