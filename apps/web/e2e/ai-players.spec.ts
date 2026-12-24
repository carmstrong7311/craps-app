import { expect, test } from '@playwright/test';
import { addPlayer, menu, roll, sitDown, spot } from './helpers';

test('add 3 AI players, roll, and check the leaderboard and summary', async ({ page }) => {
  await sitDown(page, 42);
  await addPlayer(page, 'pass_only', 'pass line');
  await addPlayer(page, 'iron_cross', 'iron');
  await addPlayer(page, 'molly', 'molly');
  await page.getByTestId('analytics-btn').click();
  const rows = page.getByTestId('leaderboard').locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(page.getByTestId('seat-row-you')).toBeVisible();
  await page.getByTestId('back-to-table').click();

  await page.getByTestId('chip-25').click();
  await spot(page, 'pass').click();
  for (let i = 0; i < 8; i++) await roll(page);

  await page.getByTestId('analytics-btn').click();
  // AI seats bet on the same dice: their handle is no longer zero.
  for (const name of ['Iron Cross', '3 Point Molly'])
    await expect(page.getByTestId(`seat-row-${name}`)).not.toContainText(/\$0$/);
  await expect(page.getByTestId('live-chart')).toBeVisible();

  await page.getByTestId('back-to-table').click();
  await menu(page, 'end-session');
  await expect(page.getByTestId('session-summary')).toBeVisible();
  await expect(page.getByTestId('summary-table').locator('tbody tr')).toHaveCount(4);
  await expect(page.getByTestId('best-callout')).toBeVisible();

  await page.getByTestId('run-in-lab').click();
  await expect(page.getByTestId('lab-screen')).toBeVisible();
  await expect(page.getByTestId('seed-input')).toHaveValue('42');
  await expect(page.getByTestId('line-seed')).toHaveText('42');
});
