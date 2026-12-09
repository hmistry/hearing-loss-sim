// Pure logic for editing the audiogram chart (FR-8): which band a position means, which dB HL, what a key does.
const STEP = 5;

// Index of the band whose x is closest; xs is ascending.
export const nearestBand = (x, xs) => xs.reduce((best, bx, i) => (Math.abs(bx - x) < Math.abs(xs[best] - x) ? i : best), 0);

// dB HL at chart y (louder is lower): top is the y of lo, bottom the y of hi. Rounded to 5 and kept on the chart.
export function dbAt(y, { top, bottom, lo, hi }) {
  const db = Math.round((lo + ((y - top) / (bottom - top)) * (hi - lo)) / STEP) * STEP;
  return Math.max(lo, Math.min(hi, db)) || 0;
}

// What a key does to the cursor {band, value}: the new cursor, or null for a key that is not an edit.
export function keyEdit({ band, value }, key, { count, lo, hi }) {
  const to = { ArrowLeft: band - 1, ArrowRight: band + 1, Home: 0, End: count - 1 };
  if (key in to) return { band: Math.max(0, Math.min(count - 1, to[key])), value };
  if (key === 'ArrowDown') return { band, value: Math.min(hi, value + STEP) };
  if (key === 'ArrowUp') return { band, value: Math.max(lo, value - STEP) };
  return null;
}
