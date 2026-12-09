# Hearing-aid copy fixes (T-022 proposal)

On hold until the user reviews it after all tickets are done. Source: hearing-aid copy review.

1. aid.limits. Before: uses "cannot restore normal hearing"; "restore" is on the voice.md Never list for aided audio. After: "A hearing aid helps, but it cannot return hearing to normal."
2. aid.without. Before: "Without". After: "Without hearing aid".
3. aid.range_hint and aid.compression_help. Before: ratio is "1 to 3" in one and "1 : 1" in the other. After: "Gain 0 to 50 dB. Ratio 1:1 to 3:1." and "Compression boosts quiet sounds more than loud ones. 1:1 is off; higher is stronger."
4. play.now_aided. Before: "hearing loss with a hearing aid". After: "Playing: with hearing loss and hearing aid".
5. Mode button (src/ui/main.js:253). Before: "With hearing loss" is relabelled to play.aided "With hearing aid" when the aid is on, so two controls share one label. After: keep play.loss in that button and drop the swap, or confirm the swap is wanted (TC-104 expects the swap, so this needs the acceptance test changed first).
6. errors.aid_gain_range. Before: "Enter a gain from 0 to 50 dB." After: "That gain is outside 0 to 50 dB. Enter a value from 0 to 50 dB."
7. errors.aid_ratio_range. Before: "Enter a ratio from 1 to 3." After: "That ratio is outside 1:1 to 3:1. Enter a value from 1:1 to 3:1."
8. play.player (YAML alias of play). Before: shares the object, so edits to play.* change player.*. After: copy the keys so they cannot drift, or keep the alias for tests only.
9. aid.fit_hint (low priority). Before: "Automatic from the audiogram (NAL-R)." After: "Set automatically from the audiogram (NAL-R formula)."
10. aria-valuetext literal (src/ui/main.js:156). Same as T-021 item 1; do it once.

No change: aid.range_hint units (inside Advanced), README unverified-constants note (developer-facing), aid controls literals (none found).

## Decisions (user review)
- 1 Limits wording: apply.
- 2 "Without hearing aid": apply.
- 3 Ratio format 1:1 to 3:1: apply.
- 4 Now-playing text: apply.
- 5 Mode button label swap: keep the swap (no change; TC-104 stays).
- 6 Gain error: apply.
- 7 Ratio error: apply.
- 8 Copy player keys instead of the YAML alias: apply.
- 9 Fit hint: apply.
- 10 aria-valuetext: covered by T-021 items 1-4.
