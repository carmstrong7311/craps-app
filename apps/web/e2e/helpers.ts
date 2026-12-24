import { expect, type Page } from '@playwright/test';

/** Open a screen and dismiss the first-run notice. */
export async function open(page: Page, hash: string) {
  await page.goto('./' + hash);
  await page.getByTestId('welcome-ok').click();
  await expect(page.getByTestId('welcome')).toBeHidden();
}

/** Open the Live Table and sit down with seeded dice. */
export async function sitDown(page: Page, seed = 42) {
  await open(page, '#/table');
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
  await page.getByTestId('analytics-btn').click();
  await page.getByTestId('add-player-btn').click();
  await page.getByTestId('strategy-search').fill(search);
  await page.getByTestId(`strategy-${strategyId}`).click();
  await page.getByTestId('add-player-confirm').click();
  await expect(page.getByTestId('add-player')).toBeHidden();
  await page.getByTestId('back-to-table').click();
}

/** Tap a betting area on its lettering (areas like the Pass Line wrap round others). */
export const spot = (page: Page, id: string) => page.locator(`[data-spot=${id}] .spot-label`).first();

/** Run a table-menu action such as "end-session". */
export async function menu(page: Page, id: string) {
  await page.getByTestId('table-menu-btn').click();
  await page.getByTestId(id).click();
}
