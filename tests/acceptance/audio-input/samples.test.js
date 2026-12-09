// TC-002 TC-072
import test from 'node:test';
import assert from 'node:assert/strict';

const FS = 48000;
const samples = () => import(new URL('../../../src/dsp/samples.js', import.meta.url).href);

for (const tc of ['TC-002', 'TC-072']) {
  test(`${tc} makeSample returns identical 6 s stereo voice, noise and sweep on every call`, async () => {
    const { makeSample } = await samples();
    for (const kind of ['voice', 'noise', 'sweep']) {
      const a = makeSample(kind);
      const b = makeSample(kind);
      assert.equal(a.sampleRate, FS);
      assert.equal(a.left.length, 6 * FS);
      assert.equal(a.right.length, 6 * FS);
      assert.ok(a.left instanceof Float32Array);
      assert.deepEqual(Array.from(b.left), Array.from(a.left), `${kind} left`);
      assert.deepEqual(Array.from(b.right), Array.from(a.right), `${kind} right`);
      assert.ok(a.left.some((v) => v !== 0), `${kind} not silent`);
      assert.ok(a.left.every(Number.isFinite));
    }
    const v = makeSample('voice');
    const n = makeSample('noise');
    assert.notDeepEqual(Array.from(v.left.slice(0, 5000)), Array.from(n.left.slice(0, 5000)));
  });
}
