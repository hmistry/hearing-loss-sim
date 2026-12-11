// Encodes stereo float audio as a 16-bit PCM WAV file (RIFF, little-endian). Pure.
const CHANNELS = 2;
const BYTES = 2;
const HEADER = 44;

const toInt16 = (x) => Math.min(32767, Math.max(-32768, Math.round(x * 32768)));

export function encodeWav({ left, right, sampleRate }) {
  const frames = Math.min(left.length, right.length);
  const dataSize = frames * CHANNELS * BYTES;
  const buf = new ArrayBuffer(HEADER + dataSize);
  const v = new DataView(buf);
  const tag = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 36 + dataSize, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, CHANNELS, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * CHANNELS * BYTES, true);
  v.setUint16(32, CHANNELS * BYTES, true);
  v.setUint16(34, 8 * BYTES, true);
  tag(36, 'data');
  v.setUint32(40, dataSize, true);
  for (let i = 0; i < frames; i++) {
    const o = HEADER + i * CHANNELS * BYTES;
    v.setInt16(o, toInt16(left[i]), true);
    v.setInt16(o + BYTES, toInt16(right[i]), true);
  }
  return buf;
}

// Joins two renders with silence between them, as one clip. Pure: the inputs are not changed.
export function joinWithGap(first, second, seconds) {
  if (first.sampleRate !== second.sampleRate) throw new RangeError('sample rate');
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('gap');
  const gap = Math.round(seconds * first.sampleRate);
  const join = (a, b) => {
    const out = new Float32Array(a.length + gap + b.length);
    out.set(a, 0);
    out.set(b, a.length + gap);
    return out;
  };
  return { left: join(first.left, second.left), right: join(first.right, second.right), sampleRate: first.sampleRate };
}
