---
id: SPEC-hearing-sim
type: tech_spec
feature: hearing-sim
tier: critical
status: draft
version: 3
updated: 2026-12-10
tags: [ui, audio]
---
# Tech spec: Hearing Loss Simulator

## 1. Stack
| Choice | Why | Alternatives considered |
|---|---|---|
| Vanilla JS ES modules, no runtime deps | Small single file, nothing to fetch | React/Svelte: no benefit at this size |
| esbuild + `scripts/build.mjs` → `dist/hearing-loss-simulator.html` | Inlines JS, worker, CSS, copy | Hand-written one file: untestable DSP |
| Offline DSP in a Blob-URL Worker | Deterministic, testable in Node | Web Audio nodes: browser-dependent |
| `node --test`; Playwright for browser tests; ESLint | Little tooling | Vitest/Jest |
| devDependencies: esbuild, eslint, @playwright/test, yaml, lucide-static, @fontsource-variable/{figtree,newsreader} | Lockfile `package-lock.json` | N/A |

Commands: lint `npx eslint .`, test `node --test "tests/unit/**/*.test.js"`, build `npm run build`,
browser `npx playwright test`. Node 24.

## 2. Architecture
```
recording | sweep | file | mic → source {L,R @48 kHz} → scene scaling
   original: ──────────────────────→ makeup ─────────→ limiter → player (volume, fades)
   loss:     → hearing loss ──────→ makeup → +tinnitus → limiter → player / MP3
   aided:    → aid → hearing loss → makeup → +tinnitus → limiter → player / MP3
```
`src/dsp/` and `src/core/` are pure (no DOM, no Web Audio). `src/ui/` holds DOM, decode, mic, playback.
Recordings: `src/assets/audio/*.mp3` → base64 `__CLIPS__`, defined for the main bundle only (never the
worker), decoded once at start in `src/ui/clips.js` (`atob`, `decodeAudioData` at 48 kHz; no fetch).
Walking skeleton: build → voice sample → Age-related → worker render with limiter → toggle and play.

## 3. Interfaces
<api_design>
`Audio = {left: Float32Array, right: Float32Array, sampleRate: 48000}`. Functions never mutate input.
`Thresholds = number[11]` in BANDS order. Invalid arguments throw `RangeError`.

src/dsp/constants.js
- `BANDS` = [125,250,500,750,1000,1500,2000,3000,4000,6000,8000]
- `RETSPL` = [45,25.5,11.5,7.5,7,6.5,9,10,9.5,15.5,13] (TDH-39)
- `FS_SPL` = 100 (a signal of 0 dBFS RMS is 100 dB SPL). Tone level: dB HL = 20·log10(rms) + 100 − RETSPL.
- `PRESETS` = {normal,mild,moderate,severe,age,noise}: Thresholds (§4)

src/dsp/level.js
- `scaleToScene(audio, spl /*50|65|80*/) → Audio`: gated RMS (400 ms blocks, drop blocks more than 30 dB
  below the loudest), both channels together, one gain to reach spl−100 dBFS, boost at most 40 dB.

src/dsp/loss.js
- `lossOutputHL(L, T) → number | -Infinity`: Tc = min(T,90). Tc ≤ 0 or L ≥ 100: L. L ≤ Tc: -Infinity.
  Else (L−Tc)·100/(100−Tc).
- `simulateLoss(audio, {left, right}, onProgress?) → Audio` (same length). STFT 2048, hop 512, periodic Hann for
  analysis and synthesis, overlap-add divided by summed w². Bins belong to the band whose edges (geometric
  means of neighbours) hold them; ends extend to 0 and 24 kHz. One level and one gain per band, no
  interpolation: P_b = Σ|X_k|² (non-DC, non-Nyquist bins ×2) / (N·Σw²), smoothed (attack 5 ms, release
  50 ms, starts at the first frame's value); L = 10·log10(P_b) + 100 − RETSPL[b]; gain =
  10^((lossOutputHL(L,T_b) − L)/20), 0 for -Infinity. An ear with all T ≤ 0 is returned unchanged.
  Tone tests: no scene scaling, tone at a band centre, same T in all bands, measure away from the first
  and last 250 ms. Levels with L + RETSPL > 100 exceed 1.0 in floats, which is allowed before `limit`.

src/dsp/aid.js
- `nalrGains(thresholds) → number[11]`: X = 0.05·(H500+H1000+H2000); G = X + 0.31·H + k, clamped 0..50;
  k = [-17,-17,-8,-3,1,1,-1,-2,-2,-2,-2]. G = 0 where H ≤ 0; all 0 if every H ≤ 20.
- `applyAid(audio, {left:{gains,ratio}, right:{gains,ratio}}) → Audio`. Same STFT, bands and smoothing,
  one gain per band. L_spl = 10·log10(P_b) + 100. Kneepoint 50 dB SPL, gain referenced to 65:
  dB = G + (65 − max(L_spl,50))·(1 − 1/ratio), clamped 0..50. G = 0 gives 0 dB.

src/dsp/safety.js
- `limit(audio) → Audio`: non-finite samples become 0; samples over ±0.891 (-1 dBFS) are scaled
  down by a gain ramped in ahead of and out after the peak, never clipped; then gain
  reduction, ramped the same way, so that every 6000-sample window at any offset has RMS
  ≤ -10 dBFS (+0.01 dB) per channel. One gain curve for both channels (the louder one sets it). Shorter audio counts as one window. Quieter audio is unchanged.
- `addTinnitus(audio, {freq, levelDb, ear}) → Audio`: sine with peak levelDb dBFS. levelDb is clamped to
  -60..-20 and freq to 1000..10000.

src/dsp/render.js
- `render(source, settings, mode /*'original'|'loss'|'aided'*/, onProgress?) → Audio`: the §2 chain.
  All three modes are scene-scaled. Tinnitus is added only if enabled, to loss and aided.
  `onProgress(fraction 0..1)`. Silent input stays silent.

src/dsp/samples.js
- `makeSample('sweep') → Audio`, 10 s, 100 to 8000 Hz on a log scale, identical on every call. Other names
  throw. The old synthetic voice moves to `tests/helpers/` as a test signal.
- `checkTone('left'|'right') → Audio`: 1 s, 1 kHz, -35 dBFS before the playback makeup, other channel silent.
- Check tones and the reference voice ignore user settings and
  take the playback makeup (+14 dB, `MAKEUP_DB`), then `limit`: the tones play at -21 dBFS RMS.
- `setupSound('left'|'right'|'reference', voice) → Audio` (in render.js): reference is the first 6 s of
  `voice`, scaled to 65.

src/dsp/mix.js
- `mixBabble(voice, talkers /*Audio[]*/, snrDb) → Audio`, length of `voice`: talkers are summed (cut to that
  length), then one gain (no boost cap) puts the sum's gated RMS snrDb below the voice's, and the voice is
  added unchanged. SNR steps: 20, 15, 10, 5. `RangeError`: no talkers, a shorter talker ('talker_short'),
  differing sample rate, non-finite snrDb. Silent voice or silent sum returns the voice.
- level.js exports `gatedRms(audio) → number`: 400 ms back-to-back blocks, as `scaleToScene`.

src/core/mp3.js (replaces wav.js)
- `encodeMp3(audio, onProgress?) → Promise<ArrayBuffer>`: stereo, 256 kbps CBR, audio's sample rate (48000),
  by the bundled lamejs encoder (LGPL-3.0, bundled by esbuild). Float samples are clipped to 16 bit; no
  gain change. Encodes in blocks of 1152 frames and yields to the page between batches, so the busy
  indicator and Cancel keep working. `RangeError` on a non-finite or zero sample rate.
- `joinWithGap(first, second, seconds) → Audio`: first, then `seconds` of silence, then second; same sample
  rate (throws `RangeError` if they differ). Export = `joinWithGap(original, simulated, 3)`; both parts are
  the cached renders, so the limiter and sample rate are unchanged. A 180 s clip gives about 360 s.

src/core/state.js
- `initialSettings() → Settings` (§4)
- `selectProfile(settings, id /*preset id or 'custom'*/) → Settings`: preset fills both ears; 'custom'
  restores `custom` (or keeps current ears if none).
- `setThreshold(settings, ear, bandIndex, value) → Settings`: parses, rounds to 5, throws `RangeError`
  outside -10..120 or non-numeric; with `linkEars` sets both ears; profile becomes 'custom', `custom` is
  updated, aid gains refit.
- `setLinkEars(settings, bool, ear='left')`: turning it on with differing ears copies `ear`'s thresholds to both
  (profile 'custom', `custom` updated, aid gains refit) and playback re-renders; equal ears change only the flag.
- `setAidEnabled`, `setAidGain`, `setAidRatio`, `resetAid` likewise.
- `checkClip(durationSeconds)`: throws `RangeError('file_long')` above 180.

src/core/picture.js
- `SPEECH` (23) and `EVERYDAY` (13): `{id, hz, level /*dB HL*/, ling?}`, positions as in `mockups/v5/v5.js`.
- `heard(sound, settings) → boolean`: true if for either ear level + g > T, with T interpolated on log f
  (held at ends) and g = that ear's aid gain at hz (same interpolation) when the aid is enabled, else 0.
  Compression is ignored.

UI contract (browser tests). `data-testid`s: sample-voice, sample-noise, sample-sweep, file-input,
record, record-elapsed, source-info, noise-level (range 0..3, default 1), position (range, seconds),
position-time, error, setup, setup-skip, setup-done, setup-reopen, check-left,
check-right, reference, kind-{age|noise|overall|custom}, severity, profile-name, profile-desc,
picture-toggle (details, open by default, summary text from copy picture.title; holds view-{speech|every} and picture), view-{speech|every}, picture, sound-{id} (data-heard="true|false"), heard-count, scene-{soft|normal|loud},
mode-{original|processed}, play, stop, volume, meter, busy, cancel, quiet-note, advanced (details),
link-ears, ear-{left|right}, audiogram, band-{hz}, cap-note, disclaimer, made-note, aid-{off|on},
aid-note, record-level, no-sound-help, aid-gain-{hz} (selected ear), aid-ratio, aid-reset, tinnitus,
tinnitus-pitch, tinnitus-level, tinnitus-ear, export.
`window.__hearingSim = {getSettings(), getSource(), getRendered(mode), getPlayback() → {playing, mode,
position, volume}}`, read-only.
`error` carries `data-code`: file_read, file_long, memory, mic_denied, mic_missing, mic_unavailable,
mic_silent, unsupported, value_range, generic, recordings_failed. A failed or cancelled load keeps the previous source.

Player rules
- No audio before setup is completed or skipped; opening setup stops playback. Skip sets volume to 0.25.
- Volume slider 0..1 maps linearly to gain (at most 1) with a 50 ms ramp. Play, pause, stop and mode
  switches fade 50 ms; the old source ends before the new one starts. `play` toggles to pause.
- Setting changes apply on release, Enter or blur. The newest render supersedes older ones; old audio plays
  until the new one is ready. Cancel stops playback; stale audio is never played as the new setting.
- `mode-processed` plays `aided` when the aid is enabled, else `loss`; toggling the aid re-renders in place.
- Until decoded: Voice and Voice in noise tiles, Play, the bar (0:00 / 0:00) and the setup reference are
  disabled and `busy` shows "Preparing sound..." without Cancel. Choosing sweep, a file or a recording
  meanwhile enables Play and the bar. Decode failure shows error
  `recordings_failed`; sweep, file and record work; in setup the reference stays disabled, Ready and Skip
  work. A newer choice supersedes a pending one.
- Recordings: Voice 32.8 s ±0.2; every talker is at least 1 s longer. The noise step is UI state (default
  1 = Moderate), kept across tile switches; its slider shows only for Voice in noise. `getSource()` then
  returns the unscaled mix. The drop area is `data-testid="file-area"`.
- `controller.load(audio)` is a new sound (stopped, position 0). `controller.replace(audio)` is a noise step:
  clears the render cache, keeps position and playing/paused state; old audio plays until the new render.
  A mode toggle then waits for the new render too; Cancel stops at 0:00 and keeps the new source.
- `player.seek(seconds)` / `controller.seek(seconds)`: playing restarts there with the 50 ms fade; stopped or
  paused sets where Play starts; at or past the end it stops at 0. A position set before setup survives it.
  The total comes from the source, so the bar works before the first render. `position` has min 0, max =
  duration, step 0.1; `position-time` reads "m:ss / m:ss"; `aria-valuetext` uses `play.position_value`.
  Drag or held key only moves the readout (playback ticks do not move a held thumb); seek on release or
  keyup; arrow keys 5 s. A seek never starts or cancels a render: it moves the old audio or the pending
  start, and the new render starts from the latest position. A render that finishes after the old audio
  ended is cached, not played.
- A take with peak below -60 dBFS is `mic_silent`. `quiet-note` shows when the loss render's RMS is more
  than 30 dB below the original's.
</api_design>

## 4. Data model
<data_model>
Settings = {profile, linkEars:true, ears:{left,right: Thresholds}, custom:{left,right}|null, scene: 50|65|80,
aid:{enabled, left:{gains, ratio 1..3}, right}, tinnitus:{enabled:false, freq:4000, levelDb:-45, ear:'both'}}.
Default profile 'age', scene 65. Aid gains follow `nalrGains` until edited; any threshold or profile change refits, dropping edits.
Volume slider 0..1 after the limiter, default 0.25. Nothing is persisted.

| Preset | 125 | 250 | 500 | 750 | 1k | 1.5k | 2k | 3k | 4k | 6k | 8k |
|---|---|---|---|---|---|---|---|---|---|---|---|
| normal | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| mild | 25 | 25 | 25 | 30 | 30 | 35 | 35 | 40 | 40 | 45 | 45 |
| moderate | 40 | 40 | 40 | 45 | 45 | 50 | 50 | 55 | 60 | 60 | 65 |
| severe | 60 | 65 | 70 | 70 | 75 | 75 | 80 | 80 | 85 | 90 | 90 |
| age | 10 | 10 | 10 | 10 | 15 | 20 | 30 | 45 | 55 | 65 | 70 |
| noise | 5 | 5 | 5 | 10 | 10 | 10 | 15 | 40 | 60 | 40 | 20 |
</data_model>

## 5. FR mapping
| FR | Approach | Section | Tier |
|---|---|---|---|
| FR-1 | embedded recordings, mixBabble, makeSample | ui, mix, samples | high |
| FR-2 | `decodeAudioData` in a 48 kHz context; mono copied to both; checkClip | ui, state | high |
| FR-3 | getUserMedia (processing off), MediaRecorder, 180 s timer, tracks stopped on stop/error | ui | critical |
| FR-4 | PRESETS, selectProfile | state | high |
| FR-5 | scaleToScene, simulateLoss | level, loss | high |
| FR-6 | Cache source and 2 rendered versions (least recently used dropped); restart at position; seek | ui | high |
| FR-7 | limit in render; setup dialog; 50 ms fades; volume after limiter | safety, ui | critical |
| FR-8 | SVG chart + number inputs | ui, state | high |
| FR-9 | nalrGains, applyAid | aid | critical |
| FR-10 | encodeMp3 of render output, Blob download (audio/mpeg) | mp3 | med |
| FR-11 | addTinnitus | safety | critical |
| FR-12 | One column; Advanced in `<details>` | ui | med |
| FR-13 | picture.js; inline SVG chart shared with FR-8; AC-6: `<details open data-testid="picture-toggle">` with a `summary.title` like Advanced, wrapping the `.picture` block | picture, ui | high |

NFR-1: a build test checks each recording appears once. CSP `default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src
'unsafe-inline'; media-src blob:; font-src data:`. Build fails above 2 MB. NFR-4: progress per 100 frames; cancel
terminates the worker. NFR-5: native controls, visible focus, SVG points keyboard operable.
Every played or exported buffer is `limit` output. A 30 s render benchmark (≤ 5 s) is an acceptance test; the 33 s Voice sample is checked by hand.
Browser tests run Chromium, Firefox, WebKit and a 360 px viewport; phones are checked by hand.

## 6. Risks
| Risk | Tier | Mitigation |
|---|---|---|
| Unsafe level via a path that skips the limiter | critical | Player accepts only render output; test all modes |
| Per-band flat gain steps at band edges are audible | high | Overlap-add smooths; listening check; tones prototyped at 0.01 dB error |
| Per-band level reads lower for broadband sound | med | Accepted approximation; disclaimer |
| 5-min clip exhausts phone memory | med | Cache cap; error message on allocation failure |
| Page near the 2 MB limit (about 250 KB spare; lamejs about 150 KB) | high | Size check in build; embed once; fall back to a smaller encoder if over |
| MP3 padding gives slightly different lengths per browser | low | Tests allow ±0.2 s |
| iOS: file://, silent switch, gesture-only audio | med | Resume context on tap; NFR-3 HTTPS note |
| NAL-R k at 750/1500 Hz unconfirmed; RETSPL, X and other k match secondary sources only | med | State in README |

## 7. Style budget (UI only)
font sizes <= 4, input styles <= 2, colors <= 18 (adds ear red/blue and flag accents); UI code in `src`.
Build inlines the recordings (about 1.65 MB as base64, once), the Latin woff2 fonts as data URIs (about 100 KB), only the used icons, and the OFL and ISC
licence texts.

## 8. Open questions
N/A
