# Hearing Loss Simulator

Offline single-file page that simulates hearing loss and hearing aids. Build with `npm run build` to
`dist/hearing-sim.html`; lint `npx eslint .`; test `node --test "tests/unit/**/*.test.js"`.

## Unverified constants
This is an educational simulation, not a fitting tool.
- NAL-R: the k constants for 750 Hz (-3) and 1500 Hz (1) are unconfirmed. RETSPL, the X term and the other k
  values match secondary sources only. 125 Hz reuses the 250 Hz constant and 8000 Hz the 6000 Hz one.
- Compression: kneepoint 50 dB SPL, reference 65 dB SPL and the smoothing times are design choices, not a
  published prescription.
