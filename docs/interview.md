---
id: interview
type: interview
feature: N/A
tier: med
status: draft
version: 1
updated: 2026-12-08
tags: []
---
# Interview

## Answers

### 1. Problem and users
- Normal-hearing people cannot tell what someone with hearing loss hears; this page lets them listen to it.
- Primary: family and friends (non-technical); audiology/education. Secondary: person with hearing loss.

### 2. Scope
- Input: existing audio file or live recording.
- Profiles: normal, common loss presets, custom audiogram; separate left/right.
- Simulation: per-frequency thresholds plus loudness recruitment. No frequency smearing.
- Hearing aid: included, lower priority, adjustable per-band gain and compression; compare original,
  impaired, aided (aid applied to original only, before the impaired ear).
- Extras: built-in samples, editable audiogram chart, WAV export, tinnitus simulation.
- Non-goals: anything not listed above.
- Success measure: proposed in the PRD.

### 3. Rough features
- See sw-run request: input, profiles, impaired playback, hearing aid.

### 4. Guardrails
- One offline .html, no network requests; audio never leaves the device. Source may be built into it.
- Desktop and mobile: current Chrome, Safari, Firefox, Edge, iOS, Android.

### 5. UI
- UI project. Plain language and presets first; dB HL, audiogram and fitting detail expandable.

### Appendix

Reference material for testing hearing or checking a hearing aid by ear. Use grammatical, low-predictability sentences (no guessing from context) rich in high-frequency consonants (s, f, th, sh, t, k).

#### Example sentences (listener repeats them)

High-frequency consonants (clarity; usually lost first):
- "The fresh fish sat on the thick white plate."
- "Six swift ships sailed past the south shore."
- "She took a sharp knife to slice the soft cheese."

Low context (speech in noise; in the style of QuickSIN and AzBio):
- "A bright blue bowl sat beside the green cup."
- "The tall boy threw a red ball over the fence."
- "Cold wind blew through the open back door."

Minimal pairs (are similar consonants distinct with the aid?):
- "Please pass the salt, not the malt."
- "He found a dime in the fine sand."
- "The cat sat near the hat on the mat."

#### Scoring sheet

- Stand 4–6 ft behind or beside the listener (no lip reading); speak at normal volume.
- 1 point per bold word repeated correctly. Score % = points × 2 (10 sentences) or × 4 (5 sentences).
- Use different sentences for each condition being compared, so they are not memorized.

1. "The **fresh fish sat** on the **thick plate**." (Score: ___ / 5)
2. "A **bright blue bowl** stood **beside** the **cup**." (Score: ___ / 5)
3. "**Six swift ships sailed** past the **shore**." (Score: ___ / 5)
4. "The **tall boy threw** a **red ball**." (Score: ___ / 5)
5. "**Cold wind blew** through the **open door**." (Score: ___ / 5)
6. "**She** took a **sharp knife** to **slice cheese**." (Score: ___ / 5)
7. "Two **black dogs ran** across the **wet grass**." (Score: ___ / 5)
8. "**Please pass** the **salt** near the **small spoon**." (Score: ___ / 5)
9. "The **fast train stopped** at the **third street**." (Score: ___ / 5)
10. "**Soft snow fell** on the **quiet town**." (Score: ___ / 5)

| Condition | Sentences | Words correct | Score (%) |
|---|---|---|---|
| Quiet, unaided | 1–5 | /25 | |
| Quiet, aided | 6–10 | /25 | |
| Background noise (TV/radio) | any 5 | /25 | |

Results: 90–100% strong clarity; 70–88% mild difficulty (check aid settings or book a hearing check); below 70% significant misses (see an audiologist or have the aid reprogrammed).

#### Speech-in-noise test

Six sentences over four-talker babble; SNR drops 5 dB per sentence, from +25 to 0 dB.

| Sentence # | Signal-to-Noise Ratio (SNR) | Example Speech vs. Noise (at 70 dB HL) | Listening Difficulty |
|---|---|---|---|
| Sentence 1 | +25 dB SNR | 70 dB speech / 45 dB babble | Very easy (similar to quiet) |
| Sentence 2 | +20 dB SNR | 70 dB speech / 50 dB babble | Easy |
| Sentence 3 | +15 dB SNR | 70 dB speech / 55 dB babble | Moderate |
| Sentence 4 | +10 dB SNR | 70 dB speech / 60 dB babble | Challenging |
| Sentence 5 | +5 dB SNR | 70 dB speech / 65 dB babble | Difficult |
| Sentence 6 | 0 dB SNR | 70 dB speech / 70 dB babble | Extremely difficult (equal volume) |

To build it:
1. Record four voices (ideally one male, three female) reading unrelated passages at a steady pace.
2. Cut pauses over 0.5 s, match loudness, and mix into one babble track.
3. Record target sentences (7–10 words, 3 s pause after each; the scoring sheet works) at a steady level, e.g. peaks near -12 dB.
4. Over six segments, raise the babble 5 dB per sentence: 25 dB below the voice down to equal level.

Example babble passages:

- Talker 1 (Female – Travel & Geography). Coastal towns along the Pacific Northwest experience dramatic shifts in tide levels twice every twenty-four hours, reshaping the shoreline between morning and late afternoon. Visitors walking along the rocky coves often notice tide pools teeming with sea anemones, small crabs, and colorful starfish clinging tightly to wet stones. Further inland, dense forests of Douglas fir and western red cedar block much of the direct sunlight, keeping the forest floor cool and damp even during the warmest weeks of July and August. Local trail guides frequently remind hikers to carry extra layers of clothing because coastal fog can roll over the ridges within minutes, dropping the temperature by fifteen degrees.
- Talker 2 (Male – History & Architecture). Early twentieth-century train stations were built not only as transit hubs but also as grand civic landmarks designed to welcome travelers arriving from distant cities. Architects favored high vaulted ceilings, wide arched windows, and durable limestone walls that could withstand decades of heavy foot traffic and soot from steam locomotives. Inside the main concourse, large mechanical departure boards clicked loudly whenever a schedule updated, echoing across polished marble floors. Although many of these historic terminals were later modernized to accommodate high-speed commuter rail lines, preservationists worked carefully to restore original brass fixtures and ornate plaster moldings.
- Talker 3 (Female – Cooking & Gardening). Growing fresh culinary herbs on a sunny kitchen windowsill requires well-draining soil, consistent watering, and occasional pruning to encourage fuller leaf growth. Basil and cilantro thrive when pinched back just above a pair of mature leaves, preventing the plants from flowering too early in the season. Woody perennial herbs such as rosemary, thyme, and oregano prefer slightly drier conditions between waterings and develop stronger aromatic oils when exposed to at least six hours of bright light each day. Harvesting small sprigs right before cooking preserves the delicate essential oils that give homemade sauces and roasted vegetables their vibrant flavor.
- Talker 4 (Female – Astronomy & Weather). Seasonal changes in the night sky occur gradually as Earth completes its annual orbit around the sun, bringing different constellations into view each month. During autumn evenings in the Northern Hemisphere, observers away from city lights can easily spot the bright stars of Pegasus high overhead while the summer triangle slowly sinks toward the western horizon. Clear, crisp nights following a cold front often provide the steadiest atmospheric conditions for viewing planets through a backyard telescope, as lower humidity reduces haze and shimmering distortion near the horizon.
