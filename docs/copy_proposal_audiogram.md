# Audiogram copy fixes (T-021 proposal)

On hold until the user reviews it after all tickets are done. Source: audiogram copy review.

1. aria-valuetext (src/ui/main.js:146). Before: "Hz" and "dB HL" hardcoded in code. After: new key audiogram.value_text "{hz} Hz, {db} dB HL", filled from code.
2. Same place. Before: "1000 Hz" in the chart but "1k" on band labels. After: one form in both, e.g. "1 kHz" or "1k".
3. Band labels (src/ui/layout.js:38). Before: "k" suffix and hz/1000 built in code. After: key audiogram.band_k "{n}k".
4. Band inputs (src/ui/layout.js:38). Before: visible label "250", no aria-label. After: aria-label from key audiogram.band_label "{hz} Hz".
5. audiogram.scene_hint. Before: "Drag on the chart or type values (dB HL)." After: "Drag on the chart, use the arrow keys, or type values in dB HL."
6. errors.value_range. Before: "Enter a number from -10 to 120." After: "That value is outside the range. Enter a number from -10 to 120 dB HL."
7. errors.value_range bounds. Before: -10 and 120 in copy and in src/ui/audiogram.js:5. After: template with {lo} and {hi} filled from MIN_THRESHOLD and MAX_THRESHOLD, so they cannot drift.
8. audiogram.capped (optional). Before: "Losses above 90 dB HL are simulated as 90." After: "Losses above 90 dB HL are simulated as 90. Enter a lower value to hear the full setting."
9. Ear selector (src/ui/layout.js:74). Before: audiogram.left/right and extras.ear_left/ear_right hold the same strings. After: keep one pair, point both uses at it.
10. Ear group (src/ui/layout.js:74). Before: aria-labelledby the chart title, read as "Audiogram, Left". After: aria-label from extras.ear "Ear".

No change: audiogram.title, audiogram.link, left/right tone, glossary terms.

## Decisions (user review)
- 1-4 Value text, "1k" form in both places, band_k key, band aria-label: apply (use the "1k" form).
- 5 Scene hint: apply.
- 6 Range error: apply.
- 7 Range template with {lo} and {hi}: apply.
- 8 Cap note next step: apply.
- 9 One pair of ear strings: apply.
- 10 "Ear" group label: apply.
