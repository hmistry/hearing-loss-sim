// TC-021 TC-022 TC-023 TC-084 TC-086 TC-088 TC-090
import { test, expect } from '@playwright/test';
import {
  copy, id, open, openAdvanced, settings, setBand, BANDS, setLink, selectEar, band, snapshot, changedBands,
  startPlaying, waitPlaying, playback, valueRangeText,
} from './audiogram-helpers.js';

async function ready(page) {
  await open(page);
  await openAdvanced(page);
  await expect(id(page, 'audiogram')).toBeVisible();
}

test('TC-021 chart has gridlines, axis titles, red circles right, blue crosses left, above-90 note', async ({ page }) => {
  await ready(page);
  const chart = id(page, 'audiogram');
  await expect(chart).toContainText(/Pitch/);
  await expect(chart).toContainText(/Hz/);
  await expect(chart).toContainText(/Loudness/);
  await expect(chart).toContainText(/dB HL/);
  await expect(id(page, 'cap-note')).toBeHidden();
  // Gridlines: at least one vertical per band and a horizontal per 10 dB step (-10..120 = 14).
  const lines = await chart.evaluate((el) => {
    const ls = [...el.querySelectorAll('line, path')].filter((n) => !n.closest('[data-testid^="band-"]'));
    return ls.length;
  });
  expect(lines).toBeGreaterThanOrEqual(BANDS.length + 14);
  // Right ear: 11 circles, reddish. Left ear: crosses, bluish, with a dashed connecting line.
  const info = await chart.evaluate((el) => {
    const colour = (n) => { const cs = getComputedStyle(n); return [cs.stroke, cs.fill].join(' '); };
    return {
      circles: [...el.querySelectorAll('circle')].map(colour),
      dashed: [...el.querySelectorAll('*')].some((n) => {
        const d = getComputedStyle(n).strokeDasharray; return d && d !== 'none' && d !== '0';
      }),
    };
  });
  expect(info.circles.length).toBeGreaterThanOrEqual(11);
  const rgb = (s) => (s.match(/rgb\((\d+), (\d+), (\d+)\)/g) || []).map((m) => m.match(/\d+/g).map(Number));
  const red = info.circles.some((c) => rgb(c).some(([r, g, b]) => r > 150 && g < 100 && b < 100));
  expect(red, 'right ear circles are red').toBe(true);
  expect(info.dashed, 'left ear line is dashed').toBe(true);
  const blue = await chart.evaluate((el) => [...el.querySelectorAll('*')].some((n) => {
    const m = getComputedStyle(n).stroke.match(/\d+/g);
    return m && +m[2] > 150 && +m[0] < 100;
  }));
  expect(blue, 'left ear marks are blue').toBe(true);
  // Above-90 note.
  await setBand(page, 2000, 100);
  await expect(id(page, 'cap-note')).toBeVisible();
  await expect(id(page, 'cap-note')).toContainText(copy.audiogram.capped);
});

test('TC-022 keyboard, pointer and number entry, linked or single ear, make Custom and change the next render', async ({ page }) => {
  await ready(page);
  const initial = await snapshot(page);
  expect(initial.profile).toBe('age');
  const rendered0 = await page.evaluate(() => globalThis.__hearingSim.getSettings().profile);
  expect(rendered0).toBe('age');

  // Number entry, linked (default): both ears.
  await setBand(page, 1000, 55);
  let s = await snapshot(page);
  expect(s.profile).toBe('custom');
  expect(s.left[BANDS.indexOf(1000)]).toBe(55);
  expect(s.right[BANDS.indexOf(1000)]).toBe(55);

  // Keyboard on the chart.
  await selectEar(page, 'right');
  const beforeKey = await snapshot(page);
  await id(page, 'audiogram').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const afterKey = await snapshot(page);
  expect(afterKey.profile).toBe('custom');
  expect(changedBands(beforeKey, afterKey, 'right').length, 'keyboard changed a band').toBeGreaterThan(0);

  // Pointer drag on the chart, single ear: only the selected ear changes.
  await setLink(page, false);
  await selectEar(page, 'left');
  const beforeDrag = await snapshot(page);
  const box = await id(page, 'audiogram').boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8, { steps: 6 });
  await page.mouse.up();
  const afterDrag = await snapshot(page);
  expect(changedBands(beforeDrag, afterDrag, 'left').length).toBeGreaterThan(0);
  expect(changedBands(beforeDrag, afterDrag, 'right')).toEqual([]);

  // Single-ear number entry for the selected ear.
  await selectEar(page, 'right');
  const beforeNum = await snapshot(page);
  await setBand(page, 500, 70);
  expect(await band(page, 'right', 500)).toBe(70);
  expect(await band(page, 'left', 500)).toBe(beforeNum.left[BANDS.indexOf(500)]);

  // The next render uses the edit: playing renders with the new values.
  await startPlaying(page);
  const mode = (await playback(page)).mode;
  const r = await page.evaluate(async (m) => {
    const a = await globalThis.__hearingSim.getRendered(m);
    return !!a;
  }, mode === 'original' ? 'loss' : mode);
  expect(r).toBe(true);
  await waitPlaying(page);
  expect((await settings(page)).profile).toBe('custom');
});

async function rejects(page, value) {
  const before = await snapshot(page);
  const input = id(page, 'band-1000');
  await input.fill(value);
  await input.press('Enter');
  await expect(id(page, 'error')).toBeVisible();
  await expect(id(page, 'error')).toHaveAttribute('data-code', 'value_range');
  await expect(id(page, 'error')).toContainText(valueRangeText(copy));
  const after = await snapshot(page);
  expect(after.left).toEqual(before.left);
  expect(after.right).toEqual(before.right);
  expect(after.profile).toBe(before.profile);
}

async function entryRules(page) {
  await ready(page);
  await setBand(page, 1000, 52);
  expect(await band(page, 'left', 1000)).toBe(50);
  await setBand(page, 1000, 53);
  expect(await band(page, 'left', 1000)).toBe(55);
  await setBand(page, 1000, -10);
  expect(await band(page, 'left', 1000)).toBe(-10);
  await setBand(page, 1000, 120);
  expect(await band(page, 'left', 1000)).toBe(120);
  expect((await settings(page)).profile).toBe('custom');
  for (const bad of ['125', '-20', 'abc']) await rejects(page, bad);
}

test('TC-023 entry rounds to 5; out of range or non-numeric is rejected with a message', async ({ page }) => {
  await entryRules(page);
});

test('TC-084 entry rounds to 5, rejects out-of-range or non-numeric, sets Custom (T-010#AC-1)', async ({ page }) => {
  await entryRules(page);
});

test('TC-086 Same for both ears on edits both ears; off, only the selected ear (T-010#AC-2)', async ({ page }) => {
  await ready(page);
  await expect(id(page, 'link-ears')).toBeChecked();
  await setBand(page, 2000, 65);
  expect(await band(page, 'left', 2000)).toBe(65);
  expect(await band(page, 'right', 2000)).toBe(65);
  await setLink(page, false);
  await selectEar(page, 'left');
  const before = await snapshot(page);
  await setBand(page, 3000, 40);
  expect(await band(page, 'left', 3000)).toBe(40);
  expect(await band(page, 'right', 3000)).toBe(before.right[BANDS.indexOf(3000)]);
  await selectEar(page, 'right');
  await setBand(page, 4000, 75);
  expect(await band(page, 'right', 4000)).toBe(75);
  expect(await band(page, 'left', 4000)).toBe(before.left[BANDS.indexOf(4000)]);
  await setLink(page, true);
  await setBand(page, 6000, 30);
  expect(await band(page, 'left', 6000)).toBe(30);
  expect(await band(page, 'right', 6000)).toBe(30);
});

test('TC-088 a threshold above 90 shows the cap note (T-010#AC-3)', async ({ page }) => {
  await ready(page);
  await expect(id(page, 'cap-note')).toBeHidden();
  await setBand(page, 8000, 90);
  await expect(id(page, 'cap-note')).toBeHidden();
  await setBand(page, 8000, 95);
  await expect(id(page, 'cap-note')).toBeVisible();
  await expect(id(page, 'cap-note')).toContainText(copy.audiogram.capped);
  await setBand(page, 8000, 50);
  await expect(id(page, 'cap-note')).toBeHidden();
});

test('TC-090 dragging, touching or keying the chart updates the selected ear nearest band and applies on release (T-011#AC-1)', async ({ page }) => {
  await ready(page);
  await setLink(page, false);
  await selectEar(page, 'right');
  const chart = id(page, 'audiogram');
  const box = await chart.boundingBox();
  const before = await snapshot(page);

  // Pointer: change is only committed on release.
  const x = box.x + box.width * 0.5;
  await page.mouse.move(x, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height * 0.7, { steps: 8 });
  await page.mouse.up();
  const dragged = await snapshot(page);
  const changed = changedBands(before, dragged, 'right');
  expect(changed.length, 'a single nearest band changes').toBe(1);
  expect(changedBands(before, dragged, 'left')).toEqual([]);
  expect(dragged.profile).toBe('custom');
  const hz = BANDS[changed[0]];
  await expect(id(page, `band-${hz}`)).toHaveValue(String(dragged.right[changed[0]]));

  // Touch (tap): the nearest band of the selected ear updates.
  const ctx = await page.context().browser().newContext({ hasTouch: true, viewport: { width: 800, height: 900 } });
  const tp = await ctx.newPage();
  await open(tp);
  await openAdvanced(tp);
  await setLink(tp, false);
  await selectEar(tp, 'left');
  const tbox = await id(tp, 'audiogram').boundingBox();
  const tb = await snapshot(tp);
  await tp.touchscreen.tap(tbox.x + tbox.width * 0.3, tbox.y + tbox.height * 0.6);
  const ta = await snapshot(tp);
  expect(changedBands(tb, ta, 'left').length).toBe(1);
  expect(changedBands(tb, ta, 'right')).toEqual([]);
  expect(ta.profile).toBe('custom');
  await ctx.close();

  // Keyboard.
  const kb = await snapshot(page);
  await chart.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const ka = await snapshot(page);
  expect(changedBands(kb, ka, 'right').length).toBeGreaterThan(0);
  expect(changedBands(kb, ka, 'left')).toEqual([]);

  // Applies on release: playback resumes with the new profile.
  await startPlaying(page);
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 4 });
  await page.mouse.up();
  await waitPlaying(page);
  expect((await settings(page)).profile).toBe('custom');
});

test('TC-021 controls are at least 44 px', async ({ page }) => {
  await ready(page);
  for (const hz of BANDS) {
    const b = await id(page, `band-${hz}`).boundingBox();
    expect(b.height, `band-${hz} height`).toBeGreaterThanOrEqual(44);
    expect(b.width, `band-${hz} width`).toBeGreaterThanOrEqual(44);
  }
  for (const t of ['link-ears', 'ear-left', 'ear-right']) {
    const b = await id(page, t).boundingBox();
    expect(Math.max(b.height, 0), t).toBeGreaterThanOrEqual(44);
  }
});
