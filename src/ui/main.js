// Page entry. __COPY__ (docs/copy.yaml) and __WORKER__ (worker script) are filled in by scripts/build.mjs.
import { makeSample } from '../dsp/samples.js';
import { initialSettings } from '../core/state.js';
import { describeSource } from '../core/source.js';
import { LOSS_SHARE } from '../dsp/render.js';
import { createRenderer } from './renderer.js';
import { createPlayer } from './player.js';
import { createController, errorCode } from './controller.js';

const copy = __COPY__;

const find = (testid) => document.querySelector(`[data-testid="${testid}"]`);
const tiles = Object.fromEntries(['voice', 'noise', 'sweep'].map((name) => [name, find(`sample-${name}`)]));
const sourceInfo = find('source-info');
const buttons = { original: find('mode-original'), loss: find('mode-processed') };
const scenes = { 50: find('scene-soft'), 65: find('scene-normal'), 80: find('scene-loud') };
const play = find('play');
const setup = find('setup');
const volumes = [find('volume'), setup.querySelector('input')];
const meter = find('meter');
const busy = find('busy');
const progress = busy.querySelector('progress');
const quietNote = find('quiet-note');
const now = document.querySelector('[data-now]');
const error = find('error');
const nowPlaying = { original: copy.play.now_original, loss: copy.play.now_loss };

function fail(code) {
  error.dataset.code = code;
  error.textContent = copy.errors[code];
  error.hidden = false;
}

function start() {
  const url = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }));
  const renderer = createRenderer(() => new Worker(url));
  let controller = null;
  let metering = false;
  const player = createPlayer({
    createContext: () => new AudioContext({ sampleRate: 48000 }),
    onEnded: () => controller.ended(),
  });
  const animate = () => {
    metering = player.state().playing;
    meter.style.setProperty('--level', player.level());
    if (metering) requestAnimationFrame(animate);
  };
  const update = () => {
    const { playing, mode } = controller.playback();
    play.dataset.playing = String(controller.active());
    play.setAttribute('aria-label', controller.active() ? copy.play.pause : copy.play.play);
    for (const [name, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(controller.mode() === name));
    }
    for (const [spl, button] of Object.entries(scenes)) {
      button.setAttribute('aria-pressed', String(controller.scene() === Number(spl)));
    }
    now.textContent = playing ? nowPlaying[mode] : '';
    busy.hidden = !controller.busy();
    if (busy.hidden) progress.removeAttribute('value');
    quietNote.hidden = !controller.quiet();
    if (controller.setupOpen() !== setup.open) {
      if (setup.open) setup.close();
      else setup.showModal();
    }
    if (!metering) animate();
  };
  controller = createController({
    render: renderer.render,
    cancelRender: renderer.cancel,
    player,
    settings: initialSettings(),
    onChange: update,
    // Past the loss stage nothing is reported, so the bar shows activity without a value.
    onProgress: (fraction) => {
      if (fraction > 0 && fraction < LOSS_SHARE) progress.value = fraction;
      else progress.removeAttribute('value');
    },
    onError: (e) => fail(errorCode(e)),
  });
  // A click that cannot start audio must say so rather than do nothing.
  const guarded = (action) => () => {
    error.hidden = true;
    try {
      action();
    } catch (e) {
      fail(errorCode(e));
    }
  };
  const loadSample = (name) => {
    const audio = makeSample(name);
    controller.load(audio);
    sourceInfo.textContent = describeSource(copy.input[name], audio.left.length / audio.sampleRate);
    for (const [tile, button] of Object.entries(tiles)) button.setAttribute('aria-pressed', String(tile === name));
  };
  for (const [name, button] of Object.entries(tiles)) button.addEventListener('click', guarded(() => loadSample(name)));
  play.addEventListener('click', guarded(() => controller.togglePlay()));
  find('stop').addEventListener('click', guarded(() => controller.stop()));
  find('cancel').addEventListener('click', guarded(() => {
    controller.stop();
    play.focus(); // the button that had focus is gone
  }));
  for (const [mode, button] of Object.entries(buttons)) {
    button.addEventListener('click', guarded(() => controller.setMode(mode)));
  }
  for (const [spl, button] of Object.entries(scenes)) {
    button.addEventListener('click', guarded(() => controller.setScene(Number(spl))));
  }
  // The error line is behind the dialog: leave setup so that it can be read.
  const inSetup = (action) => guarded(() => {
    try {
      action();
    } catch (e) {
      controller.closeSetup(false);
      throw e;
    }
  });
  find('setup-reopen').addEventListener('click', guarded(() => controller.openSetup()));
  for (const [testid, sound] of [['check-left', 'left'], ['check-right', 'right'], ['reference', 'reference']]) {
    find(testid).addEventListener('click', inSetup(() => controller.playSetupSound(sound)));
  }
  find('setup-done').addEventListener('click', guarded(() => controller.closeSetup(true)));
  find('setup-skip').addEventListener('click', guarded(() => {
    controller.skipSetup();
    for (const volume of volumes) volume.value = String(controller.playback().volume);
  }));
  // Escape: dismissed, so nothing was passed. The event is queued, so setup may be open again by now.
  setup.addEventListener('close', () => {
    if (!setup.open) controller.closeSetup(false);
  });
  for (const volume of volumes) {
    volume.value = String(controller.playback().volume);
    volume.addEventListener('input', () => {
      controller.setVolume(Number(volume.value));
      for (const other of volumes) if (other !== volume) other.value = volume.value;
    });
  }
  loadSample('voice');
  Object.defineProperty(window, '__hearingSim', { value: controller.inspector() });
}

try {
  if (!window.AudioContext || !window.Worker) fail('unsupported');
  else start();
} catch {
  fail('generic');
}
