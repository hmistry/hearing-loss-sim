---
id: PRD-hearing-sim
type: prd
feature: hearing-sim
tier: critical
status: draft
version: 1
updated: 2026-12-08
tags: [ui, audio]
---
# PRD: Hearing Sim

## 1. Problem
People with normal hearing cannot picture what hearing loss sounds like. Family members mistake it for
inattention or "just turn it up", and students see audiograms without hearing what they mean.

## 2. Users
| Persona | Need | Context |
|---|---|---|
| Family or friend (primary) | Hear what a relative hears, no jargon | Phone or laptop, once or twice |
| Audiology student or educator (primary) | Hear a specific audiogram, show the numbers | Laptop, demos |
| Person with hearing loss (secondary) | Show others their loss; try aid settings | Has an audiogram |

## 3. Goals and non-goals
- Goals: see §6.
- Non-goals: diagnosis, hearing test, real-time (live) processing, frequency smearing or other distortion
  models, aid applied to already-impaired audio, recorded speech samples, saving profiles between visits.

## 4. Functional requirements
Audiogram bands: 125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000 Hz; -10 to 120 dB HL in 5 dB steps.

### FR-1: Built-in samples
- Priority: P0 | Tier: high | Feature: audio-input
- Acceptance:
  - AC-1: Given the page just opened, when the user picks a sample, then it is loaded and playable.
  - AC-2: Samples are synthesised in the page: speech-like voice, the same in noise, and a tone sweep.

### FR-2: Load an audio file
- Priority: P0 | Tier: high | Feature: audio-input
- Acceptance:
  - AC-1: Given a WAV, MP3 or M4A of up to 5 minutes, when chosen, then name and duration show and it plays.
  - AC-2: Given an unreadable or over-long file, when chosen, then a message says why and what to do, and
    the previously loaded audio stays.

### FR-3: Record from the microphone
- Priority: P0 | Tier: critical | Feature: audio-input
- Acceptance:
  - AC-1: Given permission is granted, when the user records and stops, then the recording is loaded.
    Elapsed time and input level show; recording stops by itself at 180 seconds. Browser echo
    cancellation, noise suppression and auto gain are off.
  - AC-2: Given the microphone is denied, missing or blocked for local files, then a message explains it
    file and sample input still work, and previously loaded audio stays. A silent take is reported.
  - AC-3: The microphone is released as soon as recording stops.

### FR-4: Hearing profiles
- Priority: P0 | Tier: high | Feature: profiles
- Acceptance:
  - AC-1: The user can choose Normal, Mild, Moderate, Severe, Age-related (high-frequency) or Noise
    damage (4 kHz notch), each with a one-line plain description. Age-related is preselected.
  - AC-2: When a preset is chosen, then both ears take its audiogram. Custom values are kept for the
    session and return when Custom is chosen again.

### FR-5: Hearing loss simulation
- Priority: P0 | Tier: high | Feature: simulation
- Acceptance (T = ear's threshold, L = input tone level, U = 100, all dB HL; steady tone at a band centre).
The tech spec fixes the digital-level to dB SPL constant, the dB SPL to dB HL table per band,
interpolation between bands and time constants.
  - AC-1: Given T < L < U and T > 0, then output level is (L − T) × U / (U − T), ±5 dB.
  - AC-2: Given L ≤ T, then output is inaudible (at or below 5 dB HL).
  - AC-3: Given T ≤ 0 or L ≥ U, then output matches input ±1 dB.
  - AC-4: Left and right ears are processed independently with their own thresholds.
  - AC-5: T above 90 is simulated as 90, and the screen says so.
  - AC-6: The user can set how loud the original scene is: soft (50), normal (65, default) or loud
    (80 dB SPL average); the clip is scaled to that level before processing, with one gain for both
    channels and a maximum boost so near-silent clips stay quiet.

### FR-6: Compare playback
- Priority: P0 | Tier: high | Feature: simulation
- Acceptance:
  - AC-1: The user can switch between Original and With hearing loss (and With hearing aid, once FR-9
    exists) during playback, keeping the position.
  - AC-2: When the profile or scene level changes during playback, then audio is reprocessed and resumes
    at the same position; a busy state shows while processing.
  - AC-3: A Stop control and the volume stay reachable during playback. A level indicator shows it is
    playing, with a note when the result may be nearly silent.

### FR-7: Safe output and volume setup
- Priority: P0 | Tier: critical | Feature: simulation
- Acceptance:
  - AC-1: For any input, profile, aid or tinnitus setting, including Original and check tones, no output
    sample exceeds -1 dBFS and short-term level stays at or below -10 dBFS RMS. Playback fades in.
  - AC-2: Before first playback one screen says to turn device volume down and use headphones, offers
    optional left and right check tones, and sets volume against a reference voice ("like someone
    talking next to you"). It can be skipped and reopened. Volume starts low.
  - AC-3: The page states that this is an illustration, not a medical or calibrated measurement, that
    changing volume changes the result, and that real hearing loss can also make sound unclear.

### FR-8: Custom audiogram
- Priority: P1 | Tier: high | Feature: audiogram
- Acceptance:
  - AC-1: An audiogram chart (frequency across, dB HL increasing downward) shows both ears, told apart by
    shape as well as colour. One ear is edited at a time; controls are 44 px; a touch on the chart picks the nearest band.
  - AC-2: The user can edit any point by drag, touch, keyboard or number entry; the profile becomes
    Custom and the next playback uses it.
  - AC-3: Entry is rounded to 5 dB; out-of-range or non-numeric entry is rejected with a message.
  - AC-4: "Copy left to right" (and reverse) copies all bands.

### FR-9: Hearing aid compensation
- Priority: P2 | Tier: critical | Feature: hearing-aid
- Acceptance:
  - AC-1: With the aid on, audio runs original → aid → impaired ear.
  - AC-2: Default gain per ear and band follows the NAL-R formula from that audiogram, never below 0 dB
    or above 50 dB; 125 Hz uses the 250 Hz constant and 8000 Hz the 6000 Hz one. A band with threshold ≤ 0 gets 0 dB, as does an
    ear with all thresholds ≤ 20.
  - AC-3: The user can adjust per-band gain per ear (0 to 50 dB) and compression ratio (1 to 3, default 1; kneepoint and timing in the tech spec), and
    reset
    to the automatic fit.
  - AC-4: The page says an aid cannot restore normal hearing.

### FR-10: Export
- Priority: P3 | Tier: med | Feature: extras
- Acceptance:
  - AC-1: The user can download the selected version (original, impaired or aided) as a stereo WAV that
    matches what plays, apart from the volume control.

### FR-11: Tinnitus
- Priority: P3 | Tier: critical | Feature: extras
- Acceptance:
  - AC-1: Off by default. When on, a tone is added to the impaired and aided versions, with pitch
    (1000 to 10000 Hz), level and ear (left, right, both).
  - AC-2: Tinnitus level starts low and never exceeds -20 dBFS; FR-7 AC-1 still holds.

### FR-12: Plain-first layout
- Priority: P1 | Tier: med | Feature: audiogram
- Acceptance:
  - AC-1: The first view offers sound, profile and play, with no dB figures or audiogram.
  - AC-2: Audiogram, dB values and aid settings open from clearly labelled expandable sections.

## 5. Non-functional requirements
- NFR-1: One .html file, at most 2 MB, working with the network off; a content security policy blocks all network requests.
- NFR-2: Audio stays in memory on the device; nothing is uploaded or stored.
- NFR-3: Current Chrome, Edge, Firefox, Safari, iOS Safari and Android Chrome; usable at 360 px width. Recording on phones needs
  the file served over HTTPS; opening it from phone storage is best-effort.
- NFR-4: Processing a 30 s clip takes at most 5 s on a laptop and 15 s on a phone. A 5-minute clip
  processes with progress and cancel, without freezing the page.
- NFR-6: Audio processing is plain functions on sample arrays, testable without a browser.
- NFR-5: WCAG 2.1 AA: keyboard operable, labelled controls, contrast.

## 6. Success metrics
| Metric | Target | How measured |
|---|---|---|
| Time to first comparison | Under 60 s for a first-time user | Hand walkthrough |
| Simulation accuracy | Tone levels within ±5 dB of FR-5 | Automated tests |

## 7. Risks and open questions
| Item | Tier | Note |
|---|---|---|
| Uncalibrated playback level | high | Mitigated by FR-7 setup and disclaimer |
| Loud output harms hearing | critical | FR-7 limiter; capped aid gain and tinnitus |
| Plausible but wrong simulation | high | FR-5 measurable criteria |
| Mic blocked on local files (mainly phones) | med | FR-3 AC-2; hosting over HTTPS avoids it |
| Synthetic voice is less convincing than speech | med | File and recording inputs cover real speech |
