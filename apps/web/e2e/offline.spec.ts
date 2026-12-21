import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('installable PWA works offline after the first visit', async ({ page, context }) => {
  await open(page, '#/table');
  const manifest = await page.locator('link[rel=manifest]').getAttribute('href');
  expect(manifest).toBeTruthy();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('start-panel')).toBeVisible();
  await page.getByTestId('tab-lab').click();
  await expect(page.getByTestId('stats-table')).toBeVisible({ timeout: 20_000 });
});
