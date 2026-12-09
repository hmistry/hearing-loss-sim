// The sound picture (FR-13): speech or everyday sounds on the shared chart, faded when not heard.
import { SPEECH, EVERYDAY, heard } from '../core/picture.js';
import { BANDS } from '../dsp/constants.js';
import { chartFrame, chartSvg, earMarkers, MARGIN } from './chart.js';
import { escapeHtml } from './layout.js';

// Lucide icon per everyday sound; build.mjs embeds the shapes as __ICONS__.
export const EVERY_ICONS = {
  leaves: 'leaf', birds: 'bird', drip: 'droplet', watch: 'watch', baby: 'baby', dog: 'dog', piano: 'piano',
  phone: 'phone', mower: 'tractor', helicopter: 'helicopter', truck: 'truck', band: 'guitar', plane: 'plane',
};

const VIEWS = {
  speech: { list: SPEECH, lo: 10, hi: 80, count: 'speech_count', height: 350 },
  every: { list: EVERYDAY, lo: -10, hi: 120, count: 'every_count', height: 350 },
};
// The speech banana: where the sounds of speech fall, as [Hz, dB HL].
const BANANA = [[150, 25], [300, 31], [700, 36], [1500, 31], [3000, 27], [5000, 22], [7500, 22], [7500, 34],
  [5000, 48], [3000, 57], [1500, 65], [700, 66], [350, 62], [200, 48], [140, 30]];

const CHAR = 7.5; // estimated width of one label character at the 13 px chart text size
const LINE = 14; // label box height
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Places each label at the first candidate that stays inside the chart and clear of every placed label and
// every other sound's icon or ring; a sound whose candidates all collide gets no label (null) and stays in the
// text list. Pure and deterministic: items are [{ id, fixed: box|null, candidates: [{ x, y, anchor, box }] }].
export function placeLabels(items, width, height) {
  const placed = [];
  const out = {};
  for (const { id, candidates } of items) {
    const others = items.filter((o) => o.id !== id && o.fixed).map((o) => o.fixed);
    const pick = candidates.find(({ box }) => box.x0 >= 0 && box.x1 <= width && box.y0 >= 0 && box.y1 <= height
      && ![...placed, ...others].some((b) => overlaps(box, b)));
    out[id] = pick ?? null;
    if (pick) placed.push(pick.box);
  }
  return out;
}

// A label's box from its text anchor point (the baseline sits 4 px below the sound's centre line).
export function labelBox(x, y, anchor, name) {
  const w = name.length * CHAR;
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return { x0, x1: x0 + w, y0: y - 10, y1: y - 10 + LINE };
}

// The count line "19 of 23 speech sounds heard" as the figures, the words and the numbers behind the dashes.
export function splitCount(text) {
  const m = /^(\d+) of (\d+) (.+)$/.exec(text);
  return m ? { figures: `${m[1]} of ${m[2]}`, label: m[3], heard: Number(m[1]), total: Number(m[2]) }
    : { figures: text, label: '', heard: 0, total: 0 };
}

export function buildPicture({ settings, view, width, copy, icons }) {
  const { list, lo, hi, count, height } = VIEWS[view];
  const text = copy.picture;
  const { left, right } = MARGIN;
  const frame = chartFrame({ width, height, lo, hi, xTitle: text.x_axis, yTitle: text.y_axis, copy });
  const { X, Y } = frame;
  const speech = view === 'speech';
  let body = frame.svg;
  if (speech) body += `<polygon class="banana" aria-hidden="true" points="${BANANA.map(([hz, db]) => `${X(hz)},${Y(db)}`).join(' ')}"/>`;
  // Where the better ear starts to hear, with the aid's gain as in heard(): quieter than this line is lost.
  const gain = (ear, i) => (settings.aid.enabled ? settings.aid[ear].gains[i] : 0);
  const best = settings.ears.left.map((v, i) => Math.min(v - gain('left', i), settings.ears.right[i] - gain('right', i)));
  const edge = best.map((v, i) => `${X(BANDS[i])},${Y(Math.max(lo, Math.min(hi, v)))}`);
  body += `<path class="lost" d="M${X(BANDS[0])} ${Y(lo)}L${edge.join('L')}L${X(BANDS.at(-1))} ${Y(lo)}Z"/>`;
  body += earMarkers({ ...frame, ears: settings.ears, r: 4.5 });

  const middle = (left + width - right) / 2;
  const names = {};
  const heardIds = [];
  const missedIds = [];
  const sounds = list.map((sound) => {
    const ok = heard(sound, settings);
    const name = speech ? sound.id : text[sound.id];
    names[sound.id] = name;
    (ok ? heardIds : missedIds).push(sound.id);
    const y = Y(sound.level);
    if (speech) {
      const x = Math.max(left + 12, Math.min(width - right, X(sound.hz)));
      const fixed = sound.ling ? { x0: x - 12, x1: x + 12, y0: y - 12, y1: y + 12 } : null;
      const candidates = [0, -LINE, LINE, -2 * LINE, 2 * LINE].map((dy) => ({ x, y: y + 4 + dy, anchor: 'middle', box: labelBox(x, y + 4 + dy, 'middle', name) }));
      return { id: sound.id, ok, name, x, y, fixed, candidates };
    }
    const x = Math.max(left + 12, Math.min(width - right - 12, X(sound.hz)));
    const onRight = x > middle; // names run away from the nearer edge so that they stay inside
    const sides = onRight ? [['end', x - 12], ['start', x + 12]] : [['start', x + 12], ['end', x - 12]];
    const candidates = [0, -LINE, LINE, -2 * LINE, 2 * LINE].flatMap((dy) => sides.map(([anchor, lx]) => ({ x: lx, y: y + 4 + dy, anchor, box: labelBox(lx, y + 4 + dy, anchor, name) })));
    return { id: sound.id, ok, name, x, y, fixed: { x0: x - 8, x1: x + 8, y0: y - 8, y1: y + 8 }, candidates };
  });
  const spots = placeLabels(sounds, width, height);
  for (const { id, ok, name, x, y, fixed } of sounds) {
    const label = text[ok ? 'sound_heard' : 'sound_missed'].replace('{name}', name);
    const attrs = `class="snd${ok ? '' : ' gone'}" data-testid="sound-${id}" data-heard="${ok}" aria-label="${escapeHtml(label)}"`;
    const spot = spots[id];
    const word = spot ? `<text x="${spot.x}" y="${spot.y}" text-anchor="${spot.anchor}">${escapeHtml(name)}</text>` : '';
    if (speech) {
      const ring = fixed ? `<circle class="ling" cx="${x}" cy="${y}" r="12"/>` : '';
      body += `<g ${attrs}>${ring}${word}</g>`;
    } else {
      const shapes = icons[EVERY_ICONS[id]] ?? '';
      body += `<g ${attrs}><svg x="${x - 8}" y="${y - 8}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>${word}</g>`;
    }
  }
  const items = (ids) => ids.map((id) => `<li>${escapeHtml(names[id])}</li>`).join('');
  const section = (title, ids) => (ids.length ? `<h3>${escapeHtml(title)}</h3><ul>${items(ids)}</ul>` : '');
  return {
    svg: chartSvg({ width, height, label: text.chart_label, body }),
    count: text[count].replace('{n}', heardIds.length).replace('{m}', list.length),
    list: section(text.heard_list, heardIds) + section(text.missed_list, missedIds),
    ling: speech ? text.ling : '',
  };
}
