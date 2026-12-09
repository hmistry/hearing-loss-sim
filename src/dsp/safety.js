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

export function limit({ left, right, sampleRate }) {
  if (left.length !== right.length) throw new RangeError('channel lengths');
  const l = Float32Array.from(left, clamp);
  const r = Float32Array.from(right, clamp);
  // One curve for both channels, so the balance between the ears is kept: the louder one sets it.
  const gain = windowGains(l);
  const other = windowGains(r);
  for (let i = 0; i < gain.length; i++) gain[i] = Math.min(gain[i], other[i]);
  // Ramps only ever lower the gain: back out after a loud part, and in ahead of it.
  for (let i = 1; i < gain.length; i++) gain[i] = Math.min(gain[i], gain[i - 1] + RAMP_STEP);
  for (let i = gain.length - 2; i >= 0; i--) gain[i] = Math.min(gain[i], gain[i + 1] + RAMP_STEP);
  for (let i = 0; i < gain.length; i++) {
    l[i] *= gain[i];
    r[i] *= gain[i];
  }
  return { left: l, right: r, sampleRate };
}
