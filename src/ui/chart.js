// The chart frame shared by the sound picture (FR-13) and the audiogram (FR-8): gridlines, tick labels,
// axis titles and ear markers on a log-frequency by dB HL plane. Returns SVG markup strings.
import { BANDS } from '../dsp/constants.js';
import { escapeHtml } from './layout.js';

export const MARGIN = { left: 54, right: 14, top: 44, bottom: 12 };
const IN_BETWEEN = new Set([750, 1500, 3000, 6000]); // drawn dashed and left unlabelled
const round = (n) => Math.round(n * 10) / 10;
const bandLabel = (hz) => (hz < 1000 ? String(hz) : `${hz / 1000}k`);

// X(hz) and Y(dB) map to chart coordinates; louder is lower.
export function chartFrame({ width, height, lo, hi, xTitle, yTitle }) {
  const { left, right, top, bottom } = MARGIN;
  const octaves = Math.log2(BANDS.at(-1) / BANDS[0]);
  const X = (hz) => round(left + (Math.log2(hz / BANDS[0]) / octaves) * (width - left - right));
  const Y = (db) => round(top + ((db - lo) / (hi - lo)) * (height - top - bottom));
  let svg = `<text class="axis" x="${(left + width - right) / 2}" y="14" text-anchor="middle">${escapeHtml(xTitle)}</text>`
    + `<text class="axis" transform="translate(13 ${(top + height - bottom) / 2}) rotate(-90)" text-anchor="middle">${escapeHtml(yTitle)}</text>`;
  for (let db = Math.ceil(lo / 10) * 10; db <= hi; db += 10) {
    svg += `<line class="grid" x1="${left}" x2="${width - right}" y1="${Y(db)}" y2="${Y(db)}"/>`;
    if (db % 20 === 0) svg += `<text x="${left - 8}" y="${Y(db) + 4}" text-anchor="end">${db}</text>`;
  }
  for (const hz of BANDS) {
    const mid = IN_BETWEEN.has(hz);
    svg += `<line class="grid${mid ? ' mid' : ''}" x1="${X(hz)}" x2="${X(hz)}" y1="${Y(lo)}" y2="${Y(hi)}"/>`;
    if (!mid) svg += `<text x="${X(hz)}" y="34" text-anchor="middle">${bandLabel(hz)}</text>`;
  }
  return { X, Y, svg, lo, hi, width, height };
}

export const chartSvg = ({ width, height, label, body }) => `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label).replaceAll('"', '&quot;')}">${body}</svg>`;

// Audiology convention: right ear red circles, left ear blue crosses. Values outside the chart sit on its edge.
export function earMarkers({ X, Y, lo, hi, ears, r }) {
  return ['right', 'left'].map((ear) => {
    const points = ears[ear].map((value, i) => ({ hz: BANDS[i], value: Math.max(lo, Math.min(hi, value)) }))
      .map(({ hz, value }) => ({ hz, value, x: X(hz), y: Y(value) }));
    const marks = points.map(({ hz, value, x, y }) => {
      const data = `data-hz="${hz}" data-value="${value}"`;
      if (ear === 'right') return `<circle ${data} cx="${x}" cy="${y}" r="${r}"/>`;
      const d = round(r * 0.75);
      return `<path ${data} d="M${round(x - d)} ${round(y - d)}l${2 * d} ${2 * d}m0 ${-2 * d}l${-2 * d} ${2 * d}"/>`;
    }).join('');
    const line = points.map(({ x, y }) => `${x},${y}`).join(' ');
    return `<g class="e-${ear === 'right' ? 'r' : 'l'}" data-ear="${ear}"><polyline points="${line}"/>${marks}</g>`;
  }).join('');
}
