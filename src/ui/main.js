// Page entry. __COPY__ (docs/copy.yaml) and __WORKER__ (worker script) are filled in by scripts/build.mjs.
import { makeSample } from '../dsp/samples.js';
import { initialSettings, setThreshold, exceedsCap, MIN_THRESHOLD, MAX_THRESHOLD } from '../core/state.js';
import { describeSource, loadAudioFile } from '../core/source.js';
import { MAX_SECONDS, startRecording, stopOnPageHide } from '../core/recorder.js';
import { clock, elapsedOf } from './clock.js';
import { positionBar } from './position.js';
import { encodeMp3 } from '../core/mp3.js';
import { LOSS_SHARE } from '../dsp/render.js';
import { createRenderer } from './renderer.js';
import { createPlayer } from './player.js';
import { createController, errorCode } from './controller.js';
import { BANDS } from '../dsp/constants.js';
import { buildPicture, splitCount } from './picture.js';
import { bandName } from './bands.js';
import { buildAudiogram } from './audiogram.js';
import { nearestBand, dbAt, keyEdit } from '../core/audiogram.js';
import { showGain, previewGain, nearestRatio } from './aid-fit.js';
import { decodeRecordings, soundControls } from './clips.js';
import { mixBabble, NOISE_SNR_DB } from '../dsp/mix.js';

const copy = __COPY__;
const icons = __ICONS__;

const find = (testid) => document.querySelector(`[data-testid="${testid}"]`);
const tiles = Object.fromEntries(['voice', 'noise', 'sweep'].map((name) => [name, find(`sample-${name}`)]));
const fileTile = document.querySelector('[data-tile="file"]');
const filePanel = document.querySelector('[data-file]');
const recordTile = document.querySelector('[data-tile="record"]');
const recordPanel = document.querySelector('[data-record]');
const sourceInfo = find('source-info');
const noise = find('noise-level');
const noiseBox = document.querySelector('[data-noise]');
const buttons = { original: find('mode-original'), loss: find('mode-processed') };
const scenes = { 50: find('scene-soft'), 65: find('scene-normal'), 80: find('scene-loud') };
const kinds = Object.fromEntries(['age', 'noise', 'overall', 'custom'].map((name) => [name, find(`kind-${name}`)]));
const severity = find('severity');
const amount = document.querySelector('[data-amount]');
const profileName = find('profile-name');
const profileDesc = find('profile-desc');
const advanced = find('advanced');
const pictureToggle = find('picture-toggle');
const views = { speech: find('view-speech'), every: find('view-every') };
const heardCount = find('heard-count');
const chart = document.querySelector('[data-chart]');
const audiogram = document.querySelector('[data-audiogram]');
const ears = { left: find('ear-left'), right: find('ear-right') };
const linkEars = find('link-ears');
const capNote = find('cap-note');
const aidButtons = { false: find('aid-off'), true: find('aid-on') };
const aidGains = BANDS.map((hz) => find(`aid-gain-${hz}`));
const aidReadouts = BANDS.map((hz) => find(`aid-gain-value-${hz}`));
const sliding = new Set(); // aid and tinnitus sliders being dragged or stepped: a redraw leaves them alone
const ratioButtons = Object.fromEntries([1, 2, 3].map((n) => [n, find(`aid-ratio-${n}`)]));
const tinnitus = find('tinnitus');
const tinnitusBox = document.querySelector('[data-tinnitus]');
const tinnitusSlider = {
  pitch: { input: find('tinnitus-pitch'), readout: find('tinnitus-pitch-value'), text: (hz) => copy.extras.pitch_value.replace('{hz}', hz) },
  level: { input: find('tinnitus-level'), readout: find('tinnitus-level-value'), text: (db) => copy.extras.level_value.replace('{db}', db) },
};
const tinnitusEars = Object.fromEntries(['left', 'right', 'both'].map((ear) => [ear, find(`tinnitus-ear-${ear}`)]));
// The readout follows the thumb; it is also what a screen reader speaks.
const readTinnitus = ({ input, readout, text }) => {
  readout.textContent = text(input.value);
  input.setAttribute('aria-valuetext', readout.textContent);
};
const showTinnitus = (slider, value) => {
  slider.input.value = String(value);
  readTinnitus(slider);
};
const bandInputs = BANDS.map((hz) => find(`band-${hz}`));
const soundList = document.querySelector('[data-list]');
const lingNote = document.querySelector('[data-ling]');
const STEPS = ['normal', 'mild', 'moderate', 'severe'];
const play = find('play');
const bar = find('position');
const setup = find('setup');
const volumes = [find('volume'), setup.querySelector('input')];
const meter = find('meter');
const busy = find('busy');
const progress = busy.querySelector('progress');
const quietNote = find('quiet-note');
const now = document.querySelector('[data-now]');
const error = find('error');
const nowPlaying = { original: copy.play.now_original, loss: copy.play.now_loss, aided: copy.play.now_aided };

function fail(code) {
  error.dataset.code = code;
  error.textContent = copy.errors[code].replaceAll('{lo}', MIN_THRESHOLD).replaceAll('{hi}', MAX_THRESHOLD);
  error.hidden = false;
}


// The level of a live stream, 0..1, drawn into a <meter>. Failing to draw it never affects the recording.
function watchLevel(stream, meter) {
  try {
    const context = new AudioContext();
    context.resume();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    const draw = () => {
      analyser.getFloatTimeDomainData(samples);
      meter.value = Math.min(1, samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      context.close();
    };
  } catch {
    return () => {};
  }
}

const codeOf = (e, fallback = 'generic') => (e instanceof RangeError && e.message in copy.errors ? e.message : fallback);
const exportCode = (e) => (/allocation|out of memory/i.test(e?.message) ? 'export_memory' : 'export_failed');

function start() {
  const url = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }));
  const renderer = createRenderer(() => new Worker(url));
  let controller = null;
  let seekBar = null;
  let metering = false;
  const player = createPlayer({
    createContext: () => new AudioContext({ sampleRate: 48000 }),
    onEnded: () => controller.ended(),
  });
  const animate = () => {
    metering = player.state().playing;
    meter.style.setProperty('--level', player.level());
    seekBar.draw();
    if (metering) requestAnimationFrame(animate);
  };
  // The picture is redrawn only when the settings, the tab or the width moved.
  let view = 'speech';
  let drawn = null;
  const drawPicture = () => {
    const settings = controller.settings();
    const measured = Math.round(chart.clientWidth);
    const width = measured > 0 ? Math.max(240, measured) : 500;
    for (const [name, button] of Object.entries(views)) button.setAttribute('aria-pressed', String(name === view));
    if (drawn && drawn.settings === settings && drawn.view === view && drawn.width === width) return;
    drawn = { settings, view, width };
    const picture = buildPicture({ settings, view, width, copy, icons });
    chart.innerHTML = picture.svg;
    const { figures, label, heard, total } = splitCount(picture.count);
    const figuresEl = document.createElement('strong');
    figuresEl.textContent = figures;
    const dots = document.createElement('span'); // one dash per sound, decoration for the figures
    dots.className = 'dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < total; i++) {
      const dash = document.createElement('i');
      if (i >= heard) dash.className = 'off';
      dots.append(dash);
    }
    heardCount.replaceChildren(figuresEl, ...(label ? [' ', label] : []), dots);
    soundList.innerHTML = picture.list;
    lingNote.textContent = picture.ling;
    lingNote.hidden = !picture.ling;
  };
  // The number entries show the selected ear. A field being typed in keeps its text until it is committed.
  let selectedEar = 'left';
  // The chart edits the selected ear's nearest band. An edit shows at once (pending) and applies on release or Enter.
  let lastBand = 0; // the band the keys act on
  let cursorBand = null; // the band marked on the chart while it has focus
  let pending = null; // {band, value}
  let dragging = null; // pointer id while one is down
  let plane = null; // geometry of the chart as drawn
  const drawAudiogram = (settings) => {
    for (const [name, button] of Object.entries(ears)) button.setAttribute('aria-pressed', String(name === selectedEar));
    linkEars.checked = settings.linkEars;
    bandInputs.forEach((input, i) => {
      if (input !== document.activeElement) input.value = String(settings.ears[selectedEar][i]);
    });
    capNote.hidden = !exceedsCap(settings);
    const aid = settings.aid[selectedEar];
    aidGains.forEach((input, i) => {
      if (!sliding.has(i)) showGain(input, aidReadouts[i], aid.gains[i]);
    });
    for (const n of [1, 2, 3]) ratioButtons[n].setAttribute('aria-pressed', String(n === nearestRatio(aid.ratio)));
    tinnitus.checked = settings.tinnitus.enabled;
    tinnitusBox.hidden = !settings.tinnitus.enabled;
    if (!sliding.has('pitch')) showTinnitus(tinnitusSlider.pitch, settings.tinnitus.freq);
    if (!sliding.has('level')) showTinnitus(tinnitusSlider.level, settings.tinnitus.levelDb);
    for (const ear of ['left', 'right', 'both']) tinnitusEars[ear].setAttribute('aria-pressed', String(ear === settings.tinnitus.ear));
    const measured = Math.round(audiogram.clientWidth);
    const shown = pending ? setThreshold(settings, selectedEar, pending.band, pending.value) : settings;
    const band = pending?.band ?? cursorBand;
    const built = buildAudiogram({ settings: shown, width: measured > 0 ? Math.max(240, measured) : 500, copy, ear: selectedEar, band });
    plane = built;
    audiogram.innerHTML = built.svg;
    audiogram.dataset.ear = selectedEar;
    const at = band ?? lastBand;
    audiogram.setAttribute('aria-valuemin', String(built.lo));
    audiogram.setAttribute('aria-valuemax', String(built.hi));
    audiogram.setAttribute('aria-valuenow', String(shown.ears[selectedEar][at]));
    audiogram.setAttribute('aria-valuetext', copy.audiogram.value_text.replace('{hz}', bandName(copy, BANDS[at])).replace('{db}', String(shown.ears[selectedEar][at])));
  };
  const commitEdit = () => {
    if (!pending) return;
    const { band, value } = pending;
    pending = null;
    error.hidden = true;
    const before = controller.settings();
    try {
      if (JSON.stringify(setThreshold(before, selectedEar, band, value).ears) !== JSON.stringify(before.ears)) {
        controller.setThreshold(selectedEar, band, value);
      }
    } catch (e) {
      fail(codeOf(e));
    }
    drawAudiogram(controller.settings());
  };
  const chartPoint = (event) => {
    const box = audiogram.querySelector('svg').getBoundingClientRect();
    return { x: ((event.clientX - box.left) * plane.width) / box.width, y: ((event.clientY - box.top) * plane.height) / box.height };
  };
  const dragTo = (event) => {
    const { y } = chartPoint(event);
    pending = { band: dragging.band, value: dbAt(y, plane) };
    drawAudiogram(controller.settings());
  };
  audiogram.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || dragging !== null) return;
    audiogram.setPointerCapture(event.pointerId);
    const { x } = chartPoint(event);
    commitEdit();
    lastBand = nearestBand(x, plane.bandX);
    cursorBand = lastBand;
    dragging = { id: event.pointerId, band: lastBand };
    dragTo(event);
  });
  audiogram.addEventListener('pointermove', (event) => {
    if (dragging?.id === event.pointerId) dragTo(event);
  });
  audiogram.addEventListener('pointerup', (event) => {
    if (dragging?.id !== event.pointerId) return;
    dragTo(event);
    dragging = null;
    commitEdit();
  });
  audiogram.addEventListener('pointercancel', (event) => {
    if (dragging?.id !== event.pointerId) return;
    dragging = null;
    pending = null;
    drawAudiogram(controller.settings());
  });
  audiogram.addEventListener('focus', () => {
    cursorBand = lastBand;
    drawAudiogram(controller.settings());
  });
  audiogram.addEventListener('blur', () => {
    commitEdit();
    cursorBand = null;
    drawAudiogram(controller.settings());
  });
  audiogram.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      if (event.key === 'Escape') pending = null;
      commitEdit();
      drawAudiogram(controller.settings());
      return;
    }
    const settings = controller.settings();
    const band = pending?.band ?? lastBand;
    const value = pending?.value ?? settings.ears[selectedEar][band];
    const next = keyEdit({ band, value }, event.key, { count: BANDS.length, lo: plane.lo, hi: plane.hi });
    if (!next) return;
    event.preventDefault();
    if (next.band !== band) {
      commitEdit();
      lastBand = next.band;
      cursorBand = lastBand;
    } else {
      pending = next;
    }
    drawAudiogram(controller.settings());
  });
  advanced.addEventListener('toggle', () => drawAudiogram(controller.settings()));
  pictureToggle.addEventListener('toggle', drawPicture); // the width reads 0 while it is closed

  // The recordings are decoded once, at start. Until then, and if that fails, what needs them is disabled.
  let voice = null;
  let talkers = null;
  let decoding = true;
  let chosen = false; // a sound has been loaded
  let taking = false; // the microphone is in use
  const showControls = () => {
    const state = soundControls({ voice: voice !== null, decoding, chosen, taking, rendering: controller.busy() });
    tiles.voice.disabled = state.voiceDisabled;
    tiles.noise.disabled = state.voiceDisabled;
    find('reference').disabled = state.referenceDisabled;
    play.disabled = state.playDisabled;
    bar.disabled = state.playDisabled;
    busy.hidden = !state.busy;
    find('cancel').hidden = !state.cancel;
    if (!state.cancel) progress.removeAttribute('value');
  };

  const update = () => {
    drawPicture();
    const { playing, mode } = controller.playback();
    play.dataset.playing = String(controller.active());
    play.setAttribute('aria-label', controller.active() ? copy.play.pause : copy.play.play);
    for (const [name, button] of Object.entries(buttons)) {
      button.setAttribute('aria-pressed', String(controller.mode() === name));
    }
    for (const [on, button] of Object.entries(aidButtons)) {
      button.setAttribute('aria-pressed', String(controller.settings().aid.enabled === (on === 'true')));
    }
    buttons.loss.textContent = controller.settings().aid.enabled ? copy.play.aided : copy.play.loss;
    for (const [spl, button] of Object.entries(scenes)) {
      button.setAttribute('aria-pressed', String(controller.scene() === Number(spl)));
    }
    const profile = controller.profile();
    const step = STEPS.indexOf(profile);
    const kind = step >= 0 ? 'overall' : profile;
    for (const [name, button] of Object.entries(kinds)) button.setAttribute('aria-pressed', String(name === kind));
    amount.hidden = step < 0;
    if (step >= 0) severity.value = String(step);
    profileName.textContent = copy.profile[`${profile}_name`];
    profileDesc.textContent = copy.profile[`${profile}_desc`];
    drawAudiogram(controller.settings());
    now.textContent = playing ? nowPlaying[mode] : '';
    seekBar.draw();
    showControls();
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
  seekBar = positionBar({
    bar,
    readout: find('position-time'),
    text: copy.play.position_value,
    position: () => controller.position(),
    duration: () => controller.duration(),
    seek: (seconds) => guarded(() => controller.seek(seconds))(),
  });
  // Only the tile named by pressed is highlighted.
  const pressTile = (pressed) => {
    for (const [tile, button] of Object.entries({ ...tiles, file: fileTile, record: recordTile })) {
      button.setAttribute('aria-pressed', String(tile === pressed));
    }
  };
  const showSource = (label, audio, pressed) => {
    chosen = true;
    noiseBox.hidden = pressed !== 'noise';
    seekBar.reset();
    controller.load(audio);
    sourceInfo.textContent = describeSource(label, audio.left.length / audio.sampleRate);
    pressTile(pressed);
  };
  let loading = 0; // only the newest choice may replace the source
  let session = null; // the recording in progress, or being started
  let panel = null; // the controls of the Record panel while it is open
  // Another sound was chosen: stop and release the microphone, and close the Record panel.
  const leaveRecording = () => {
    if (!panel && !session) return;
    loading++;
    session?.cancel();
    session = null;
    panel = null;
    taking = false;
    showControls();
    recordPanel.replaceChildren();
  };
  // The Background noise step is the slider's own value, so it lasts across tile switches.
  const noiseMix = () => mixBabble(voice, talkers, NOISE_SNR_DB[Number(noise.value)]);
  const nameStep = () => noise.setAttribute('aria-valuetext', noiseBox.querySelectorAll('.ticks span')[Number(noise.value)].textContent);
  nameStep();
  noise.addEventListener('change', guarded(() => {
    nameStep();
    controller.replace(noiseMix());
  }));
  const samples = { voice: () => voice, noise: noiseMix, sweep: () => makeSample('sweep') };
  const loadSample = (name) => {
    leaveRecording();
    filePanel.hidden = true;
    loading++;
    showSource(copy.input[name], samples[name](), name);
  };
  // 48 kHz context: the browser resamples while decoding. Two channels at most.
  const decode = async (bytes) => {
    const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes);
    const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) => buffer.getChannelData(c));
    return { sampleRate: buffer.sampleRate, channels };
  };
  // A failed load leaves the previous source, its info line and its pressed tile as they were.
  const loadFile = async (file) => {
    if (!file) return;
    error.hidden = true;
    leaveRecording();
    const request = ++loading;
    try {
      const { name, audio } = await loadAudioFile(file, decode);
      if (request === loading) showSource(name, audio, 'file');
    } catch (e) {
      if (request === loading) fail(codeOf(e, 'file_read'));
    }
  };
  // The picker is made when "Your file" is chosen; from then on the sound card is also a drop target.
  const openFilePanel = () => {
    leaveRecording();
    noiseBox.hidden = true;
    filePanel.hidden = false;
    pressTile('file');
    if (filePanel.firstChild) return;
    const zone = document.createElement('label');
    zone.className = 'drop';
    zone.dataset.testid = 'file-area';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*,.wav,.mp3,.m4a';
    input.dataset.testid = 'file-input';
    const prompt = document.createElement('b');
    prompt.textContent = copy.input.file_prompt;
    const hint = document.createElement('small');
    hint.textContent = copy.input.file_hint;
    zone.append(document.querySelector('[data-upload]').content.cloneNode(true), prompt, hint, input);
    input.addEventListener('change', () => {
      const [file] = input.files;
      input.value = '';
      loadFile(file);
    });
    // The whole sound card takes the drop, so a miss by a few pixels does not open the file in the browser.
    const card = filePanel.closest('section');
    card.addEventListener('dragover', (event) => {
      event.preventDefault();
      zone.classList.add('over');
    });
    card.addEventListener('dragleave', (event) => {
      if (!card.contains(event.relatedTarget)) zone.classList.remove('over');
    });
    card.addEventListener('drop', (event) => {
      event.preventDefault();
      zone.classList.remove('over');
      loadFile(event.dataTransfer?.files[0]);
    });
    filePanel.append(zone);
  };
  // One button records and stops. The take becomes the source only when it ends well.
  const record = async () => {
    if (!panel) return;
    if (session) {
      panel.button.disabled = true;
      session.stop();
      return;
    }
    error.hidden = true;
    taking = true;
    controller.stop(); // the speakers must not play into the microphone; the redraw disables Play
    const request = ++loading;
    const ui = panel;
    ui.button.disabled = true;
    let take;
    try {
      take = await startRecording({
        media: navigator.mediaDevices, Recorder: window.MediaRecorder, decode,
        setTimer: setTimeout, clearTimer: clearTimeout,
      });
    } catch (e) {
      if (request !== loading) return;
      ui.button.disabled = false;
      taking = false;
      showControls();
      fail(codeOf(e));
      return;
    }
    if (request !== loading) {
      take.cancel();
      return;
    }
    session = take;
    ui.button.disabled = false;
    ui.button.classList.add('recording');
    ui.button.setAttribute('aria-label', copy.play.stop);
    ui.hint.hidden = true;
    const tick = () => {
      ui.elapsed.textContent = elapsedOf(take.elapsed(), MAX_SECONDS);
    };
    tick();
    const ticking = setInterval(tick, 250);
    const unwatch = watchLevel(take.stream, ui.level);
    const unhide = stopOnPageHide(take, { doc: document, win: window });
    try {
      const audio = await take.result;
      if (request === loading) {
        showSource(copy.input.record_source, audio, 'record');
        ui.elapsed.textContent = copy.input.recorded.replace('{time}', clock(take.elapsed()));
      }
    } catch (e) {
      if (request === loading) {
        ui.elapsed.textContent = elapsedOf(0, MAX_SECONDS);
        ui.hint.hidden = false;
        fail(codeOf(e));
      }
    } finally {
      clearInterval(ticking);
      unwatch();
      unhide();
      if (session === take) session = null;
      taking = session !== null;
      showControls();
      ui.button.classList.remove('recording');
      ui.button.setAttribute('aria-label', copy.input.record);
      ui.button.disabled = false;
      ui.level.value = 0;
    }
  };
  const openRecordPanel = () => {
    noiseBox.hidden = true;
    filePanel.hidden = true;
    pressTile('record');
    if (panel) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'recbtn';
    button.dataset.testid = 'record';
    button.setAttribute('aria-label', copy.input.record);
    const hint = document.createElement('small');
    hint.textContent = copy.input.record_hint;
    const elapsed = document.createElement('span');
    elapsed.dataset.testid = 'record-elapsed';
    elapsed.setAttribute('role', 'status');
    elapsed.textContent = elapsedOf(0, MAX_SECONDS);
    const level = document.createElement('meter');
    level.dataset.testid = 'record-level';
    level.min = 0;
    level.max = 1;
    level.value = 0;
    level.setAttribute('aria-label', copy.play.recording_level);
    button.addEventListener('click', guarded(record));
    panel = { button, hint, elapsed, level };
    recordPanel.append(button, level, elapsed, hint);
  };
  fileTile.addEventListener('click', guarded(openFilePanel));
  recordTile.addEventListener('click', guarded(openRecordPanel));
  for (const [name, button] of Object.entries(tiles)) button.addEventListener('click', guarded(() => loadSample(name)));
  play.addEventListener('click', guarded(() => controller.togglePlay()));
  let encoding = null; // the AbortController of the export in flight (its render, then its MP3 encoding)
  find('export').addEventListener('click', guarded(async () => {
    if (encoding) return;
    encoding = new AbortController();
    const { signal } = encoding;
    try {
      let audio;
      try {
        audio = await controller.exportAudio();
      } catch (e) {
        fail(exportCode(e));
        return;
      }
      if (!audio || signal.aborted) return;
      let mp3;
      busy.hidden = false; // the encoding is not a render, so the controller does not show it
      find('cancel').hidden = false;
      progress.value = 0;
      try {
        mp3 = await encodeMp3(audio, (fraction) => { progress.value = fraction; }, signal);
      } catch (e) {
        if (e?.name !== 'AbortError') fail(exportCode(e));
        return;
      } finally {
        showControls();
      }
      const url = URL.createObjectURL(new Blob([mp3], { type: 'audio/mpeg' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = copy.extras.download_name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      encoding = null;
    }
  }));
  find('cancel').addEventListener('click', guarded(() => {
    encoding?.abort();
    controller.stop();
    play.focus(); // the button that had focus is gone
  }));
  for (const [mode, button] of Object.entries(buttons)) {
    button.addEventListener('click', guarded(() => controller.setMode(mode)));
  }
  for (const [spl, button] of Object.entries(scenes)) {
    button.addEventListener('click', guarded(() => controller.setScene(Number(spl))));
  }
  for (const [name, button] of Object.entries(views)) {
    button.addEventListener('click', () => {
      view = name;
      drawPicture();
    });
  }
  window.addEventListener('resize', () => {
    drawPicture();
    drawAudiogram(controller.settings());
  });
  for (const [name, button] of Object.entries(ears)) {
    button.addEventListener('click', () => {
      selectedEar = name;
      sliding.clear();
      drawAudiogram(controller.settings());
    });
  }
  linkEars.addEventListener('change', guarded(() => controller.setLinkEars(linkEars.checked, selectedEar)));
  // A rejected entry says why; either way the stored value is put back (a clamped number shows its clamped value).
  const commitNumber = (input, apply, stored, show = (value) => { input.value = value; }) => () => {
    error.hidden = true;
    try {
      apply(input.value);
    } catch (e) {
      fail(codeOf(e));
    }
    show(stored());
  };
  const settings = () => controller.settings();
  bandInputs.forEach((input, i) => {
    input.addEventListener('change', commitNumber(input, (v) => controller.setThreshold(selectedEar, i, v), () => String(settings().ears[selectedEar][i])));
  });
  for (const [on, button] of Object.entries(aidButtons)) {
    button.addEventListener('click', guarded(() => controller.setAidEnabled(on === 'true')));
  }
  aidGains.forEach((input, i) => {
    // The readout follows the thumb live; the setting (and the audio) changes on release or a keyboard step.
    input.addEventListener('input', () => {
      sliding.add(i);
      previewGain(input, aidReadouts[i]);
    });
    const commit = commitNumber(input, (v) => controller.setAidGain(selectedEar, i, v), () => settings().aid[selectedEar].gains[i], (gain) => showGain(input, aidReadouts[i], gain));
    input.addEventListener('change', () => {
      sliding.delete(i);
      commit();
    });
    input.addEventListener('blur', () => sliding.delete(i));
    // A drag that ends where it began fires no 'change' (and a touch may never focus the slider): free it after the
    // 'change' of a normal release has had its turn.
    for (const end of ['pointerup', 'pointercancel']) input.addEventListener(end, () => setTimeout(() => sliding.delete(i), 0));
  });
  for (const n of [1, 2, 3]) ratioButtons[n].addEventListener('click', guarded(() => controller.setAidRatio(selectedEar, n)));
  tinnitus.addEventListener('change', guarded(() => controller.setTinnitusEnabled(tinnitus.checked)));
  for (const ear of ['left', 'right', 'both']) tinnitusEars[ear].addEventListener('click', guarded(() => controller.setTinnitusEar(ear)));
  // Like the aid sliders: the readout is live, the setting (and the audio) changes on release or a keyboard step.
  const tinnitusSliders = [
    ['pitch', (v) => controller.setTinnitusFreq(v), () => settings().tinnitus.freq],
    ['level', (v) => controller.setTinnitusLevel(v), () => settings().tinnitus.levelDb],
  ];
  for (const [key, apply, stored] of tinnitusSliders) {
    const slider = tinnitusSlider[key];
    slider.input.addEventListener('input', () => {
      sliding.add(key);
      readTinnitus(slider);
    });
    const commit = commitNumber(slider.input, apply, stored, (value) => showTinnitus(slider, value));
    slider.input.addEventListener('change', () => {
      sliding.delete(key);
      commit();
    });
    slider.input.addEventListener('blur', () => sliding.delete(key));
    for (const end of ['pointerup', 'pointercancel']) slider.input.addEventListener(end, () => setTimeout(() => sliding.delete(key), 0));
  }
  find('aid-reset').addEventListener('click', guarded(() => controller.resetAid()));
  find('tinnitus-reset').addEventListener('click', guarded(() => controller.resetTinnitus()));
  for (const name of ['age', 'noise']) kinds[name].addEventListener('click', guarded(() => controller.selectProfile(name)));
  kinds.overall.addEventListener('click', guarded(() => controller.selectProfile(STEPS[Number(severity.value)])));
  kinds.custom.addEventListener('click', guarded(() => {
    controller.selectProfile('custom');
    advanced.open = true; // the stored values are edited there
  }));
  severity.addEventListener('input', guarded(() => controller.selectProfile(STEPS[Number(severity.value)])));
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
  Object.defineProperty(window, '__hearingSim', { value: controller.inspector() });
  update();
  decodeRecordings(decode).then((recordings) => {
    ({ voice, talkers } = recordings);
    decoding = false;
    controller.setReference(voice);
    // A sound chosen meanwhile stays.
    if (chosen) update();
    else {
      showSource(copy.input.voice, voice, 'voice');
      // Voice is the source, but an open panel keeps its own tile highlighted.
      // The file panel has content only once Your file was chosen.
      if (panel) pressTile('record');
      else if (filePanel.firstChild && !filePanel.hidden) pressTile('file');
    }
  }, () => {
    decoding = false;
    update();
    fail('recordings_failed');
  });
}

try {
  if (!window.AudioContext || !window.Worker) fail('unsupported');
  else start();
} catch {
  fail('generic');
}
