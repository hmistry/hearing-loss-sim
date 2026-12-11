// TC-002 TC-072
import test from 'node:test';
import assert from 'node:assert/strict';

const FS = 48000;
const samples = () => import(new URL('../../../src/dsp/samples.js', import.meta.url).href);

for (const tc of ['TC-002', 'TC-072']) {
  test(`${tc} makeSample returns identical 10 s stereo sweep on every call; other names throw`, async () => {
    const { makeSample } = await samples();
    const a = makeSample('sweep');
    const b = makeSample('sweep');
    assert.equal(a.sampleRate, FS);
    assert.equal(a.left.length, 10 * FS);
    assert.equal(a.right.length, 10 * FS);
    assert.ok(a.left instanceof Float32Array);
    assert.deepEqual(Array.from(b.left), Array.from(a.left), 'left');
    assert.deepEqual(Array.from(b.right), Array.from(a.right), 'right');
    assert.ok(a.left.some((v) => v !== 0), 'not silent');
    assert.ok(a.left.every(Number.isFinite));
    for (const other of ['voice', 'noise', 'file', '', undefined]) {
      assert.throws(() => makeSample(other), RangeError, String(other));
    }
  });
}
