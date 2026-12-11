// Playback. Give play() only render() output: nothing here limits the level. The volume is the gain.
const VOLUME = 0.25;
const FADE = 0.05; // seconds, for fades and volume changes
const METER_SAMPLES = 2048;
const METER_FLOOR = -60; // dBFS shown as an empty meter
const METER_RANGE = 50;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
// Where a ramp that began at `at` has got to.
const reached = ({ from, to, at }, now) => from + (to - from) * clamp01((now - at) / FADE);

function rampParam(param, { from, to, at }) {
  param.cancelScheduledValues(at);
  param.setValueAtTime(from, at);
  param.linearRampToValueAtTime(to, at + FADE);
}

export function createPlayer({ createContext, onEnded = () => {} }) {
  let context = null;
  let output = null;
  let volume = VOLUME;
  let volumeRamp = null;
  let current = null; // the one source that is playing or about to
  let mode = null;
  let held = 0; // where the next play() starts when nothing is playing
  let silentAt = 0; // when the last source that was faded out ends
  const samples = new Float32Array(METER_SAMPLES);

  // Call from a click: browsers only allow audio that a gesture started.
  function unlock() {
    if (!context) {
      context = createContext();
      output = context.createGain();
      output.gain.value = volume;
      volumeRamp = { from: volume, to: volume, at: 0 };
      output.connect(context.destination);
    }
    // Called in the click; a refusal is ignored, the next click asks again.
    if (context.state !== 'running') Promise.resolve(context.resume()).catch(() => {});
  }

  function setVolume(next) {
    if (typeof next !== 'number' || Number.isNaN(next)) return;
    volume = clamp01(next);
    if (!context) return;
    const now = context.currentTime;
    volumeRamp = { from: reached(volumeRamp, now), to: volume, at: now };
    rampParam(output.gain, volumeRamp);
  }

  const positionAt = ({ startAt, offset, duration }, time) => Math.min(offset + Math.max(0, time - startAt), duration);

  const disconnect = ({ source, fade }) => {
    source.disconnect();
    fade.disconnect();
  };

  // Fades the current source out. Returns when it falls silent and the position it reaches by then.
  function release() {
    const node = current;
    current = null;
    const now = context.currentTime;
    if (node.startAt > now) { // not started yet: drop it, the one before is still fading out
      node.source.onended = null;
      node.source.stop();
      disconnect(node);
      return { at: node.startAt, position: node.offset };
    }
    const at = now + FADE;
    rampParam(node.fade.gain, { from: reached({ from: 0, to: 1, at: node.startAt }, now), to: 0, at: now });
    node.source.onended = () => disconnect(node);
    node.source.stop(at);
    silentAt = at;
    return { at, position: positionAt(node, at) };
  }

  // Starts at the position playback had reached, once the source before it has ended.
  function play({ left, right, sampleRate }, nextMode) {
    unlock();
    const from = current ? release() : { at: Math.max(context.currentTime, silentAt), position: held };
    held = 0;
    if (from.position >= left.length / sampleRate) return;
    const buffer = context.createBuffer(2, left.length, sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    mode = nextMode;
    begin(buffer, from.at, from.position);
  }

  function begin(buffer, at, position) {
    const duration = buffer.length / buffer.sampleRate;
    const source = context.createBufferSource();
    const fade = context.createGain();
    source.buffer = buffer;
    source.connect(fade);
    fade.connect(output);
    fade.gain.value = 0;
    rampParam(fade.gain, { from: 0, to: 1, at });
    const node = { source, fade, startAt: at, offset: position, duration };
    source.onended = () => {
      current = null;
      disconnect(node);
      onEnded();
    };
    source.start(at, position);
    current = node;
  }

  // Playing restarts there; stopped or paused, it is where play() starts. At or past the end it stops at 0.
  function seek(seconds) {
    if (!Number.isFinite(seconds)) return;
    const position = Math.max(0, seconds);
    if (!current) {
      held = position;
      return;
    }
    const { duration } = current;
    const { buffer } = current.source;
    const { at } = release();
    if (position < duration) begin(buffer, at, position);
  }

  function pause() {
    if (!current) return;
    const { duration } = current;
    const { position } = release();
    held = position < duration ? position : 0;
  }

  function stop() {
    if (current) release();
    held = 0;
  }

  // 0..1 for the meter: how loud the playing buffer is here, before the volume control.
  function level() {
    if (!current) return 0;
    const { buffer } = current.source;
    const start = Math.floor(positionAt(current, context.currentTime) * buffer.sampleRate);
    let power = 0;
    for (let c = 0; c < 2; c++) {
      samples.fill(0);
      if (start < buffer.length) buffer.copyFromChannel(samples, c, start);
      for (const v of samples) power += v * v;
    }
    return clamp01((10 * Math.log10(power / (2 * METER_SAMPLES)) - METER_FLOOR) / METER_RANGE);
  }

  function state() {
    const position = current ? positionAt(current, context.currentTime) : held;
    return { playing: current !== null, mode, position, volume };
  }

  return { unlock, play, pause, stop, seek, setVolume, level, state };
}
