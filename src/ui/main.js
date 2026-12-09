// Page entry. __COPY__ (docs/copy.yaml) and __WORKER__ (worker script) are filled in by scripts/build.mjs.
import { makeSample } from '../dsp/samples.js';
import { initialSettings } from '../core/state.js';
import { createRenderer } from './renderer.js';
import { createPlayer } from './player.js';
import { createController } from './controller.js';

const copy = __COPY__;

const find = (testid) => document.querySelector(`[data-testid="${testid}"]`);
const voice = find('sample-voice');
const buttons = { original: find('mode-original'), loss: find('mode-processed') };
const play = find('play');
const error = find('error');

function fail(code) {
  error.dataset.code = code;
  error.textContent = copy.errors[code];
  error.hidden = false;
}

function start() {
  const url = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }));
  const renderer = createRenderer(new Worker(url));
  let controller = null;
  const update = () => {
    play.dataset.playing = String(controller.active());
    play.setAttribute('aria-label', controller.active() ? copy.play.stop : copy.play.play);
    for (const [mode, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(controller.mode() === mode));
    }
  };
  const player = createPlayer({
    createContext: () => new AudioContext({ sampleRate: 48000 }),
    onEnded: () => update(),
  });
  controller = createController({
    render: renderer.render,
    player,
    settings: initialSettings(),
    onChange: update,
    onError: () => fail('generic'),
  });
  // A click that cannot start audio must say so rather than do nothing.
  const guarded = (action) => () => {
    error.hidden = true;
    try {
      action();
    } catch {
      fail('generic');
    }
  };
  const loadVoice = () => controller.load(makeSample('voice'));
  voice.addEventListener('click', guarded(loadVoice));
  play.addEventListener('click', guarded(() => controller.togglePlay()));
  for (const [mode, button] of Object.entries(buttons)) {
    button.addEventListener('click', guarded(() => controller.setMode(mode)));
  }
  loadVoice();
  Object.defineProperty(window, '__hearingSim', { value: controller.inspector() });
}

try {
  if (!window.AudioContext || !window.Worker) fail('unsupported');
  else start();
} catch {
  fail('generic');
}
