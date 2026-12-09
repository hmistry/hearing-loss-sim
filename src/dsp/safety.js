// Last stage before playback or export: protects the listener's hearing.
const CEILING = 0.891; // -1 dBFS
const WINDOW = 6000;
const MAX_POWER = 10 ** (-10 / 10); // -10 dBFS RMS
const RAMP_STEP = 1 / 2400; // largest gain change per sample: 50 ms from 0 to 1

const clamp = (v) => (Number.isFinite(v) ? Math.max(-CEILING, Math.min(CEILING, v)) : 0);

// A window with too much energy needs gain <= sqrt(allowed / energy). Each sample gets the smallest need of
// all the windows that hold it, so every window ends up within the limit.
function windowGains(x) {
  const n = x.length;
  const size = Math.min(WINDOW, n);
  const allowed = MAX_POWER * size;
  const gain = new Float32Array(n);
  // Sliding minimum: a ring queue of window starts, their needs ascending from head to tail.
  const starts = new Int32Array(size);
  const needs = new Float64Array(size);
  let head = 0;
  let tail = 0;
  let energy = 0;
  for (let i = 0; i < size; i++) energy += x[i] * x[i];
  for (let i = 0; i < n; i++) {
    if (head < tail && starts[head % size] <= i - size) head++;
    if (i <= n - size) {
      if (i > 0) energy += x[i + size - 1] * x[i + size - 1] - x[i - 1] * x[i - 1];
      const need = energy > allowed ? Math.sqrt(allowed / energy) : 1;
      while (tail > head && needs[(tail - 1) % size] >= need) tail--;
      starts[tail % size] = i;
      needs[tail % size] = need;
      tail++;
    }
    gain[i] = needs[head % size];
  }
  return gain;
}

// Ramps only ever lower the gain: back out after a loud part, and in ahead of it.
function rampDown(gain) {
  for (let i = 1; i < gain.length; i++) gain[i] = Math.min(gain[i], gain[i - 1] + RAMP_STEP);
  for (let i = gain.length - 2; i >= 0; i--) gain[i] = Math.min(gain[i], gain[i + 1] + RAMP_STEP);
}

// One gain curve for both channels, so the balance between the ears is kept: the louder one sets it.
function applyGain(l, r, gain) {
  for (let i = 0; i < gain.length; i++) {
    l[i] *= gain[i];
    r[i] *= gain[i];
  }
}

export function limit({ left, right, sampleRate }) {
  if (left.length !== right.length) throw new RangeError('channel lengths');
  const finite = (v) => (Number.isFinite(v) ? v : 0);
  const l = Float32Array.from(left, finite);
  const r = Float32Array.from(right, finite);
  // Peaks first: a peak over the ceiling is scaled down with a ramp, not clipped, so loud audio is not distorted.
  const peak = new Float32Array(l.length);
  for (let i = 0; i < peak.length; i++) {
    const loudest = Math.max(Math.abs(l[i]), Math.abs(r[i]));
    peak[i] = loudest > CEILING ? CEILING / loudest : 1;
  }
  rampDown(peak);
  applyGain(l, r, peak);
  // Then the short-term level, measured on what the peak stage lets through.
  const gain = windowGains(l);
  const other = windowGains(r);
  for (let i = 0; i < gain.length; i++) gain[i] = Math.min(gain[i], other[i]);
  rampDown(gain);
  applyGain(l, r, gain);
  // Rounding only: the stages above already hold every sample within the ceiling.
  for (let i = 0; i < l.length; i++) {
    l[i] = clamp(l[i]);
    r[i] = clamp(r[i]);
  }
  return { left: l, right: r, sampleRate };
}

export const TINNITUS_MIN_DB = -60;
export const TINNITUS_MAX_DB = -20;
export const TINNITUS_MIN_HZ = 1000;
export const TINNITUS_MAX_HZ = 10000;

const EARS = ['left', 'right', 'both'];
const within = (v, lo, hi, name) => {
  if (typeof v !== 'number' || Number.isNaN(v)) throw new RangeError(`tinnitus ${name}`);
  return Math.max(lo, Math.min(hi, v));
};

// Added before the limiter, so the output limits still hold. Level and pitch are clamped, never rejected.
export function addTinnitus(audio, { freq, levelDb, ear }) {
  if (!EARS.includes(ear)) throw new RangeError(`tinnitus ear ${ear}`);
  const hz = within(freq, TINNITUS_MIN_HZ, TINNITUS_MAX_HZ, 'freq');
  const amp = 10 ** (within(levelDb, TINNITUS_MIN_DB, TINNITUS_MAX_DB, 'level') / 20);
  const step = (2 * Math.PI * hz) / audio.sampleRate;
  const add = (x) => {
    const out = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = x[i] + amp * Math.sin(step * i);
    return out;
  };
  return {
    left: ear === 'right' ? audio.left.slice() : add(audio.left),
    right: ear === 'left' ? audio.right.slice() : add(audio.right),
    sampleRate: audio.sampleRate,
  };
}
