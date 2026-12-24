import { expect, test, type Page } from '@playwright/test';
import { open, roll, sitDown, spot } from './helpers';

test('place bets by tapping, roll, and see P/L update', async ({ page }) => {
  await sitDown(page, 42);
  await expect(page.getByTestId('bankroll')).toHaveText('$3,000');
  await page.getByTestId('chip-25').click();
  await spot(page, 'pass').click();
  await spot(page, 'field').click();
  await expect(page.getByTestId('at-risk')).toHaveText('$50');
  await expect(page.getByTestId('bankroll')).toHaveText('$2,950');

  // Roll until some bet resolves; the session P/L must move off zero.
  for (let i = 0; i < 10; i++) {
    await roll(page);
    const pnl = (await page.getByTestId('session-pnl').textContent()) ?? '';
    if (!pnl.includes('$0')) break;
    if ((await page.locator('[data-spot=field][aria-label*="your"]').count()) === 0)
      await spot(page, 'field').click();
  }
  await expect(page.getByTestId('session-pnl')).not.toHaveText(/•\s*\$0/);
  await expect(page.getByTestId('this-roll')).toBeVisible();
});

test('6 and 8 must be in $6 units unless auto-round fixes it', async ({ page }) => {
  await sitDown(page);
  await page.getByTestId('chip-25').click();
  await spot(page, 'place-6').click();
  // Auto-round is on by default: the bet is rounded to a legal $6 multiple.
  await expect(page.locator('[data-spot=place-6]')).toHaveAttribute('aria-label', /your place \$(24|30)/i);
});

test('contract bets cannot be removed', async ({ page }) => {
  await sitDown(page, 42);
  await page.getByTestId('chip-25').click();
  await spot(page, 'pass').click();
  for (let i = 0; i < 20; i++) {
    if ((await page.getByTestId('puck').getAttribute('aria-label'))?.includes('ON')) break;
    await roll(page);
    if ((await page.locator('[data-spot=pass][aria-label*="your"]').count()) === 0)
      await spot(page, 'pass').click();
  }
  await spot(page, 'pass').click({ button: 'right' });
  await expect(page.getByTestId('bet-menu')).toContainText('contract bet');
});

test('manual dice drive the table', async ({ page }) => {
  await open(page, '#/table');
  await page.getByTestId('mode-manual').click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('table-menu-btn').click();
  await expect(page.getByTestId('session-seed')).toHaveText('manual');
  await page.keyboard.press('Escape');
  await page.getByTestId('chip-25').click();
  await spot(page, 'pass').click();
  await page.getByTestId('enter-roll').click();
  await page.getByTestId('die1-3').click();
  await page.getByTestId('die2-1').click();
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('puck')).toHaveAttribute('aria-label', 'Puck ON, point is 4');
  await page.getByTestId('enter-roll').click();
  await page.getByTestId('die1-2').click();
  await page.getByTestId('die2-2').click();
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('puck')).toHaveAttribute('aria-label', /OFF/);
  await expect(page.getByTestId('session-pnl')).toContainText('+$25');
});

/** Enter a roll in a manual-dice session. */
async function enter(page: Page, a: number, b: number) {
  await page.getByTestId('enter-roll').click();
  await page.getByTestId(`die1-${a}`).click();
  await page.getByTestId(`die2-${b}`).click();
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('roll-result')).not.toContainText('Rolling');
}

test('table buttons: across, press, buy, down and odds', async ({ page }) => {
  await open(page, '#/table');
  await page.getByTestId('mode-manual').click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('chip-25').click();
  await spot(page, 'pass').click();
  await enter(page, 2, 2); // point is 4
  await page.getByTestId('odds-all').click();
  await expect(page.locator('[data-spot=passodds]')).toHaveAttribute('aria-label', /your odds \$75/);

  // Every number but the point: 25 on 5, 9, 10 and the nearest $6 unit on 6 and 8.
  await page.getByTestId('across').click();
  await expect(page.locator('[data-spot=place-4]')).toHaveAttribute('aria-label', /no bet/);
  for (const n of [5, 9, 10])
    await expect(page.locator(`[data-spot=place-${n}]`)).toHaveAttribute('aria-label', /your place \$25/);

  // A $30 bet is a green and a red chip, with the total on top.
  const six = page.locator('[data-spot=place-6] [data-chips]');
  await expect(six).toHaveAttribute('data-chips', '25 5');
  await expect(six).toHaveText('30');

  await page.getByTestId('mode-press').click();
  await spot(page, 'place-5').click();
  await expect(page.locator('[data-spot=place-5]')).toHaveAttribute('aria-label', /your place \$50/);
  await page.getByTestId('mode-buy').click();
  await spot(page, 'place-10').click();
  await expect(page.locator('[data-spot=place-10]')).toHaveAttribute('aria-label', /your buy \$25/);
  await page.getByTestId('mode-down').click();
  await spot(page, 'place-9').click();
  await expect(page.locator('[data-spot=place-9]')).toHaveAttribute('aria-label', /no bet/);
  await spot(page, 'pass').click();
  await expect(page.getByTestId('toast').last()).toContainText('contract');
});

test('Small bonus wins, and analytics shows results by bet', async ({ page }) => {
  await open(page, '#/table');
  await page.getByTestId('mode-manual').click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('chip-5').click();
  await spot(page, 'small').click();
  for (const [a, b] of [[1, 1], [1, 2], [1, 3], [2, 3]]) await enter(page, a, b); // prettier-ignore
  await expect(page.getByTestId('bonus-tracker')).toHaveAttribute('data-hits', '2 3 4 5');
  await enter(page, 3, 3);
  await expect(page.getByTestId('session-pnl')).toContainText('+$170');

  await page.getByTestId('analytics-btn').click();
  await expect(page.getByTestId('by-bet')).toContainText('All Small');
  await page.getByTestId('back-to-table').click();
  await expect(page.getByTestId('bankroll')).toHaveText('$3,170');
});
