// Page entry. __COPY__ (docs/copy.yaml) and __WORKER__ (worker script) are filled in by scripts/build.mjs.
import { makeSample } from '../dsp/samples.js';
import { initialSettings } from '../core/state.js';
import { createRenderer } from './renderer.js';
import { createPlayer } from './player.js';
import { createController } from './controller.js';

const copy = __COPY__;

function element(parent, tag, testid, text = '') {
  const node = parent.appendChild(document.createElement(tag));
  if (testid) node.dataset.testid = testid;
  node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

const app = document.getElementById('app');
element(app, 'h1', '', copy.app.title);
const sounds = element(app, 'p');
const voice = element(sounds, 'button', 'sample-voice', copy.input.voice);
const modes = element(app, 'p');
const buttons = {
  original: element(modes, 'button', 'mode-original', copy.play.original),
  loss: element(modes, 'button', 'mode-processed', copy.play.loss),
};
const controls = element(app, 'p');
const play = element(controls, 'button', 'play', copy.play.play);
const error = element(app, 'p', 'error');
error.setAttribute('role', 'alert');
error.hidden = true;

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
    play.textContent = controller.active() ? copy.play.stop : copy.play.play;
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
