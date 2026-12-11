import { BANDS } from '../dsp/constants.js';
import { bandName } from './bands.js';

// The static page body (FR-12), filled in at build time. main.js finds its controls by data-testid.
export const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

export function layout(copy, icon, meta = { version: '1.0', built: '' }) {
  const t = escapeHtml;
  // First the made-with-AI note; then one line: copyright on the left, version and build date on the right.
  const version = `<span data-testid="footer-version">${t(copy.app.version).replace('{version}', () => t(meta.version))}</span>`;
  const built = meta.built && `<span data-testid="footer-built">${t(copy.app.built).replace('{date}', () => t(meta.built))}</span>`;
  const footer = `<p class="made" data-testid="made-note">${t(copy.app.made)}</p>
<div class="foot"><span data-testid="footer-copyright">${t(copy.app.copyright)}</span><span>${[version, built].filter(Boolean).join(', ')}</span></div>`;
  // The instructions name three controls; show those names in bold.
  const how = [copy.play.play, copy.play.original, copy.play.loss]
    .reduce((text, name) => text.replace(t(name), `<b>${t(name)}</b>`), t(copy.app.how));
  const title = (badge, text) => `<span class="n">${badge}</span>${t(text)}`;
  const step = (n, heading, content = '') => `<section class="card">
<h2 class="title">${title(n, heading)}</h2>${content}
</section>`;
  const button = (testid, text, attrs = '') => `<button type="button" data-testid="${testid}"${attrs}>${t(text)}</button>`;
  const slider = (attrs = '') => `<label class="vol">${t(copy.play.volume)}<input type="range"${attrs} min="0" max="1" step="0.01" value="0.25" autocomplete="off"></label>`;
  const tiles = [['voice', 'audio-lines'], ['noise', 'audio-waveform'], ['sweep', 'activity']]
    .map(([name, glyph]) => `<button type="button" data-testid="sample-${name}">${icon(glyph, 26)}${t(copy.input[name])}</button>`)
    .join('');
  const fileTile = `<button type="button" data-tile="file">${icon('file-audio', 26)}${t(copy.input.file)}</button>`;
  const recordTile = `<button type="button" data-tile="record">${icon('mic', 26)}${t(copy.input.record)}</button>`;
  const kinds = ['age', 'noise', 'overall', 'custom'].map((name) => button(`kind-${name}`, copy.profile[name])).join('');
  const ticks = ['normal', 'mild', 'moderate', 'severe'].map((name) => `<span>${t(copy.profile[name])}</span>`).join('');
  // Easy to Difficult, in the markup and style of the Overall slider.
  const noiseTicks = ['easy', 'moderate', 'challenging', 'difficult'].map((name) => `<span>${t(copy.input[name])}</span>`).join('');
  const noiseLevel = `<div class="amount" data-noise hidden><input type="range" data-testid="noise-level" min="0" max="3" step="1" value="1" aria-label="${t(copy.input.noise_level)}" autocomplete="off"><div class="ticks" aria-hidden="true">${noiseTicks}</div></div>`;
  const hearing = `
<div class="seg" role="group" aria-label="${t(copy.steps.hearing)}">${kinds}</div>
<div class="amount" data-amount hidden><input type="range" data-testid="severity" min="0" max="3" step="1" value="1" aria-label="${t(copy.profile.severity)}" autocomplete="off"><div class="ticks" aria-hidden="true">${ticks}</div></div>
<p class="pname" data-testid="profile-name" role="status"></p>
<p class="pdesc" data-testid="profile-desc"></p>
<details class="picture-toggle" open data-testid="picture-toggle">
<summary class="title">${title(icon('activity', 16), copy.picture.title)}</summary>
<div class="seg view" role="group">${button('view-speech', copy.picture.speech)}${button('view-every', copy.picture.every)}</div>
<div class="picture" data-testid="picture">
<p class="count" data-testid="heard-count" aria-live="polite"></p>
<div class="chart" data-chart></div>
<p class="legend hint"><span class="r"><span aria-hidden="true">○ </span>${t(copy.picture.right)}</span><span class="l"><span aria-hidden="true">✕ </span>${t(copy.picture.left)}</span></p>
<p class="hint">${t(copy.picture.faded)}</p>
<p class="hint" data-ling></p>
<div class="sr" data-list></div>
</div>
</details>`;
  const bandInputs = (prefix, label) => BANDS.map((hz) => `<label>${bandName(copy, hz)}<input type="text" aria-label="${t(label.replace('{hz}', bandName(copy, hz)))}" data-testid="${prefix}-${hz}" data-hz="${hz}" autocomplete="off" spellcheck="false"></label>`).join('');
  const bands = bandInputs('band', copy.audiogram.band_label);
  const aidGains = BANDS.map((hz) => `<label class="eq-col"><span class="eq-val" data-testid="aid-gain-value-${hz}"></span><input type="range" min="0" max="50" step="1" value="0" aria-label="${t(copy.aid.gain_label.replace('{hz}', bandName(copy, hz)))}" data-testid="aid-gain-${hz}" data-hz="${hz}" autocomplete="off"><span>${bandName(copy, hz)}</span></label>`).join('');
  const ratios = [1, 2, 3].map((n) => button(`aid-ratio-${n}`, copy.aid.ratio_option.replace('{n}', n))).join('');
  const scenes = ['soft', 'normal', 'loud'].map((name) => button(`scene-${name}`, copy.scene[name])).join('');

  return `<h1>${t(copy.app.title)}</h1>
<p class="tagline">${t(copy.app.tagline)}</p>
<p class="how">${how}</p>
<p class="disclaimer" data-testid="disclaimer">${t(copy.app.disclaimer)}</p>
${step(1, copy.steps.hearing, hearing)}
${step(2, copy.steps.sound, `
<div class="tiles">${tiles}${fileTile}${recordTile}</div>
${noiseLevel}
<template data-upload>${icon('upload', 26)}</template>
<div class="file" data-file></div>
<div class="record" data-record></div>
<p class="source" data-testid="source-info" role="status"></p>`)}
${step(3, copy.steps.aid, `
<div class="seg" role="group" aria-label="${t(copy.steps.aid)}">${button('aid-off', copy.aid.without)}${button('aid-on', copy.aid.with)}</div>
<p class="hint">${t(copy.aid.limits)}</p>`)}
<section class="card stage">
<h2 class="title">${title(icon('ear', 16), copy.steps.listen)}</h2>
<p class="now" data-now></p>
<div class="meter" data-testid="meter" aria-hidden="true">${'<i></i>'.repeat(28)}</div>
<button type="button" class="play" data-testid="play" aria-label="${t(copy.play.play)}">${icon('play', 32)}${icon('pause', 32)}</button>
<div class="vol"><input type="range" data-testid="position" min="0" max="0" step="0.1" value="0" aria-label="${t(copy.play.position)}" autocomplete="off" disabled><span class="time" data-testid="position-time">0:00 / 0:00</span></div>
<div class="seg">${button('mode-original', copy.play.original)}${button('mode-processed', copy.play.loss)}</div>
<div class="tools">${button('setup-reopen', copy.setup.reopen, ' class="pill"')}${button('export', copy.extras.export, ' class="pill"')}</div>
${slider(' data-testid="volume"')}
<div class="status">
<div class="busy" data-testid="busy" hidden><span role="status">${t(copy.play.processing)}</span><progress max="1" aria-label="${t(copy.play.processing)}"></progress>${button('cancel', copy.play.cancel, ' class="pill"')}</div>
<p data-testid="quiet-note" role="status" hidden>${t(copy.play.quiet)}</p>
</div>
<p class="error" data-testid="error" role="alert" hidden></p>
</section>
<details class="card" data-testid="advanced">
<summary class="title">${title(icon('sliders-horizontal', 16), copy.steps.advanced)}</summary>
<h3 id="scene-label">${t(copy.scene.label)}</h3>
<p class="hint">${t(copy.scene.hint)}</p>
<div class="seg" role="group" aria-labelledby="scene-label">${scenes}</div>
<h3 id="audiogram-title">${t(copy.audiogram.title)}</h3>
<p class="hint">${t(copy.audiogram.scene_hint)}</p>
<label class="link chk"><input type="checkbox" data-testid="link-ears" checked>${t(copy.audiogram.link)}</label>
<div class="seg" id="earseg" role="group" aria-label="${t(copy.extras.ear)}"><button type="button" data-testid="ear-left" class="ear-l"><span aria-hidden="true">✕ </span>${t(copy.extras.ear_left)}</button><button type="button" data-testid="ear-right" class="ear-r"><span aria-hidden="true">○ </span>${t(copy.extras.ear_right)}</button></div>
<div class="chart ag" data-testid="audiogram" data-audiogram tabindex="0" role="slider" aria-orientation="vertical" aria-label="${t(copy.audiogram.title)}"></div>
<div class="bands" role="group" aria-labelledby="audiogram-title">${bands}</div>
<p class="hint" data-testid="cap-note" role="status" hidden>${t(copy.audiogram.capped)}</p>
<h3 id="aid-title">${t(copy.aid.fit)}</h3>
<p class="hint">${t(copy.aid.fit_hint)}</p>
<p class="hint">${t(copy.aid.range_hint)}</p>
<div class="eq" role="group" aria-labelledby="aid-title">${aidGains}</div>
<p class="rlabel" id="ratio-label">${t(copy.aid.compression)}</p>
<div class="seg" role="group" aria-labelledby="ratio-label" data-testid="aid-ratio">${ratios}</div>
<p class="hint" data-testid="aid-note">${t(copy.aid.compression_help)}</p>
${button('aid-reset', copy.aid.reset, ' class="pill reset"')}
<h3 id="extras-title">${t(copy.extras.title)}</h3>
<label class="link chk"><input type="checkbox" data-testid="tinnitus">${t(copy.extras.tinnitus)}</label>
<div class="ringing" data-tinnitus hidden>
<p class="hint" data-testid="tinnitus-note">${t(copy.extras.tinnitus_help)}</p>
<label class="vol"><span>${t(copy.extras.pitch)}</span><span class="rv" data-testid="tinnitus-pitch-value"></span><input type="range" data-testid="tinnitus-pitch" min="1000" max="10000" step="100" value="4000" autocomplete="off"></label>
<label class="vol"><span>${t(copy.extras.level)}</span><span class="rv" data-testid="tinnitus-level-value"></span><input type="range" data-testid="tinnitus-level" min="-60" max="-20" step="1" value="-45" autocomplete="off"></label>
<div class="seg" role="group" aria-label="${t(copy.extras.ear)}" data-testid="tinnitus-ear">${['left', 'right', 'both'].map((ear) => button(`tinnitus-ear-${ear}`, copy.extras[`ear_${ear}`])).join('')}</div>
${button('tinnitus-reset', copy.extras.reset, ' class="pill reset"')}
</div>
</details>
<footer>
${footer}
</footer>
<dialog class="card setup" data-testid="setup" aria-labelledby="setup-title">
<h2 class="title" id="setup-title">${t(copy.setup.title)}</h2>
<p>${t(copy.setup.device)} ${t(copy.setup.headphones)}</p>
<div class="row">${button('check-left', copy.setup.check_left)}${button('check-right', copy.setup.check_right)}</div>
<p>${t(copy.setup.volume)}</p>
<div class="row">${button('reference', copy.setup.reference)}</div>
${slider()}
<p class="help" data-testid="no-sound-help">${t(copy.setup.no_sound)}</p>
<div class="row">${button('setup-skip', copy.setup.skip)}${button('setup-done', copy.setup.done, ' class="go"')}</div>
</dialog>`;
}
