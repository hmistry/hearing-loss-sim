// Browser helpers. Web Audio and Worker are observed from outside; only the UI contract is used.
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export const copy = parse(readFileSync(new URL('../../../docs/copy.yaml', import.meta.url), 'utf8'));
const url = new URL('../../../dist/hearing-loss-simulator.html', import.meta.url).href;

function spy() {
  const g = globalThis;
  const log = (g.__spy = { sources: [], params: [], workerDelay: 0 });
  const proto = g.AudioBufferSourceNode.prototype;
  const { start, stop } = proto;
  const records = new WeakMap();
  proto.start = function (when = 0, offset = 0, ...rest) {
    // ignore tiny buffers used to unlock audio
    if (this.buffer && this.buffer.length > 128) {
      const record = {
        buffer: this.buffer, at: Math.max(when, this.context.currentTime), offset,
        stopCalled: null, stopAt: null, ended: false,
      };
      records.set(this, record);
      log.sources.push(record);
      this.addEventListener('ended', () => { record.ended = true; });
    }
    return start.call(this, when, offset, ...rest);
  };
  proto.stop = function (when = 0) {
    const record = records.get(this);
    if (record) {
      record.stopCalled = this.context.currentTime;
      record.stopAt = Math.max(when, this.context.currentTime);
    }
    return stop.call(this, when);
  };
  const param = g.AudioParam.prototype;
  const wrap = (name, read) => {
    const original = param[name];
    param[name] = function (...args) {
      log.params.push({ name, wall: g.performance.now(), ...read(args) });
      return original.apply(this, args);
    };
  };
  wrap('setValueAtTime', ([value, time]) => ({ value, time }));
  wrap('linearRampToValueAtTime', ([value, time]) => ({ value, time }));
  wrap('exponentialRampToValueAtTime', ([value, time]) => ({ value, time }));
  wrap('setTargetAtTime', ([value, time, constant]) => ({ value, time, constant }));
  wrap('setValueCurveAtTime', ([curve, time, duration]) => ({
    value: curve[curve.length - 1], max: Math.max(...curve), time, duration,
  }));
  const descriptor = Object.getOwnPropertyDescriptor(param, 'value');
  Object.defineProperty(param, 'value', {
    ...descriptor,
    set(v) {
      log.params.push({ name: 'value', value: v });
      descriptor.set.call(this, v);
    },
  });
  const post = g.Worker.prototype.postMessage;
  g.Worker.prototype.postMessage = function (...args) {
    if (!log.workerDelay) return post.apply(this, args);
    g.setTimeout(() => post.apply(this, args), log.workerDelay);
  };
}

export const id = (page, name) => page.getByTestId(name);

export async function open(page) {
  await page.addInitScript(spy);
  await page.goto(url);
}
export const playback = (page) => page.evaluate(() => globalThis.__hearingSim.getPlayback());
export const sourceCount = (page) => page.evaluate(() => globalThis.__spy.sources.length);
export const delayWorker = (page, ms) => page.evaluate((v) => { globalThis.__spy.workerDelay = v; }, ms);
export const waitPlaying = (page, value = true) =>
  expect.poll(async () => (await playback(page)).playing, { timeout: 10000 }).toBe(value);

// Load a built-in sample, press play, pass setup. Skip may or may not start playback by itself.
// The 10 s sweep is the default; pass 'voice' where a case depends on speech. The voice tiles stay
// disabled until decoding finishes (click waits), and a long render must end before play is pressed
// again, or the second press would pause it.
export async function startPlaying(page, sample = 'sweep') {
  await id(page, `sample-${sample}`).click();
  await id(page, 'play').click();
  await id(page, 'setup-skip').click();
  await expect(id(page, 'setup')).toBeHidden();
  await page.waitForTimeout(700);
  await expect(id(page, 'busy')).toBeHidden({ timeout: 30000 });
  if (!(await playback(page)).playing) await id(page, 'play').click();
  await waitPlaying(page);
}
export async function openAdvanced(page) {
  const details = id(page, 'advanced');
  if ((await details.getAttribute('open')) === null) await details.locator(':scope > summary').click();
}

// Statistics of the buffer given to the n-th source (negative counts from the end).
export const bufferStats = (page, n = -1) => page.evaluate((i) => {
  const { buffer } = globalThis.__spy.sources.at(i);
  const stats = (c) => {
    const x = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1));
    let peak = 0;
    let sum = 0;
    let max = 0;
    let total = 0;
    const w = Math.min(6000, x.length);
    for (let k = 0; k < x.length; k++) {
      peak = Math.max(peak, Math.abs(x[k]));
      total += x[k] * x[k];
      sum += x[k] * x[k];
      if (k >= w) sum -= x[k - w] * x[k - w];
      if (k >= w - 1) max = Math.max(max, sum / w);
    }
    return { peak, rms: 10 * Math.log10(total / x.length), maxWindow: 10 * Math.log10(max) };
  };
  return { length: buffer.length, sampleRate: buffer.sampleRate, left: stats(0), right: stats(1) };
}, n);

export const matchesRendered = (page, mode, n = -1) => page.evaluate(async ([m, i]) => {
  const rendered = await globalThis.__hearingSim.getRendered(m);
  const { buffer } = globalThis.__spy.sources.at(i);
  if (!rendered || buffer.length !== rendered.left.length) return false;
  return ['left', 'right'].every((ch, c) => {
    const x = buffer.getChannelData(c);
    return rendered[ch].every((v, k) => Math.abs(v - x[k]) < 1e-6);
  });
}, [mode, n]);

export function expectSafeBuffer(stats) {
  for (const ch of [stats.left, stats.right]) {
    expect(ch.peak).toBeLessThanOrEqual(0.891 + 1e-6);
    expect(ch.maxWindow).toBeLessThanOrEqual(-9.99);
  }
}

// Every source must be stopped (or finished) before the next one starts.
export async function expectOneAtATime(page) {
  const list = await page.evaluate(() => globalThis.__spy.sources.map(({ at, stopAt, ended, buffer, offset }) =>
    ({ at, stopAt, end: at + buffer.duration - offset, ended })));
  for (let i = 1; i < list.length; i++) {
    const previous = list[i - 1];
    const finished = Math.min(previous.stopAt ?? previous.end, previous.end);
    expect(list[i].at, `source ${i} overlaps source ${i - 1}`).toBeGreaterThanOrEqual(finished - 0.005);
  }
}
