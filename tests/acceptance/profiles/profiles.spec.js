// TC-008 TC-009 TC-068 TC-070 TC-113 TC-114 TC-115 TC-130 TC-132 TC-217 TC-218
import { test, expect } from '@playwright/test';
import {
  copy, id, open, playback, waitPlaying, startPlaying, openAdvanced, settings, presets,
  expectEars, setBand, BANDS, soundStates, expectPictureMatchesHeard,
} from './profile-helpers.js';

async function describedKinds(page) {
  const p = await presets();
  const cases = [
    ['age', copy.profile.age_name, copy.profile.age_desc, p.age],
    ['noise', copy.profile.noise_name, copy.profile.noise_desc, p.noise],
  ];
  for (const [kind, name, desc, ears] of cases) {
    await id(page, `kind-${kind}`).click();
    await expect(id(page, 'profile-name')).toContainText(name);
    await expect(id(page, 'profile-desc')).toContainText(desc);
    await expectEars(page, ears);
  }
  await id(page, 'kind-overall').click();
  await expect(id(page, 'severity')).toBeVisible();
  const steps = ['normal', 'mild', 'moderate', 'severe'];
  for (let i = 0; i < steps.length; i++) {
    await id(page, 'severity').fill(String(i));
    await expect(id(page, 'profile-name')).toContainText(copy.profile[`${steps[i]}_name`]);
    await expect(id(page, 'profile-desc')).toContainText(copy.profile[`${steps[i]}_desc`]);
    await expectEars(page, p[steps[i]]);
  }
}

test('TC-008 Age, Noise, Overall slider and Custom work with descriptions; Age preselected', async ({ page }) => {
  await open(page);
  expect((await settings(page)).profile).toBe('age');
  await expect(id(page, 'profile-name')).toContainText(copy.profile.age_name);
  await expect(id(page, 'profile-desc')).toContainText(copy.profile.age_desc);
  await expect(id(page, 'severity')).toBeHidden();
  await describedKinds(page);
  await id(page, 'kind-custom').click();
  await expect(id(page, 'profile-name')).toContainText(copy.profile.custom_name);
  await expect(id(page, 'profile-desc')).toContainText(copy.profile.custom_desc);
});

async function presetFillsAndResumes(page) {
  await open(page);
  await startPlaying(page);
  const p = await presets();
  const before = (await playback(page)).position;
  await id(page, 'kind-noise').click();
  await expectEars(page, p.noise);
  await waitPlaying(page);
  const after = (await playback(page)).position;
  expect(after, 'playback resumes in place, not from the start').toBeGreaterThanOrEqual(before - 0.5);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('3');
  await expectEars(page, p.severe);
  await waitPlaying(page);
  expect((await playback(page)).position).toBeGreaterThanOrEqual(before - 0.5);
}

async function customReturns(page) {
  await open(page);
  const p = await presets();
  await id(page, 'kind-custom').click();
  await expect(id(page, 'advanced')).toHaveAttribute('open', '');
  await setBand(page, 1000, 50);
  let s = await settings(page);
  expect(s.profile).toBe('custom');
  const custom = s.ears.left;
  expect(custom[BANDS.indexOf(1000)]).toBe(50);
  await id(page, 'kind-age').click();
  await expectEars(page, p.age);
  await id(page, 'kind-custom').click();
  s = await settings(page);
  expect(s.profile).toBe('custom');
  expect(s.ears.left).toEqual(custom);
  expect(s.ears.right).toEqual(custom);
  await expect(id(page, 'advanced')).toHaveAttribute('open', '');
}

test('TC-009 choosing a preset fills both ears; custom returns, opens Advanced; playback resumes in place', async ({ page }) => {
  await presetFillsAndResumes(page);
  await customReturns(page);
});
test('TC-068 Age, Noise or a severity step fills both ears and playback resumes in place (T-006#AC-1)', async ({ page }) => {
  await presetFillsAndResumes(page);
});
test('TC-070 stored custom values return when Custom is chosen and Advanced opens (T-006#AC-2)', async ({ page }) => {
  await customReturns(page);
});

test('TC-113 Speech and Everyday tabs show 23 and 13 sounds; Ling Six circled', async ({ page }) => {
  await open(page);
  await expect(id(page, 'picture')).toBeVisible();
  await expect(id(page, 'view-speech')).toContainText(copy.picture.speech);
  await expect(id(page, 'view-every')).toContainText(copy.picture.every);
  await id(page, 'view-speech').click();
  await expect(page.locator('[data-testid^="sound-"]:visible')).toHaveCount(23);
  await expect(id(page, 'picture')).toContainText(copy.picture.ling);
  await id(page, 'view-every').click();
  await expect(page.locator('[data-testid^="sound-"]:visible')).toHaveCount(13);
  await expect(id(page, 'picture')).not.toContainText(copy.picture.ling);
});

test('TC-114 either-ear rule fades unheard sounds and the count matches', async ({ page }) => {
  await open(page);
  const p = await presets();
  await id(page, 'kind-custom').click();
  await id(page, 'link-ears').uncheck();
  await id(page, 'ear-left').click();
  for (const hz of BANDS) await setBand(page, hz, 90);
  await id(page, 'ear-right').click();
  for (const hz of BANDS) await setBand(page, hz, 0);
  const s = await settings(page);
  expect(s.ears.left.every((v) => v === 90)).toBe(true);
  expect(s.ears.right.every((v) => v === 0)).toBe(true);
  // Right ear is normal, so every sound above 0 dB HL is heard through it.
  const states = await soundStates(page);
  const unheard = Object.entries(states).filter(([, h]) => !h).map(([k]) => k);
  expect(unheard.length).toBeLessThan(Object.keys(states).length);
  await expect(id(page, 'picture')).toContainText(copy.picture.faded);
  await expectPictureMatchesHeard(page);
  // Both ears at severe: some sounds fade and count drops accordingly.
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('3');
  const severe = await soundStates(page);
  expect(Object.values(severe).filter((h) => !h).length).toBeGreaterThan(0);
  await expectPictureMatchesHeard(page);
  void p;
});

test('TC-115 aid gain brings sounds back; screen-reader list matches', async ({ page }) => {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  const off = await soundStates(page);
  await id(page, 'aid-on').click();
  const on = await soundStates(page);
  const missedOff = Object.keys(off).filter((k) => !off[k]);
  expect(missedOff.length).toBeGreaterThan(0);
  for (const k of Object.keys(off)) if (off[k]) expect(on[k], `${k} stays heard`).toBe(true);
  expect(Object.keys(on).filter((k) => on[k]).length).toBeGreaterThan(Object.keys(off).filter((k) => off[k]).length);
  await expectPictureMatchesHeard(page);
  await id(page, 'aid-off').click();
  expect(await soundStates(page)).toEqual(off);
});

test('TC-130 for any profile the ears, tabs, faded sounds and count match heard()', async ({ page }) => {
  await open(page);
  for (const kind of ['age', 'noise']) {
    await id(page, `kind-${kind}`).click();
    await expectPictureMatchesHeard(page);
  }
  await id(page, 'kind-overall').click();
  for (let i = 0; i < 4; i++) {
    await id(page, 'severity').fill(String(i));
    await expectPictureMatchesHeard(page);
  }
  await id(page, 'kind-custom').click();
  await setBand(page, 4000, 100);
  await expectPictureMatchesHeard(page);
  await id(page, 'aid-on').click();
  await expectPictureMatchesHeard(page);
});

test('TC-132 heard and missed sounds are listed for screen readers; labels legible at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  const { SPEECH } = await import('../../../src/core/picture.js');
  const states = await soundStates(page);
  expect(Object.keys(states).length).toBe(SPEECH.length);
  // Each sound is reachable as text (not only by colour) and its state is stated in words.
  const words = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="sound-"]')].map((e) => {
    const holder = e.closest('li') || e;
    return { id: e.dataset.testid.slice(6), heard: e.dataset.heard,
      text: `${e.getAttribute('aria-label') || ''} ${holder.textContent || ''}`.trim() };
  }));
  for (const w of words) {
    expect(w.text.length, `${w.id} has an accessible label`).toBeGreaterThan(0);
    expect(w.text, `${w.id} states heard or missed`).toMatch(/heard|missed|not heard/i);
  }
  expect(words.some((w) => w.heard === 'false')).toBe(true);
  // No horizontal scrolling at 360 px.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(id(page, 'heard-count')).toBeVisible();
});

// TC-217 TC-218 (FR-13 AC-6, T-045): the sound picture collapses under a Speech Banana Audiogram header.
const toggle = (page) => id(page, 'picture-toggle');
const summary = (page) => toggle(page).locator('summary');
const isOpen = (page) => toggle(page).evaluate((e) => e.open);

test('TC-217 header collapses and expands the picture by click, Enter and Space; presets stay visible (T-045#AC-1, AC-2)', async ({ page }) => {
  await open(page);
  await expect(toggle(page)).toHaveJSProperty('open', true);
  await expect(summary(page)).toContainText(copy.picture.title);
  await expect(id(page, 'view-speech')).toBeVisible();
  await expect(id(page, 'picture')).toBeVisible();
  await id(page, 'kind-overall').click();
  for (const how of ['click', 'Enter', 'Space']) {
    if (how === 'click') await summary(page).click();
    else { await summary(page).focus(); await page.keyboard.press(how === 'Space' ? 'Space' : 'Enter'); }
    expect(await isOpen(page), `${how} collapses`).toBe(false);
    await expect(id(page, 'picture')).toBeHidden();
    await expect(id(page, 'view-speech')).toBeHidden();
    await expect(id(page, 'view-every')).toBeHidden();
    for (const kind of ['age', 'noise', 'overall', 'custom']) await expect(id(page, `kind-${kind}`)).toBeVisible();
    await expect(id(page, 'severity')).toBeVisible();
    await expect(id(page, 'profile-name')).toBeVisible();
    await expect(id(page, 'profile-desc')).toBeVisible();
    if (how === 'click') await summary(page).click();
    else await page.keyboard.press(how === 'Space' ? 'Space' : 'Enter');
    expect(await isOpen(page), `${how} expands`).toBe(true);
    await expect(id(page, 'picture')).toBeVisible();
  }
});

test('TC-218 after collapsing and expanding, the chosen tab, count and chart are unchanged (T-045#AC-3)', async ({ page }) => {
  await open(page);
  await id(page, 'kind-overall').click();
  await id(page, 'severity').fill('2');
  await id(page, 'view-every').click();
  const count = await id(page, 'heard-count').innerText();
  const states = await soundStates(page);
  await summary(page).click();
  await expect(id(page, 'picture')).toBeHidden();
  await summary(page).click();
  await expect(id(page, 'picture')).toBeVisible();
  await expect(page.locator('[data-testid^="sound-"]:visible')).toHaveCount(13);
  await expect(id(page, 'heard-count')).toHaveText(count);
  expect(await soundStates(page)).toEqual(states);
});
