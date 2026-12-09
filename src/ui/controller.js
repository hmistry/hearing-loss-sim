// Decides what is played. The player only ever receives what render returned.
const MODES = ['original', 'loss'];

const copyAudio = (a) => a && { left: a.left.slice(), right: a.right.slice(), sampleRate: a.sampleRate };

export function createController({ render, player, settings, onChange = () => {}, onError = () => {} }) {
  let source = null;
  let rendered = new Map(); // mode to render output of the current source
  let mode = 'loss';
  let latest = 0; // only the newest request may start audio
  let pending = false;

  function cancel() {
    latest++;
    pending = false;
  }

  async function start() {
    const request = ++latest;
    const wanted = mode;
    const cache = rendered;
    pending = true;
    try {
      if (!cache.has(wanted)) cache.set(wanted, await render(source, settings, wanted));
      if (request !== latest) return;
      player.play(cache.get(wanted), wanted);
      pending = false;
    } catch (error) {
      if (request !== latest) return;
      pending = false;
      player.stop();
      onError(error);
    }
    onChange();
  }

  function stop() {
    cancel();
    player.stop();
    onChange();
  }

  function playback() {
    const state = player.state();
    return { ...state, mode: state.playing ? state.mode : mode };
  }

  const getRendered = (name) => copyAudio(rendered.get(name)) ?? null;

  return {
    playback,
    rendered: getRendered,
    mode: () => mode,
    active: () => pending || player.state().playing,
    load(audio) {
      source = audio;
      rendered = new Map();
      stop();
    },
    togglePlay() {
      if (pending || player.state().playing) {
        stop();
        return;
      }
      if (!source) return;
      player.unlock();
      start();
      onChange();
    },
    setMode(next) {
      if (!MODES.includes(next)) throw new RangeError(`mode ${next}`);
      if (next === mode) return;
      const active = pending || player.state().playing;
      mode = next;
      if (active) start();
      onChange();
    },
    // window.__hearingSim: copies only, so nothing outside can change what is played.
    inspector: () => Object.freeze({
      getSettings: () => structuredClone(settings),
      getSource: () => copyAudio(source),
      getRendered,
      getPlayback: playback,
    }),
  };
}
