// The editable audiogram chart (FR-8): the shared chart frame with both ears and a cursor on the band being edited.
import { BANDS } from '../dsp/constants.js';
import { chartFrame, chartSvg, earMarkers } from './chart.js';
import { MIN_THRESHOLD, MAX_THRESHOLD } from '../core/state.js';

export const AUDIOGRAM = { lo: MIN_THRESHOLD, hi: MAX_THRESHOLD, height: 380 };

// band: the index being edited on the selected ear, or null while the chart is not in use.
export function buildAudiogram({ settings, width, copy, ear, band }) {
  const { lo, hi, height } = AUDIOGRAM;
  const frame = chartFrame({ width, height, lo, hi, xTitle: copy.picture.x_axis, yTitle: copy.picture.y_axis, copy });
  const { X, Y } = frame;
  let body = frame.svg + earMarkers({ ...frame, ears: settings.ears, r: 7 });
  if (band !== null) {
    const value = Math.max(lo, Math.min(hi, settings.ears[ear][band]));
    body += `<circle class="cursor" cx="${X(BANDS[band])}" cy="${Y(value)}" r="13"/>`;
  }
  return {
    svg: chartSvg({ width, height, label: copy.audiogram.title, body }),
    bandX: BANDS.map(X),
    top: Y(lo),
    bottom: Y(hi),
    lo,
    hi,
    width,
    height,
  };
}
