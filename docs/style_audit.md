# Style audit: built page vs mockups/v5 (T-025)

Compared `dist/hearing-sim.html` with `mockups/v5/index.html` at 1100 px and 360 px (Chromium, Voice sample
loaded). No horizontal scroll in either. Page height: desktop 2145 px built vs 1981 mock; 360 px 2375 vs 2078.
Fixes stay inside the style budget (tech_spec §7: 4 font sizes, 2 input styles, 18 colours).

## Mismatches to fix
| ID | Where | Mock v5 | Built | Fix |
|---|---|---|---|---|
| M-1 | Selected segment in cards 1-3 (profile, speech/everyday, aid) | `--accent` navy fill, white 600 text | white pill, navy text | Fill `--accent`, text `--card`; Listen card keeps the white pill |
| M-2 | Profile name and note | Name serif `--t2` navy; note `--t4` mute | Name sans `--t3` bold; note `--t3` | Match type and colour |
| M-3 | "19 of 23 speech sounds heard" | Tinted `--soft` banner flush on top of the chart frame; number large serif `--t1`; label `--t3`; row of 23 turquoise/grey dashes below | Plain bold line, no banner, no dashes | Banner styles; the dashes need new markup in `src/ui/picture.js` / `main.js` (23 `<i>`, heard ones turquoise, others `--line`) |
| M-4 | Chart tick labels and notes | Tick labels `--t4` mute, regular; "Faded sounds are not heard." bold; Ling note `--t4` mute, 12 px above | Tick labels darker and bolder; notes regular, tight | Tick label colour and weight; note weight and spacing |
| M-5 | Selected sound tile | 2 px `--accent` border, `--soft` fill, `--accent` text | 1 px `--turq` border, white fill, `--stage` text | Match border, fill and text |
| M-6 | Listen meter and volume | Idle meter dots translucent white; volume fill and thumb white | Idle dots aqua; volume thumb and fill aqua | Dots `--veil`-style at level 0; slider white on the dark card |
| M-7 | Listen card bottom | Ends 12 px under the volume row | ~60 px blank under the controls (reserved status row) | Collapse the reserved height when the status text is empty |
| M-8 | Advanced card (collapsed) | 76 px tall | ~92 px tall, extra space under the summary | Remove the extra padding or margin |
| M-9 | 360 px segments | "Custom" and "Without hearing aid" never break mid-word | "Custo/m" breaks mid-word; "Without hearing aid" wraps to two lines | `overflow-wrap: normal` on segment buttons; smaller padding at 420 px and below; the longer aid label may wrap between words |

## Placement differences found in Hearing aid, Listen and Advanced (done in T-028..T-031, not T-025)
| ID | Card | Mock v5 | Built | Touches |
|---|---|---|---|---|
| P-1 | Hearing aid | One-line note only | Two note lines (compression help + limits) | copy |
| P-2 | Listen | Status line, meter, play, mode, volume row; nothing else | Also Stop, Sound setup, Download | Stop: PRD FR-4 AC; Sound setup: FR-7 AC-2 |
| P-3 | Advanced, Audiogram | "Same for both ears" first, then ear segment (blue Left, red Right, outlined selected); checkbox navy 26 px | Ear segment first, navy filled; turquoise 44 px checkbox | locked audiogram tests use testids only |
| P-4 | Advanced, aid fit | 11 vertical sliders with values above and band names below; Compression is a drop-down | 11 number boxes; Compression is a text box; Reset button | FR-9 AC-3; locked hearing-aid tests fill the text boxes |
| P-5 | Advanced, extras | "Extras" heading, tinnitus checkbox and note, Download audio button | Tinnitus checkbox only | FR-12 AC-2 (download is in Advanced); you keep Download in Listen |

## Not mismatches
- Footer: differs from the mock by design (T-024, D-030).
- Copy differences (e.g. "pick" vs "choose", "(circles)" in the legend, longer aid note) and the source note
  "Voice, 0:06": out of scope (copy, behaviour). Download stays in the Listen card by decision (D-032).
- P-1 aid note stays two lines (copy). P-2 Listen: T-028. P-3, P-5: T-031. P-4: T-030. File and record
  panels: T-029.

## Needs your call
- M-3 adds 23 small elements to the picture markup (visual only, no behaviour). Include it?
- "Voice in noise" tile: mock uses a people icon, built a waveform icon. Change the icon? (default: no)
