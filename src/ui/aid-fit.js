// Aid fit controls: the gain sliders and the compression drop-down. Helpers over plain {value, textContent} objects.
import { MAX_AID_GAIN, MIN_RATIO, MAX_RATIO } from '../core/state.js';

// Fitted gains show one decimal at most; the slider thumb snaps to whole dB but the stored gain keeps its exact value.
export const gainText = (gain) => String(Math.round(gain * 10) / 10);
export const clampGain = (gain) => Math.min(MAX_AID_GAIN, Math.max(0, Number(gain) || 0));
export const nearestRatio = (ratio) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, Math.round(Number(ratio)) || MIN_RATIO));

// The slider snaps to whole dB, so what a screen reader speaks (aria-valuetext) is the readout, not the snapped value.
function setReadout(input, readout, gain) {
  readout.textContent = gainText(gain);
  input.setAttribute?.('aria-valuetext', readout.textContent);
}

export function showGain(input, readout, gain) {
  const shown = clampGain(gain);
  input.value = String(shown);
  setReadout(input, readout, shown);
}

// While dragging only the readout moves; nothing is applied until release.
export const previewGain = (input, readout) => setReadout(input, readout, clampGain(input.value));
