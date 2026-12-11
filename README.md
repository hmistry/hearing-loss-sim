# Hearing Loss Simulator

A single web page that lets you hear speech and other sounds roughly as someone with hearing loss does,
with and without a hearing aid. It runs offline: no server, no account, and nothing leaves your device.

This is an educational illustration, not a medical or calibrated measurement or a fitting tool.

![The app: hearing loss profile, sound choice, hearing aid, playback and advanced settings](docs/hearing-loss-simulator-v1b.png)

## What it does
- **Their hearing:** presets by age, noise exposure or overall severity, or a custom audiogram.
- **The sound:** a recorded sentence, the same sentence in 4-talker babble (four noise steps), a tone sweep,
  your own audio file, or a recording from your microphone.
- **Hearing aid:** an automatic NAL-R fit with adjustable gain and compression.
- **Listen:** switch between the original and the simulated sound, seek, and download it as MP3.
- **Advanced:** scene loudness, separate left and right ears, tinnitus.

## Build and run
Needs Node.js.

```sh
npm install
npm run build      # writes dist/hearing-loss-simulator.html
```

Open `dist/hearing-loss-simulator.html` in a browser. The file is self-contained, so it can be shared as is.

## Develop
```sh
npx eslint .
node --test "tests/unit/**/*.test.js"
npx playwright install     # once
npx playwright test        # browser tests, against the built file
```

Source is in `src/`; the spec, tech design and test plan are in `docs/`.

## No sound?
Open `tools/safari-audio-test.html` in the affected browser before restarting it or changing settings.
Click the four buttons; the first one that stays silent shows where to look:

| Silent from | Likely cause |
|---|---|
| 1 (plain audio) | Browser or system settings: mute, Auto-Play, output device |
| 2 (Web Audio) | The browser's Web Audio output |
| 3 (48000 Hz) | The forced sample rate; compare with the output device's rate |
| 4 (app's path) | Buffer playback or the fade-in |
| None | Something specific to the app |

The grey log under the buttons records the context state, sample rate and signal level.

## Unverified constants
- NAL-R: the k constants for 750 Hz (-3) and 1500 Hz (1) are unconfirmed. RETSPL, the X term and the other k
  values match secondary sources only. 125 Hz reuses the 250 Hz constant and 8000 Hz the 6000 Hz one.
- Compression: kneepoint 50 dB SPL, reference 65 dB SPL and the smoothing times are design choices, not a
  published prescription.
