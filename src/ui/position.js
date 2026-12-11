// The progress bar under Play. A drag or a held key moves only the bar and its readout; the seek is made on release.
import { clock, elapsedOf } from './clock.js';

const STEP = 0.1; // the range's step, as in the markup
const ARROWS = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 };
const OTHER_KEYS = ['Home', 'End', 'PageUp', 'PageDown'];

export function positionBar({ bar, readout, text, position, duration, seek, defer = setTimeout }) {
  let held = false; // the thumb is held: playback ticks leave it alone
  let moved = false; // and it has been moved, so letting go seeks
  let key = false; // held by a key: 'change' waits for keyup
  let press = 0; // counts pointer presses

  const show = (seconds) => {
    const total = duration();
    const shown = elapsedOf(seconds, total);
    if (readout.textContent !== shown) readout.textContent = shown;
    bar.setAttribute('aria-valuetext', text.replace('{time}', clock(Math.min(seconds, total))).replace('{total}', clock(total)));
  };
  const draw = () => {
    if (held) return;
    bar.max = String(duration());
    bar.value = String(position());
    show(position());
  };
  const move = () => {
    held = true;
    moved = true;
    show(Number(bar.value));
  };
  const reset = () => {
    held = false;
    moved = false;
    key = false;
  };
  const release = () => {
    const wanted = moved;
    reset();
    if (!wanted) {
      draw();
      return;
    }
    const total = duration();
    const value = Number(bar.value);
    // The thumb stops at the last whole step, so that step is the end.
    seek(value + STEP - 1e-9 > total ? total : value);
  };

  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    press++;
    held = true;
  });
  bar.addEventListener('input', move);
  bar.addEventListener('change', () => {
    if (!key) release();
  });
  // A drag that ends where it began fires no 'change': let go after the 'change' of a normal release has had its turn.
  for (const end of ['pointerup', 'pointercancel']) {
    bar.addEventListener(end, () => {
      const ended = press;
      // The next press may come before this timer runs.
      defer(() => {
        if (held && !key && ended === press) release();
      });
    });
  }
  bar.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = ARROWS[event.key];
    if (!step && !OTHER_KEYS.includes(event.key)) return;
    key = true;
    held = true;
    if (!step) return; // the browser moves the thumb
    event.preventDefault();
    bar.value = String(Number(bar.value) + step);
    move();
  });
  bar.addEventListener('keyup', () => {
    if (key) release();
  });
  bar.addEventListener('blur', () => {
    if (held) release();
  });

  return { draw, reset };
}
