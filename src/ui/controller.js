// Decides what is played. The player only ever receives what render or setupSound returned.
import { setupSound } from '../dsp/render.js';
import { joinWithGap } from '../core/wav.js';
import {
  selectProfile, setThreshold, setLinkEars, setAidEnabled, setAidGain, setAidRatio, resetAid,
  setTinnitusEnabled, setTinnitusFreq, setTinnitusLevel, setTinnitusEar, resetTinnitus,
} from '../core/state.js';

const MODES = ['original', 'loss'];
const SCENES = [50, 65, 80];
// A 3-minute render is over 60 MB, so only this many are kept.
const CACHE_SIZE = 2;
const DEFAULT_VOLUME = 0.25;
const EXPORT_GAP_S = 3;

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
  let job = null; // the render being waited for: {key, result, play}; play is false once its audio has ended
  let quietRender = false; // the render last given to the player is nearly silent
  let ready = false; // sound setup was completed or skipped
  let setup = null; // while sound setup is open: {thenPlay, position}, position being the program's
  let reference = null; // the Voice recording, for sound setup; null until it is decoded
  let exporting = false; // an export (both of its renders) is in flight; its renders are not tracked as job

  // A render is only reused for the settings it was made with. The original depends on the scene alone.
  // The second mode plays with the aid when it is on.
  const rendering = () => (mode === 'loss' && current.aid.enabled ? 'aided' : mode);
  // Pitch, level and ear do not matter while ringing is off.
  const keyOf = (wanted, settings = current) =>
    JSON.stringify([wanted, wanted === 'original' ? settings.scene : { ...settings, tinnitus: settings.tinnitus.enabled ? settings.tinnitus : false }]);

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
    const wanted = rendering();
    const key = keyOf(wanted);
    try {
      let audio = cache.get(key);
      let play = true;
      if (audio || job?.key !== key) dropJob();
      if (!audio) {
        if (!job) {
          trim(CACHE_SIZE - 1); // make room before the memory is needed
          job = { key, result: render(source, current, wanted, onProgress) };
        }
        const waited = job;
        waited.play = true;
        onChange();
        audio = await waited.result;
        if (request !== latest) return;
        job = null;
        ({ play } = waited);
      }
      remember(key, audio);
      if (play) {
        player.play(audio, wanted);
        quietRender = wanted !== 'original' && audio.quiet === true;
      }
    } catch (error) {
      if (request !== latest) return;
      job = null;
      player.stop();
      onError(error);
    }
    onChange();
  }

  // A setup sound is not playback: it must not be paused, resumed or restarted as the program.
  const active = () => job?.play === true || (!setup && player.state().playing);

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
    if (setup) return { playing: false, mode: rendering(), position: 0, volume: state.volume };
    return { ...state, mode: state.playing ? state.mode : rendering() };
  }

  // What was playing is over: a render still under way is finished and cached, but not played.
  function ended() {
    if (job) job.play = false;
    onChange();
  }

  const duration = () => (source ? source.left.length / source.sampleRate : 0);

  // A seek never starts or cancels a render: it moves the audio that is playing, or where the next one starts.
  function seek(seconds) {
    if (!source || setup || !Number.isFinite(seconds)) return;
    if (seconds >= duration()) {
      player.stop();
      ended();
      return;
    }
    player.seek(seconds);
    onChange();
  }

  // Ends whatever is playing. thenPlay: Play opened it, so passing it starts the sound.
  function openSetup(thenPlay = false) {
    setup = { thenPlay, position: setup ? setup.position : player.state().position };
    stop();
  }

  function togglePlay() {
    if (setup) return;
    if (active()) {
      pause();
      return;
    }
    if (!source) return;
    if (!ready) {
      openSetup(true);
      return;
    }
    player.unlock();
    start();
  }

  // passed: completed or skipped, rather than dismissed.
  function closeSetup(passed) {
    if (!setup) return;
    const { thenPlay, position } = setup;
    setup = null;
    player.stop(); // a setup sound
    player.seek(position);
    if (passed === true) ready = true;
    if (passed === true && thenPlay) togglePlay();
    else onChange();
  }

  // Settings are replaced, never changed in place. Playing carries on from where it is, unless the change is silent.
  function change(next, audible = true) {
    current = next;
    if (audible && active()) start();
    else onChange();
  }

  const getRendered = (name) => copyAudio(cache.get(keyOf(name))) ?? null;

  // One mode's render for download. Shares the one render worker with playback: a playback render in flight is
  // waited for, not cancelled, and the export then uses its output or renders again.
  // Returns null when the source changed meanwhile, or when a render was cancelled by a Play or setting change.
  // `settings` is the snapshot the export began with, so both parts of the file come from the same settings.
  // The result is not copied: the caller only reads it (joinWithGap makes the one new buffer).
  async function exportRender(wanted, settings) {
    for (;;) {
      const from = source;
      const key = keyOf(wanted, settings);
      const cached = cache.get(key);
      if (cached) return cached;
      if (job) {
        await job.result.catch(() => {});
        continue;
      }
      trim(CACHE_SIZE - 1); // make room before the memory is needed
      const audio = await render(from, settings, wanted, () => {});
      // Kept for playback and for the next download; skipped if the source changed meanwhile.
      if (from === source) remember(key, audio);
      return from === source ? audio : null;
    }
  }

  // The original, then the simulated sound (aided when the aid is on, else loss), joined with a 3 s gap.
  // Whatever mode is selected. A second Export while one runs does nothing.
  async function exportAudio() {
    if (!source || exporting) return null;
    exporting = true;
    try {
      const from = source;
      const snapshot = current; // settings are replaced, never changed in place
      const original = await exportRender('original', snapshot);
      const simulated = original && (await exportRender(snapshot.aid.enabled ? 'aided' : 'loss', snapshot));
      if (!original || !simulated || from !== source) return null;
      return joinWithGap(original, simulated, EXPORT_GAP_S);
    } catch (error) {
      if (error?.message === 'cancelled') return null;
      throw error;
    } finally {
      exporting = false;
    }
  }

  return {
    playback,
    stop,
    active,
    rendered: getRendered,
    exportAudio,
    mode: () => mode,
    scene: () => current.scene,
    profile: () => current.profile,
    settings: () => current, // replaced, never changed in place, so identity tells whether it moved
    busy: () => job !== null,
    duration,
    position: () => (setup ? setup.position : player.state().position),
    seek,
    quiet: () => quietRender && playback().playing && playback().mode !== 'original',
    togglePlay,
    openSetup: () => openSetup(),
    closeSetup,
    // Skip: passes setup like Ready, but volume goes back to the default.
    skipSetup() {
      if (!setup) return;
      player.setVolume(DEFAULT_VOLUME);
      closeSetup(true);
    },
    setupOpen: () => setup !== null,
    setReference(voice) {
      reference = voice;
    },
    playSetupSound(name) {
      const audio = setupSound(name, reference);
      if (!setup) return;
      player.stop(); // from the start, not from where the last one was
      player.play(audio, 'setup');
      onChange();
    },
    load(audio) {
      source = audio;
      cache.clear();
      if (setup) setup.position = 0;
      stop();
    },
    // A noise step: other audio for the same sound. Position and playing or paused stay, and the old audio plays
    // until the new render. A render in flight is of the old source, so it is dropped rather than reused.
    replace(audio) {
      const resume = active();
      source = audio;
      cache.clear();
      dropJob();
      if (resume) start();
      else onChange();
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
    // Both ears take the profile; what is playing carries on from where it is, with the new sound.
    selectProfile(id) {
      change(selectProfile(current, id));
    },
    // An audiogram edit: a bad entry throws and leaves the settings, and the sound, as they were.
    setThreshold(ear, bandIndex, value) {
      change(setThreshold(current, ear, bandIndex, value));
    },
    // Re-rendered only when linking copied a curve; the flag alone is not heard.
    setLinkEars(linked, ear) {
      const next = setLinkEars(current, linked, ear);
      change(next, next.ears !== current.ears);
    },
    // The aid does not touch the original, and while it is off its edits are not heard.
    setAidEnabled(enabled) {
      change(setAidEnabled(current, enabled), mode !== 'original');
    },
    setAidGain(ear, bandIndex, value) {
      change(setAidGain(current, ear, bandIndex, value), current.aid.enabled && mode !== 'original');
    },
    setAidRatio(ear, value) {
      change(setAidRatio(current, ear, value), current.aid.enabled && mode !== 'original');
    },
    resetAid() {
      change(resetAid(current), current.aid.enabled && mode !== 'original');
    },
    // Tinnitus is in the processed sounds only, so the original is neither changed nor re-rendered.
    setTinnitusEnabled(enabled) {
      change(setTinnitusEnabled(current, enabled), mode !== 'original');
    },
    setTinnitusFreq(value) {
      change(setTinnitusFreq(current, value), mode !== 'original');
    },
    setTinnitusLevel(value) {
      change(setTinnitusLevel(current, value), mode !== 'original');
    },
    setTinnitusEar(ear) {
      change(setTinnitusEar(current, ear), mode !== 'original');
    },
    resetTinnitus() {
      change(resetTinnitus(current), mode !== 'original');
    },
    setVolume(next) {
      player.setVolume(next);
    },
    // The clip played to its end: there is no position left to resume at.
    ended,
    // window.__hearingSim: copies only, so nothing outside can change what is played.
    inspector: () => Object.freeze({
      getSettings: () => structuredClone(current),
      getSource: () => copyAudio(source),
      getRendered,
      getPlayback: playback,
    }),
  };
}
