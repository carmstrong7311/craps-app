import { expect, type Page } from '@playwright/test';

/** Open the Live Table and sit down with seeded dice. */
export async function sitDown(page: Page, seed = 42) {
  await page.goto('./#/table');
  await page.getByTestId('start-seed').fill(String(seed));
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('live-table')).toBeVisible();
}

/** Roll and wait for the roll to land. */
export async function roll(page: Page) {
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('roll-result')).not.toContainText('Rolling', { timeout: 5000 });
}

export async function addPlayer(page: Page, strategyId: string, search: string) {
  await page.getByTestId('add-player-btn').click();
  await page.getByTestId('strategy-search').fill(search);
  await page.getByTestId(`strategy-${strategyId}`).click();
  await page.getByTestId('add-player-confirm').click();
  await expect(page.getByTestId('add-player')).toBeHidden();
}
