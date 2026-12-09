// Comparisons for audio in unit tests. Never use assert.deepEqual on audio: when it fails, Node formats and
// diffs every sample, which can take tens of GB. These report the first difference only.
import assert from 'node:assert/strict';
import { MAKEUP_DB } from '../../../src/dsp/render.js';

const isAudio = (x) => x && typeof x === 'object' && ArrayBuffer.isView(x.left);
const isSamples = (x) => Array.isArray(x) || ArrayBuffer.isView(x);

// The playback makeup that render() and setupSound() apply before the limiter, for building expected values.
export const makeup = ({ left, right, sampleRate }) => {
  const gain = 10 ** (MAKEUP_DB / 20);
  return { left: left.map((v) => v * gain), right: right.map((v) => v * gain), sampleRate };
};

function firstDifference(a, b, tol) {
  if (a.length !== b.length) return `length ${a.length} != ${b.length}`;
  for (let i = 0; i < a.length; i++) {
    if (Object.is(a[i], b[i]) || Math.abs(a[i] - b[i]) <= tol) continue;
    return `sample ${i}: ${a[i]} != ${b[i]}`;
  }
  return null;
}

// Equal samples, or audio {left, right, sampleRate}; `tol` is the largest allowed difference per sample.
export function assertSameAudio(actual, expected, label = '', tol = 0) {
  if (isAudio(expected)) {
    assert.ok(isAudio(actual), `${label} not audio`);
    assert.equal(actual.sampleRate, expected.sampleRate, `${label} sampleRate`);
    assertSameAudio(actual.left, expected.left, `${label} left`, tol);
    assertSameAudio(actual.right, expected.right, `${label} right`, tol);
    return;
  }
  assert.ok(isSamples(actual) && isSamples(expected), `${label} not samples`);
  const diff = firstDifference(actual, expected, tol);
  assert.ok(diff === null, `${label} ${diff}`);
}

export function assertDifferentAudio(a, b, label = '') {
  assert.ok(firstDifference(a, b, 0) !== null, `${label} identical`);
}
