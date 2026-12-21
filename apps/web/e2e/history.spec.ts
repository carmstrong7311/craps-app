import { expect, test } from '@playwright/test';
import { addPlayer, roll, sitDown } from './helpers';

test('sessions are saved on device, replayable, exportable and clearable', async ({ page }) => {
  await sitDown(page, 7);
  await addPlayer(page, 'iron_cross', 'iron');
  await page.getByTestId('chip-25').click();
  await page.locator('[data-spot=pass]').click();
  for (let i = 0; i < 5; i++) await roll(page);
  await page.getByTestId('end-session').click();
  await page.getByTestId('summary-back').click();

  // Survives a reload: history and wallet come back from IndexedDB.
  await page.reload();
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expect(page.getByTestId('history-row')).toContainText('seed 7');

  await page.getByTestId('history-row').click();
  await expect(page.getByTestId('replay-pos')).toHaveText('Roll 5 / 5');
  await page.getByTestId('replay-prev').click();
  await page.getByTestId('replay-prev').click();
  await expect(page.getByTestId('replay-pos')).toHaveText('Roll 3 / 5');
  await expect(page.getByTestId('replay-board').locator('tbody tr')).toHaveCount(2);

  const dl = page.waitForEvent('download');
  await page.getByTestId('session-csv').click();
  expect((await dl).suggestedFilename()).toMatch(/^craps-session_\d{4}-\d\d-\d\d_7\.csv$/);

  await page.getByTestId('tab-settings').click();
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('clear-history').click();
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-row')).toHaveCount(0);
});

test('settings persist across reloads', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByTestId('setting-sound').uncheck();
  await page.waitForTimeout(300); // let the IndexedDB write land before reloading
  await page.reload();
  await expect(page.getByTestId('setting-sound')).not.toBeChecked();
});
