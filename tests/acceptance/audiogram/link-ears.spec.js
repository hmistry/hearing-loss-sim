// TC-208 TC-210 (FR-8 AC-5): ticking Same for both ears copies the selected ear's curve to both
import { test, expect } from '@playwright/test';
import { id, open, openAdvanced, settings, setBand, BANDS, setLink, selectEar, startPlaying } from './audiogram-helpers.js';
import { expectPictureMatchesHeard } from '../profiles/profile-helpers.js';
import { bufferStats, matchesRendered } from '../simulation/page-helpers.js';

// Level difference in dB between the two channels of the last buffer given to the player.
const channelDiff = async (page) => {
  const s = await bufferStats(page);
  return Math.abs(s.left.rms - s.right.rms);
};
const gainValues = async (page) => {
  const values = [];
  for (const hz of BANDS) values.push(await id(page, `aid-gain-${hz}`).inputValue());
  return values;
};

// Unlinked: left ear flat 5 dB HL, right ear flat 45 dB HL.
async function differingEars(page) {
  await openAdvanced(page);
  await setLink(page, false);
  for (const [ear, value] of [['left', 5], ['right', 45]]) {
    await selectEar(page, ear);
    for (const hz of BANDS) await setBand(page, hz, value);
  }
}

test('TC-208 ticking Same for both ears copies the selected ear to both; picture, aid fit and playback follow (T-042#AC-1)', async ({ page }) => {
  test.setTimeout(120000);
  await open(page);
  for (const ear of ['right', 'left']) {
    if (ear === 'left') await page.reload();
    await differingEars(page);
    await selectEar(page, ear);
    const before = await settings(page);
    expect(before.ears.left).not.toEqual(before.ears.right);
    expect(before.aid.left.gains).not.toEqual(before.aid.right.gains);
    await expectPictureMatchesHeard(page);
    const heardBefore = await id(page, 'heard-count').innerText();

    await startPlaying(page);
    await id(page, 'mode-processed').click();
    await expect.poll(() => matchesRendered(page, 'loss'), { timeout: 15000 }).toBe(true);
    expect(await channelDiff(page), 'ears sound different before').toBeGreaterThan(3);

    await setLink(page, true);
    const after = await settings(page);
    expect(after.linkEars).toBe(true);
    expect(after.profile).toBe('custom');
    expect(after.ears.left, `left takes the ${ear} curve`).toEqual(before.ears[ear]);
    expect(after.ears.right, `right takes the ${ear} curve`).toEqual(before.ears[ear]);
    expect(after.custom.left).toEqual(before.ears[ear]);
    expect(after.custom.right).toEqual(before.ears[ear]);

    // Aid fit refits from the copied curve, in settings and in the sliders of either ear.
    expect(after.aid.left.gains).toEqual(before.aid[ear].gains);
    expect(after.aid.right.gains).toEqual(before.aid[ear].gains);
    for (const shown of ['right', 'left']) {
      await selectEar(page, shown);
      await expect.poll(() => gainValues(page)).toEqual(before.aid[ear].gains.map(String));
    }

    // Playback uses it.
    await expect.poll(() => channelDiff(page), { timeout: 15000 }).toBeLessThan(0.5);
    await expect.poll(() => matchesRendered(page, 'loss'), { timeout: 15000 }).toBe(true);

    // Sound picture follows; copying the worse ear leaves fewer sounds heard.
    await expectPictureMatchesHeard(page);
    if (ear === 'right') await expect(id(page, 'heard-count')).not.toHaveText(heardBefore);
  }
});

test('TC-210 ticking Same for both ears with equal curves leaves profile and edited aid gains unchanged (T-042#AC-2)', async ({ page }) => {
  await open(page);
  await id(page, 'aid-on').click();
  await openAdvanced(page);
  await setLink(page, false);
  for (const [ear, value] of [['left', 33], ['right', 17]]) {
    await selectEar(page, ear);
    await id(page, 'aid-gain-2000').fill(String(value));
  }
  const before = await settings(page);
  expect(before.ears.left).toEqual(before.ears.right);
  expect(before.aid.left.gains[BANDS.indexOf(2000)]).toBe(33);
  expect(before.aid.right.gains[BANDS.indexOf(2000)]).toBe(17);

  // Either selected ear: only the flag changes.
  for (const ear of ['left', 'right']) {
    await setLink(page, false);
    await selectEar(page, ear);
    await setLink(page, true);
    const after = await settings(page);
    expect(after.linkEars).toBe(true);
    expect(after.profile).toBe(before.profile);
    expect(after.ears).toEqual(before.ears);
    expect(after.custom).toEqual(before.custom);
    expect(after.aid).toEqual(before.aid);
    await expect(id(page, 'aid-gain-2000')).toHaveValue(ear === 'left' ? '33' : '17');
  }
});
