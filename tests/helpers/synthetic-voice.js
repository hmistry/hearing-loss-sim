// A speech-like test signal (the page's synthetic voice until T-037). Seeded, so every call gives the same audio.
const FS = 48000;
const SECONDS = 6;
const SYLLABLE = 0.25;
const PITCH = 120;
const PEAK = 0.5;
// F1, F2, F3 in Hz of ah, ee, oo, eh, oh.
const VOWELS = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410]];
const FORMANT_WIDTHS = [90, 110, 170];
const FORMANT_LEVELS = [1, 0.5, 0.25];
const BURSTS = [3500, 5000, 6500]; // t, sh and s-like noise
const NOISE_SNR = 5; // dB, voice over the background noise
const NOISE_SEED = 2;

function random(seed) {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}

// Two-pole resonator with unit gain at 0 Hz.
function resonator(freq, width) {
  const r = Math.exp((-Math.PI * width) / FS);
  const b = 2 * r * Math.cos((2 * Math.PI * freq) / FS);
  const c = -r * r;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = (1 - b - c) * x + b * y1 + c * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
}

const hann = (t) => (t <= 0 || t >= 1 ? 0 : 0.5 - 0.5 * Math.cos(2 * Math.PI * t));

// Glottal pulses with a falling pitch in each phrase.
function pulses(n) {
  const out = new Float64Array(n);
  let phase = 0;
  let glottis = 0;
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    phase += (PITCH * (1.15 - 0.1 * (t % 2) + 0.02 * Math.sin(2 * Math.PI * 5 * t))) / FS;
    const pulse = phase >= 1 ? 1 : 0;
    phase %= 1;
    glottis = pulse + 0.95 * glottis; // softens the pulse, as the vocal folds do
    out[i] = glottis;
  }
  return out;
}

function voice() {
  const n = SECONDS * FS;
  const noise = random(1);
  const source = pulses(n);
  const out = new Float32Array(n);
  const size = SYLLABLE * FS;
  for (let s = 0; s * size < n; s++) {
    if (s % 8 === 7) continue; // pause between phrases
    const filters = VOWELS[(s * 3) % VOWELS.length].map((f, k) => resonator(f, FORMANT_WIDTHS[k]));
    const burst = resonator(BURSTS[s % BURSTS.length], 1500);
    for (let j = 0; j < size && s * size + j < n; j++) {
      const i = s * size + j;
      const vowel = hann((j / size - 0.2) / 0.8);
      const consonant = s % 4 === 2 ? 0 : hann(j / size / 0.3);
      let sum = 0;
      for (let k = 0; k < filters.length; k++) sum += FORMANT_LEVELS[k] * filters[k](source[i]);
      const hiss = burst(noise());
      out[i] = vowel * sum + 0.8 * consonant * hiss;
    }
  }
  const peak = out.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  return out.map((v) => (v * PEAK) / peak);
}

// Speech-shaped background: white noise through two low-pass stages, scaled to sit SNR dB below the voice.
function voiceInNoise() {
  const speech = voice();
  const noise = random(NOISE_SEED);
  const hiss = new Float32Array(speech.length);
  let a = 0;
  let b = 0;
  for (let i = 0; i < hiss.length; i++) {
    a += 0.1 * (noise() - a);
    b += 0.2 * (a - b);
    hiss[i] = b;
  }
  const rms = (x) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
  const gain = rms(speech) / 10 ** (NOISE_SNR / 20) / rms(hiss);
  const mix = speech.map((v, i) => v + gain * hiss[i]);
  const peak = mix.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  return mix.map((v) => (v * PEAK) / peak);
}

const KINDS = { voice, noise: voiceInNoise };

// 'voice' (6 s) or 'noise' (the voice over noise), as stereo audio.
export function syntheticSample(name) {
  const left = KINDS[name]();
  return { left, right: left.slice(), sampleRate: FS };
}
