// Sounds synthesised in the page, the same on every call.
const FS = 48000;
const SECONDS = 10;
const PEAK = 0.5;
const TONE_HZ = 1000;
const TONE_PEAK = Math.SQRT2 * 10 ** (-35 / 20); // -35 dBFS RMS, the level of the reference voice
const SWEEP_LOW = 100;
const SWEEP_HIGH = 8000;
const SWEEP_FADE = 0.05; // s

// A tone rising from SWEEP_LOW to SWEEP_HIGH on a log scale.
function sweep() {
  const n = SECONDS * FS;
  const out = new Float32Array(n);
  const rate = Math.log(SWEEP_HIGH / SWEEP_LOW);
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    const phase = (2 * Math.PI * SWEEP_LOW * SECONDS * (Math.exp((rate * t) / SECONDS) - 1)) / rate;
    const fade = Math.min(1, t / SWEEP_FADE, (SECONDS - t) / SWEEP_FADE);
    out[i] = PEAK * fade * Math.sin(phase);
  }
  return out;
}

export function makeSample(name) {
  if (name !== 'sweep') throw new RangeError(`sample ${name}`);
  const left = sweep();
  return { left, right: left.slice(), sampleRate: FS };
}

// The left or right check of sound setup: 1 s of tone in that ear, nothing in the other.
export function checkTone(ear) {
  if (ear !== 'left' && ear !== 'right') throw new RangeError(`ear ${ear}`);
  const audio = { left: new Float32Array(FS), right: new Float32Array(FS), sampleRate: FS };
  for (let i = 0; i < FS; i++) audio[ear][i] = TONE_PEAK * Math.sin((2 * Math.PI * TONE_HZ * i) / FS);
  return audio;
}
