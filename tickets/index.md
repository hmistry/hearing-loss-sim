# Tickets Index

Generated: 2026-12-11T18:00:31Z

## audio-input

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-007 | Add noise and sweep samples | high | S | done | T-005 |
| T-008 | Load audio files | high | S | done | T-007 |
| T-009 | Record from the microphone | critical | M | done | T-008 |
| T-029 | File drop area and recorder like mockup v5 | med | M | done | T-025 |
| T-037 | Load the recorded Voice sample and 10 s sweep | high | M | done | N/A |
| T-038 | Voice in noise with four noise steps | high | M | done | T-037 |
| T-040 | Close the file drop area when another sound is chosen | med | S | done | N/A |
| T-041 | Highlight Your file and Record as soon as they are chosen | med | S | done | T-040 |
| T-043 | Make the file drop area usable from the keyboard | high | S | done | T-041 |

## audiogram

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-010 | Add audiogram number entry in Advanced | high | M | done | T-017 |
| T-011 | Add the editable audiogram chart | high | M | done | T-010 |
| T-021 | Apply audiogram copy review fixes | med | S | done | T-011 |
| T-031 | Audiogram controls order and checkbox style like mockup v5 | med | S | done | T-025 |
| T-042 | Copy the selected ear to both when Same for both ears is ticked | high | S | done | T-031 |

## extras

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-014 | Export WAV | med | S | stale | T-013 |
| T-015 | Add tinnitus simulation | critical | S | done | T-013 |
| T-023 | Apply extras copy review fixes | med | S | done | T-015 |
| T-026 | Export original, 3 s gap and simulated sound | med | S | stale | T-014 |
| T-034 | Tinnitus sliders and ear selector like mockup v5 | high | M | done | T-031 |
| T-035 | Tinnitus reset button | med | S | done | T-034 |
| T-044 | Export as 256 kbps MP3 instead of WAV | med | M | doing | T-013 |

## hearing-aid

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-012 | Implement NAL-R fit, compression and aided render | critical | M | done | T-010 |
| T-013 | Add hearing aid controls | critical | M | done | T-012, T-011 |
| T-022 | Apply hearing-aid copy review fixes | med | S | done | T-013 |
| T-030 | Aid fit sliders and compression drop-down like mockup v5 | high | M | done | T-025 |
| T-032 | Whole-dB aid fit, compression pills and note placement | high | M | done | T-030 |

## profiles

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-006 | Add hearing profile selection | high | M | done | T-005 |
| T-016 | Implement the sound picture data and heard rule | high | S | done | T-006 |
| T-017 | Draw the sound picture | high | M | done | T-016 |
| T-020 | Apply profiles copy review fixes | med | S | done | T-017 |
| T-033 | Overall slider labels aligned and blue like mockup v5 | med | S | done | T-025 |
| T-045 | Collapse and expand the Speech Banana Audiogram | med | S | done | T-017 |

## simulation

| ID | Title | Tier | Size | Status | Depends on |
|---|---|---|---|---|---|
| T-001 | Implement constants, scene scaling and hearing loss DSP | high | M | done | N/A |
| T-002 | Implement limiter and render chain | critical | M | done | T-001 |
| T-003 | Build the walking skeleton page | critical | M | done | T-002 |
| T-004 | Complete the player | critical | M | done | T-018 |
| T-005 | Add sound setup and safety notices | critical | S | done | T-004 |
| T-018 | Apply the visual design and page layout | med | M | done | T-003 |
| T-019 | Reset volume on setup Skip | high | S | done | T-005 |
| T-024 | Add copyright, version and build date to the footer | med | S | done | T-018 |
| T-025 | Match the page styling to mockup v5 | med | M | done | T-018 |
| T-027 | Fix silent audio in sound setup and playback | high | M | done | T-018 |
| T-028 | Listen card layout like mockup v5 | med | S | done | T-025 |
| T-036 | Scene loudness note | low | S | done | T-028 |
| T-039 | Add the progress bar with seek to Listen | high | M | done | T-037 |
