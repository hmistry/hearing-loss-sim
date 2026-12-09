// Decides what is played. The player only ever receives what render returned.
const MODES = ['original', 'loss'];
const SCENES = [50, 65, 80];
// A 5-minute render is over 100 MB, so only this many are kept.
const CACHE_SIZE = 2;

const copyAudio = (a) => a && { left: a.left.slice(), right: a.right.slice(), sampleRate: a.sampleRate };

export const errorCode = (error) => (/allocation|out of memory/i.test(error?.message) ? 'memory' : 'generic');

export function createController({
  render, cancelRender = () => {}, player, settings, onChange = () => {}, onProgress = () => {},
  onError = () => {},
}) {
  let source = null;
  let current = structuredClone(settings);
  const cache = new Map(); // key to render output of the current source, least recently used first
  let mode = 'loss';
  let latest = 0; // only the newest request may start audio
  let job = null; // the render being waited for: {key, result}
  let quietRender = false; // the render last given to the player is nearly silent

  // A render is only reused for the settings it was made with. The original depends on the scene alone.
  const keyOf = (wanted) => JSON.stringify([wanted, wanted === 'original' ? current.scene : current]);

  function dropJob() {
    if (!job) return;
    job = null;
    cancelRender();
  }

  function abandon() {
    latest++;
    dropJob();
  }

  function trim(size) {
    while (cache.size > size) cache.delete(cache.keys().next().value);
  }

  function remember(key, audio) {
    cache.delete(key);
    cache.set(key, audio);
    trim(CACHE_SIZE);
  }

  async function start() {
    const request = ++latest;
    const wanted = mode;
    const key = keyOf(wanted);
    try {
      let audio = cache.get(key);
      if (audio || job?.key !== key) dropJob();
      if (!audio) {
        if (!job) {
          trim(CACHE_SIZE - 1); // make room before the memory is needed
          job = { key, result: render(source, current, wanted, onProgress) };
          onChange();
        }
        audio = await job.result;
        if (request !== latest) return;
        job = null;
      }
      remember(key, audio);
      player.play(audio, wanted);
      quietRender = wanted !== 'original' && audio.quiet === true;
    } catch (error) {
      if (request !== latest) return;
      job = null;
      player.stop();
      onError(error);
    }
    onChange();
  }

  const active = () => job !== null || player.state().playing;

  // Also what Cancel does: whatever is playing or being prepared ends.
  function stop() {
    abandon();
    player.stop();
    onChange();
  }

  function pause() {
    abandon();
    player.pause();
    onChange();
  }

  function playback() {
    const state = player.state();
    return { ...state, mode: state.playing ? state.mode : mode };
  }

  const getRendered = (name) => copyAudio(cache.get(keyOf(name))) ?? null;

  return {
    playback,
    stop,
    active,
    rendered: getRendered,
    mode: () => mode,
    scene: () => current.scene,
    busy: () => job !== null,
    quiet: () => quietRender && player.state().playing && player.state().mode !== 'original',
    load(audio) {
      source = audio;
      cache.clear();
      stop();
    },
    togglePlay() {
      if (active()) {
        pause();
        return;
      }
      if (!source) return;
      player.unlock();
      start();
    },
    setMode(next) {
      if (!MODES.includes(next)) throw new RangeError(`mode ${next}`);
      if (next === mode) return;
      const resume = active();
      mode = next;
      if (resume) start();
      else onChange();
    },
    setScene(next) {
      if (!SCENES.includes(next)) throw new RangeError(`scene ${next}`);
      if (next === current.scene) return;
      const resume = active();
      current = { ...current, scene: next };
      if (resume) start();
      else onChange();
    },
    setVolume(next) {
      player.setVolume(next);
    },
    // The clip played to its end: there is no position left to resume at.
    ended() {
      abandon();
      onChange();
    },
    // window.__hearingSim: copies only, so nothing outside can change what is played.
    inspector: () => Object.freeze({
      getSettings: () => structuredClone(current),
      getSource: () => copyAudio(source),
      getRendered,
      getPlayback: playback,
    }),
  };
}
