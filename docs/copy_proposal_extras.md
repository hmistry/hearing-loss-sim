# Extras copy fixes (T-023 proposal)

On hold until the user reviews it after all tickets are done. Source: extras copy review.

1. errors.tinnitus_value. Before: "Enter a number." After: "That is not a number. Type a number for the pitch or level, then press Enter." (add the allowed range once confirmed: pitch 1000-10000 Hz, level -60 to -20 dB; out-of-range values are clamped).
2. Export failure (no key today; src/ui/main.js ~492 falls through errorCode(), which returns only "memory" or "generic"). Before: a memory failure shows errors.memory ("That file is too large..."), wrong for a render. After: new key errors.export_failed "Could not prepare the download. Try a shorter file, or reload the page." and a memory variant "This audio is too large for this device to download. Use a shorter file."
3. extras.level and extras.pitch. Before: "Level" and "Pitch", no unit. After: "Level (dB HL)" and "Pitch (Hz)" only because the controls sit inside Advanced; confirm placement first.
4. extras.tinnitus_help. Before: "... This adds a similar tone to the hearing loss audio." ("processed" is banned; glossary term is "With hearing loss"). After: "Tinnitus is ringing that only the person hears. This adds a similar tone to the audio with hearing loss."
5. extras.export (optional). Before: "Download audio". After: "Download WAV".
6. link.download file name (src/ui/main.js ~499). Before: literal 'hearing-sim.wav'. After: acceptable as is; add a key only if file names are meant to be catalogued.

Not checked: extras.title ("Extras") use in code.

## Decisions (user review)
- 1 Tinnitus non-number error: apply as proposed.
- 2 Export errors: apply both; memory variant ends "Use a shorter audio file."
- 3 Units on Level and Pitch labels: apply.
- 4 Help wording "audio with hearing loss": apply.
- 5 Export button: "Download audio (WAV)".
- 6 File name as a copy key: apply, default file name "hearing-loss-sim.wav".
