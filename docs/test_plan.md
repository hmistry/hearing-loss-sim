---
id: TESTPLAN-hearing-sim
type: test_plan
feature: hearing-sim
tier: critical
status: draft
version: 2
updated: 2026-12-10
tags: [ui, audio]
---
# Test plan: Hearing Sim

## 1. Strategy
- Unit: by Dev, test-first (red check), `tests/unit/`, `node --test`, per ticket `test_requirements`.
- Acceptance: separate agent per feature, from PRD Given/When/Then + `<api_design>`; locked during Dev.
  DSP and state rules: `tests/acceptance/{feature}/*.test.js` (Node). UI rules:
  `tests/acceptance/{feature}/*.spec.js` (Playwright against `dist/hearing-loss-simulator.html`).
- Depth by tier: see flow.config.yaml `tests.depth_by_tier`.
- Smoke: `npm run build`, open the file, pick the Voice sample, press play.

## 2. Environment and tools
- Node 24; Playwright Chromium, Firefox, WebKit (`npx playwright install`, done at build start).
- Sound picture: heard/faded checked against hand-computed cases per profile.
- Signals are generated in tests (tones, noise, full-scale square); no audio fixtures except small
  WAVs written by a test helper. Mixing is tested in Node on generated signals; the embedded recordings are
  tested in the browser (lengths ±0.2 s).
- Locked tests that assume synthetic 6 s samples (audio-input samples, hearing-aid TC-025/028/098/099) are
  revised by the acceptance agent before Dev; browser helpers use the sweep or a short WAV for speed.
- Tone levels are measured as RMS of the middle of a 2 s tone.
- Microphone: Chromium fake media stream; denial and no-device by stubbing getUserMedia.
- Manual, once at the end: iPhone and Android over HTTPS, real mic, M4A and MP3 files, listening check,
  NFR-4 timing, 60 s walkthrough, the four noise steps by ear.

## 3. Cases
In `testcases/{feature}.yaml`.

## 4. Pass/fail gate
- All unit and acceptance tests pass; `tools/check` has no ERROR.
- Critical cases: edge and error paths covered.
- Runtime budget: full suite under 180 s.
