// TC-136 (T-019#AC-1, FR-7): Skip resets a volume raised in setup
import { test, expect } from '@playwright/test';
import { id, open, playback } from './page-helpers.js';

test('TC-136 Skip after raising the volume in setup sets volume and slider to 0.25', async ({ page }) => {
  await open(page);
  await id(page, 'play').click();
  const setup = id(page, 'setup');
  await expect(setup).toBeVisible();
  const slider = setup.getByRole('slider');
  await slider.fill('0.8');
  await expect.poll(async () => (await playback(page)).volume).toBe(0.8);
  await id(page, 'setup-skip').click();
  await expect(setup).toBeHidden();
  expect((await playback(page)).volume).toBe(0.25);
  await expect(id(page, 'volume')).toHaveValue('0.25');
  await id(page, 'setup-reopen').click();
  await expect(slider).toHaveValue('0.25');
});
