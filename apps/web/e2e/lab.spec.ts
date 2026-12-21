import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('Strategy Lab runs and exports CSV and PNG', async ({ page }) => {
  await open(page, '#/lab');
  await page.getByTestId('seed-input').fill('2024');
  await page.getByTestId('n-sessions').fill('50');
  await page.getByTestId('run-btn').click();
  await expect(page.getByTestId('seed-badge')).toHaveText('2024');
  await expect(page.getByTestId('stats-table')).toContainText('Session mean');

  const csv = page.waitForEvent('download');
  await page.getByTestId('csv-btn').click();
  const d1 = await csv;
  expect(d1.suggestedFilename()).toBe('craps-strategy-lab_seed2024.csv');
  const text = await (await d1.createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toMatch(/session/i);

  const png = page.waitForEvent('download');
  await page.getByTestId('png-btn').click();
  expect((await png).suggestedFilename()).toBe('craps-strategy-lab_seed2024.png');
});
