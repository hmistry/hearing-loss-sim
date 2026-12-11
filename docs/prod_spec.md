---
id: PRD-hearing-sim
type: prd
feature: hearing-sim
tier: critical
status: draft
version: 3
updated: 2026-12-10
tags: [ui, audio]
---
# PRD: Hearing Loss Simulator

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
  models, aid applied to already-impaired audio, saving profiles between visits.

## 4. Functional requirements
Audiogram bands: 125, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000 Hz; -10 to 120 dB HL in 5 dB steps.

### FR-1: Built-in samples
- Priority: P0 | Tier: high | Feature: audio-input
- Acceptance:
  - AC-1: The voice sample is loaded when the page opens; picking another sample loads it, playable.
  - AC-2: Voice is a recording of a woman reading sentences (about 33 s), embedded in the page. Tone sweep is
    synthesised in the page and lasts 10 s.
  - AC-3: Voice in noise is the Voice recording over four-talker babble (four embedded recordings, one gain
    for their sum), as long as the Voice recording. While it is chosen, a "Background noise" slider labelled like
    Overall shows Easy, Moderate (default), Challenging and Difficult: speech is 20, 15, 10 and 5 dB above the
    babble, each measured as in FR-5 AC-6. The scene level applies to the mix. A step applies on release and
    keeps the position, playing or paused, with the busy state of FR-6 AC-2.

### FR-2: Load an audio file
- Priority: P0 | Tier: high | Feature: audio-input
- Acceptance:
  - AC-1: Given a WAV, MP3 or M4A of up to 3 minutes, when chosen, then name and duration show and it plays.
  - AC-3: Choosing "Your file" opens a large dashed drop area below the sound tiles, with an upload icon,
    "Choose a file or drop it here" and the format and length limit; there is no browser file button. The area is
    reachable with Tab and opens the picker with Enter or Space, with a visible focus ring.
  - AC-2: Given an unreadable or over-long file, when chosen, then a message says why and what to do, and
    the previously loaded audio stays.
  - AC-4: The drop area closes when another sound tile is chosen; a file dropped on the card still loads.
  - AC-5: The chosen tile is highlighted at once, also Your file and Record before anything is loaded.

### FR-3: Record from the microphone
- Priority: P0 | Tier: critical | Feature: audio-input
- Acceptance:
  - AC-1: Given permission is granted, when the user records and stops, then the recording is loaded.
    Elapsed time and input level show; recording stops by itself at 180 seconds. Browser echo
    cancellation, noise suppression and auto gain are off.
  - AC-2: Given the microphone is denied, missing or blocked for local files, then a message explains it
    file and sample input still work, and previously loaded audio stays. A silent take is reported.
  - AC-3: The microphone is released as soon as recording stops, including when another sound is chosen.
  - AC-4: Choosing "Record" opens a dashed recorder below the sound tiles: a large round record button
    starts and stops, with level dots, elapsed time out of 3:00 and a hint that it stays on the device.

### FR-4: Hearing profiles
- Priority: P0 | Tier: high | Feature: profiles
- Acceptance:
  - AC-1: The user chooses Age, Noise, Overall or Custom, each with a name and one-line plain
    description. Overall shows a slider: Typical, Mild, Moderate, Severe, each label centred under its
    slider position. Age is preselected.
  - AC-2: When a preset is chosen, then both ears take its audiogram. Custom values are kept for the
    session and return when Custom is chosen again.
  - AC-3: Choosing Custom opens Advanced at the audiogram.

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
    channels and a maximum boost so near-silent clips stay quiet. A one-line note under the control says
    it is the loudness of the sound in the room, not the playback volume.

### FR-6: Compare playback
- Priority: P0 | Tier: high | Feature: simulation
- Acceptance:
  - AC-1: A two-way toggle switches between Original and With hearing loss during playback, keeping the
    position. With the hearing aid on, the second choice reads With hearing aid.
  - AC-2: When the profile or scene level changes during playback, then audio is reprocessed and resumes
    at the same position; a busy state shows while processing.
  - AC-3: Play toggles pause; Cancel stops a render in progress. Under the mode toggle, Sound setup and Download
    audio sit on one line, and the volume has its own full-width line below. A level indicator shows it is
    playing, with a note when the result may be nearly silent.
  - AC-4: Under the play button a progress bar shows the position and the total length (m:ss). The user can
    drag, tap or use the keyboard to move it, while playing or paused; playback carries on, or later starts,
    from there. A drag applies on release; arrow keys move 5 s. At the end, or after a new sound is chosen,
    playback is stopped at 0:00.

### FR-7: Safe output and volume setup
- Priority: P0 | Tier: critical | Feature: simulation
- Acceptance:
  - AC-1: For any input, profile, aid or tinnitus setting, including Original and check tones, no output
    sample exceeds -1 dBFS and short-term level stays at or below -10 dBFS RMS. Playback fades in.
  - AC-2: Before first playback one screen says to turn device volume down and use headphones, offers
    optional left and right check tones, and sets volume against a reference voice (the first
    6 s of the Voice recording, "like someone talking next to you"). It can be skipped and reopened. Volume starts low.
  - AC-3: Under the instructions, the page states that this is an illustration, not a medical or calibrated measurement, that
    changing volume changes the result, and that real hearing loss can also make sound unclear.

### FR-8: Custom audiogram
- Priority: P1 | Tier: high | Feature: audiogram
- Acceptance:
  - AC-1: An audiogram chart in Advanced has gridlines at all bands and 10 dB steps and titled axes
    (Pitch in Hz; Loudness in dB HL, increasing downward). Right ear is red circles, left ear blue
    crosses with a dashed line. Controls are 44 px; a touch picks the nearest band.
  - AC-2: The user can edit any point by drag, touch, keyboard or number entry; the profile becomes
    Custom and the next playback uses it.
  - AC-3: Entry is rounded to 5 dB; out-of-range or non-numeric entry is rejected with a message.
  - AC-4: "Same for both ears" is on by default: an edit sets that band in both ears. Off, only the
    selected ear changes. The checkbox sits above the Left/Right selector, whose labels are blue and red.
    Tinnitus sits under an "Extras" heading.
  - AC-5: Ticking it again copies the selected ear's (Left or Right) curve to both ears.

### FR-9: Hearing aid compensation
- Priority: P2 | Tier: critical | Feature: hearing-aid
- Acceptance:
  - AC-5: The hearing aid is switched on in step 3 (Without / With hearing aid).
  - AC-1: With the aid on, audio runs original → aid → impaired ear.
  - AC-2: Default gain per ear and band follows the NAL-R formula from that audiogram, never below 0 dB
    or above 50 dB and rounded to whole dB; 125 Hz uses the 250 Hz constant and 8000 Hz the 6000 Hz one. A band with threshold ≤ 0 gets 0 dB, as does an
    ear with all thresholds ≤ 20.
  - AC-3: The user can adjust per-band gain per ear (0 to 50 dB) with 11 vertical sliders (value above, band
    below) and choose a compression ratio of 1:1, 2:1 or 3:1 (default 1:1; kneepoint and timing in the tech
    spec) with a three-button selector like the scene level, and reset to the automatic fit with a button.
  - AC-4: The page says an aid cannot restore normal hearing.
  - AC-6: A one-line note says what compression does, under the compression selector in Advanced.

### FR-10: Export
- Priority: P3 | Tier: med | Feature: extras
- Acceptance:
  - AC-1: The user can download one stereo MP3 (256 kbps): the original sound, 3 s of silence, then the
    simulated sound (aided when the aid is on, else with hearing loss). Each part matches what plays,
    apart from the volume control and MP3 coding. The same file is downloaded whichever version is
    selected. WAV is no longer offered.

### FR-11: Tinnitus
- Priority: P3 | Tier: critical | Feature: extras
- Acceptance:
  - AC-1: Off by default. When on, a tone is added to the impaired and aided versions, with pitch
    (1000 to 10000 Hz), level and ear (left, right, both). Pitch and level are sliders that show their value;
    the ear is a three-button selector, followed by a Reset button that restores the default pitch, level
    and ear (tinnitus stays on). A one-line note says what tinnitus is.
  - AC-2: Tinnitus level starts low and never exceeds -20 dBFS; FR-7 AC-1 still holds.

### FR-12: Plain-first layout
- Priority: P1 | Tier: med | Feature: simulation
- Acceptance:
  - AC-1: One column: title "Hearing Loss Simulator", "Hear it their way", instructions, disclaimer,
    then 1 Their hearing, 2 The sound, 3 Hearing aid, Listen, Advanced (collapsed).
  - AC-2: Scene loudness, audiogram editing, aid fit and tinnitus are in Advanced; Download audio is in the
    Listen card.
  - AC-3: The footer's first line is "Made with AI. It can have mistakes."; the second has "© 2026 Hiren
    Mistry, Mei Phing Lie" on the left and "v1.0, built {build date}" on the right.

### FR-13: Sound picture
- Priority: P1 | Tier: high | Feature: profiles
- Acceptance:
  - AC-1: Step 1 shows a chart with both ears' thresholds, styled as FR-8 AC-1, with tabs Speech sounds
    (23, within a speech banana; Ling Six circled) and Everyday sounds (13).
  - AC-2: A sound is heard if either ear's threshold at its pitch is below its level. Others fade, and the
    chart says "Faded sounds are not heard".
  - AC-3: A count "n of m ... heard" matches the unfaded sounds and updates with any threshold change.
  - AC-4: With the hearing aid on, each ear's aid gain at that pitch is added to the sound's level.
  - AC-5: The list of heard and missed sounds is available to screen readers.
  - AC-6: In step 1 the sound picture (tabs, count, chart, legend, notes) sits under a header "Speech
    Banana Audiogram" that collapses and expands it, styled and operated like the Advanced header
    (chevron, click, Enter, Space). Starts expanded. The preset buttons, severity slider and profile text
    stay visible. The chart and list keep their state while collapsed.

## 5. Non-functional requirements
- NFR-1: One .html file, at most 3 MB, working with the network off; a content security policy blocks all network requests.
- NFR-2: Audio stays in memory on the device; nothing is uploaded or stored.
- NFR-3: Current Chrome, Edge, Firefox, Safari, iOS Safari and Android Chrome; usable at 360 px width. Recording on phones needs
  the file served over HTTPS; opening it from phone storage is best-effort.
- NFR-4: Processing a 30 s clip takes at most 5 s on a laptop and 15 s on a phone. A 3-minute clip
  processes with progress and cancel, without freezing the page.
- NFR-6: Audio processing is plain functions on sample arrays, testable without a browser.
- NFR-5: WCAG 2.1 AA: keyboard operable, labelled controls, contrast.
- NFR-7: Visual design follows `mockups/v5` (where it differs from this PRD, the PRD wins): blue,
  turquoise and yellow; Newsreader and Figtree in four sizes; Lucide line icons; all embedded.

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
| Sound picture positions are approximate (one point per sound, from a school chart) | high | Audiologist check before teaching use |
| Embedded recordings and the MP3 encoder (FR-10) bring the page close to the NFR-1 size limit | med | Build fails above 3 MB |
