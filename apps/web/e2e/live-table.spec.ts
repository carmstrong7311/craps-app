import { expect, test } from '@playwright/test';
import { open, roll, sitDown } from './helpers';

test('place bets by tapping, roll, and see P/L update', async ({ page }) => {
  await sitDown(page, 42);
  await expect(page.getByTestId('bankroll')).toHaveText('$3,000');
  await page.getByTestId('chip-25').click();
  await page.locator('[data-spot=pass]').click();
  await page.locator('[data-spot=field]').click();
  await expect(page.getByTestId('at-risk')).toHaveText('$50');
  await expect(page.getByTestId('bankroll')).toHaveText('$2,950');

  // Roll until some bet resolves; the session P/L must move off zero.
  for (let i = 0; i < 10; i++) {
    await roll(page);
    const pnl = (await page.getByTestId('session-pnl').textContent()) ?? '';
    if (!pnl.includes('$0')) break;
    if ((await page.locator('[data-spot=field][aria-label*="your"]').count()) === 0)
      await page.locator('[data-spot=field]').click();
  }
  await expect(page.getByTestId('session-pnl')).not.toHaveText(/•\s*\$0/);
  await expect(page.getByTestId('this-roll')).toBeVisible();
});

test('6 and 8 must be in $6 units unless auto-round fixes it', async ({ page }) => {
  await sitDown(page);
  await page.getByTestId('chip-25').click();
  await page.locator('[data-spot=place-6]').click();
  // Auto-round is on by default: the bet is rounded to a legal $6 multiple.
  await expect(page.locator('[data-spot=place-6]')).toHaveAttribute('aria-label', /your place \$(24|30)/i);
});

test('contract bets cannot be removed', async ({ page }) => {
  await sitDown(page, 42);
  await page.getByTestId('chip-25').click();
  await page.locator('[data-spot=pass]').click();
  for (let i = 0; i < 20; i++) {
    if ((await page.getByTestId('puck').getAttribute('aria-label'))?.includes('ON')) break;
    await roll(page);
    if ((await page.locator('[data-spot=pass][aria-label*="your"]').count()) === 0)
      await page.locator('[data-spot=pass]').click();
  }
  await page.locator('[data-spot=pass]').click({ button: 'right' });
  await expect(page.getByTestId('bet-menu')).toContainText('contract bet');
});

test('manual dice drive the table', async ({ page }) => {
  await open(page, '#/table');
  await page.getByTestId('mode-manual').click();
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('session-seed')).toHaveText('manual');
  await page.getByTestId('chip-25').click();
  await page.locator('[data-spot=pass]').click();
  await page.getByTestId('die1-3').click();
  await page.getByTestId('die2-1').click();
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('puck')).toHaveAttribute('aria-label', 'Puck ON, point is 4');
  await page.getByTestId('die1-2').click();
  await page.getByTestId('die2-2').click();
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('puck')).toHaveAttribute('aria-label', /OFF/);
  await expect(page.getByTestId('session-pnl')).toContainText('+$25');
});
