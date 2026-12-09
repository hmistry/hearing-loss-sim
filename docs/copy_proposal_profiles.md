# Profiles copy fixes (T-020 proposal)

On hold until the user reviews it after all tickets are done. Source: profiles copy review.

Before/after (source: copy review of profiles; keys in docs/copy.yaml unless a file is given).
1. Speech sound names (src/ui/picture.js:70 uses the raw id, no copy keys). Before: "z", "ee", "oo",
   "ng" in chart labels, Heard/Not heard lists and aria-labels ("ee, heard"). After: add picture
   keys per sound and use text[sound.id] for both kinds. Proposed list names (chart label may
   stay the short id): z "z as in zoo", v "v as in van", ee "ee as in see", j "j as in jam",
   oo "oo as in moon", b "b as in bat", d "d as in dog", m "m as in map", n "n as in net",
   ng "ng as in sing", ah "ah as in father", o "o as in go", l "l as in leg", r "r as in red",
   p "p as in pat", h "h as in hat", g "g as in gun", ch "ch as in chair", sh "sh as in ship",
   k "k as in cat", f "f as in fish", s "s as in sun", th "th as in thin".
2. Severity slider aria-label (src/ui/layout.js:24). Before: profile.overall "Overall" (names the
   group). After: new key profile.severity "Severity".
3. Slider ticks and names. Before: profile.normal "Typical" but profile.normal_name "Typical
   hearing". After: one term for both, "Typical hearing" proposed.
4. picture.ling. Before: "Circled: the Ling Six sounds (m, oo, ah, ee, sh, s) that audiologists use
   for quick hearing checks." After: "Circled on the chart: the Ling Six sounds (m, oo, ah, ee,
   sh, s), a quick hearing check used by audiologists." (optional)
5. picture.watch. Before: "Watch". After: "Ticking watch".
6. picture.drip. Before: "Tap drip". After: "Dripping tap".
7. picture.band. Before: "Band". After: "Live band".
8. picture.right / picture.left legend. Before: "Right ear" / "Left ear". After: "Right ear
   (circles)" / "Left ear (crosses)" for readers who cannot tell colours apart. (optional)
9. picture.faded. Before: "Faded sounds are not heard." After: "Faded sounds are not heard at this
   loss. Move the sliders to hear more." (optional)
Checks with no change: capitalization, glossary, count strings, profile name/desc lookups.
Note: changing 5 to 7 renames sounds, so check the label placement test (TC-131) still passes.

## Decisions (user review)
- 1 Speech sound names: skip.
- 2 Severity slider label: apply ("Severity").
- 3 Typical: apply "Typical hearing" for ticks and names.
- 4 Ling note: apply.
- 5, 6, 7 Ticking watch, Dripping tap, Live band: apply.
- 8 Legend shapes: apply.
- 9 Faded note: skip.
