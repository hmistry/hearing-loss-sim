// TC-212 TC-214 (FR-2 AC-3): the file drop area is reachable and usable from the keyboard
import { test, expect } from '@playwright/test';
import { id, open, fileTile } from './input-helpers.js';

const hasFocus = (page) =>
  id(page, 'file-area').evaluate((el) => el.contains(document.activeElement));
const ring = (page) => id(page, 'file-area').evaluate((el) => {
  const s = getComputedStyle(el);
  const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 &&
    !/transparent|, 0\)$/.test(s.outlineColor);
  return { outline: outline ? `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` : 'none', shadow: s.boxShadow };
});

// WebKit on macOS skips non-text controls on plain Tab; Option+Tab visits every control.
async function tabToArea(page, browserName) {
  const key = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await fileTile(page).click();
  await expect(id(page, 'file-area')).toBeVisible();
  // WebKit does not focus a clicked control, so start from the tile explicitly.
  await fileTile(page).focus();
  // Only the tiles after Your file lie between it and the area.
  for (let i = 0; i < 4 && !(await hasFocus(page)); i++) await page.keyboard.press(key);
  expect(await hasFocus(page), 'Tab from the tiles reaches the drop area').toBe(true);
}

test('TC-212 Tab from the tiles focuses the Your file area with a visible ring (T-043#AC-1)', async ({ page, browserName }) => {
  await open(page);
  await fileTile(page).click();
  const unfocused = await ring(page);
  await tabToArea(page, browserName);
  await expect.poll(async () => {
    const r = await ring(page);
    return (r.outline !== 'none' && r.outline !== unfocused.outline) ||
      (r.shadow !== 'none' && r.shadow !== unfocused.shadow);
  }, { message: 'the focused area shows an outline or shadow ring' }).toBe(true);
});

test('TC-214 Enter and Space on the focused area open the file picker (T-043#AC-2)', async ({ page, browserName }) => {
  await open(page);
  for (const key of ['Enter', 'Space']) {
    if (key === 'Space') await page.reload();
    await tabToArea(page, browserName);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 3000 }),
      page.keyboard.press(key),
    ]);
    expect(await chooser.element().getAttribute('data-testid'), `${key} opens the file picker`).toBe('file-input');
  }
});
