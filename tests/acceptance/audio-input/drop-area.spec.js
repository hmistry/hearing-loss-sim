// TC-175 (FR-2 AC-4): the drop area closes with another tile; a drop on the sound card still loads
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { id, open, wavFile, source, fileTile, recordTile, mockMic } from './input-helpers.js';
import { voiceReady } from './recording-helpers.js';

async function dropOn(page, testid, name) {
  const b64 = readFileSync(wavFile(name, 1)).toString('base64');
  const data = await page.evaluateHandle(([s, n]) => {
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], n, { type: 'audio/wav' }));
    return transfer;
  }, [b64, name]);
  await id(page, testid).dispatchEvent('dragover', { dataTransfer: data });
  await id(page, testid).dispatchEvent('drop', { dataTransfer: data });
  await expect(id(page, 'source-info')).toContainText(name);
  expect((await source(page)).length).toBeGreaterThanOrEqual(48000 - 100);
  expect((await source(page)).length).toBeLessThanOrEqual(48000 + 100);
}

test('TC-175 choosing another tile closes the drop area; a file dropped on the card still loads', async ({ page }) => {
  await mockMic(page, 'ok');
  await open(page);
  await voiceReady(page);
  const area = id(page, 'file-area');
  for (const name of ['voice', 'noise', 'sweep', 'record']) {
    await fileTile(page).click();
    await expect(area).toBeVisible();
    if (name === 'record') await recordTile(page).click();
    else await id(page, `sample-${name}`).click();
    await expect(area).toBeHidden();
    // Drop on a tile of the card, with the area closed.
    await dropOn(page, 'sample-sweep', `card-${name}.wav`);
  }
});
