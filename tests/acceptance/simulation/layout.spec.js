// TC-024 (FR-12): page order, header, disclaimer, footer; Advanced starts collapsed
import { test, expect } from '@playwright/test';
import { copy, id, open } from './page-helpers.js';

test('TC-024 layout order matches and Advanced starts collapsed', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.app.title);
  await expect(id(page, 'disclaimer')).toContainText(copy.app.disclaimer);
  await expect(id(page, 'made-note')).toContainText(copy.app.made);
  await expect(id(page, 'advanced')).toBeVisible();
  await expect(id(page, 'advanced')).not.toHaveAttribute('open');
  await expect(id(page, 'advanced').locator(':scope > summary')).toContainText(copy.steps.advanced);

  // Visible text, in reading order. The Hearing aid card belongs to a later feature, so it is not required.
  const text = (await page.locator('body').innerText()).toLowerCase().replace(/\s+/g, ' ');
  const expected = [
    copy.app.title, copy.app.tagline, copy.app.how, copy.app.disclaimer,
    copy.steps.hearing, copy.steps.sound, copy.steps.listen, copy.steps.advanced, copy.app.made,
  ];
  let from = 0;
  for (const part of expected) {
    const at = text.indexOf(part.toLowerCase(), from);
    expect(at, `"${part}" is missing or out of order`).toBeGreaterThanOrEqual(0);
    from = at + part.length;
  }

  // One column: the main blocks go down the page without sharing a row.
  const boxes = [];
  for (const name of ['disclaimer', 'sample-voice', 'play', 'advanced', 'made-note']) {
    boxes.push(await id(page, name).boundingBox());
  }
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height - 1);
  }
});
