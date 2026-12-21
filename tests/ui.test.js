// Browser smoke test for craps-dashboard.html.
// Setup once: npm install && npx playwright install chromium
// Run:        npm run test:ui
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { HTML_PATH } from './load-engine.js';

let browser, page;
const errors = [];

before(async () => {
  browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  const context = await browser.newContext({ acceptDownloads: true });
  page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Keep the test offline: stub the Tailwind CDN script (it only affects styling).
  await page.route(/^https?:/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto(pathToFileURL(HTML_PATH).href);
  await page.waitForFunction(() => document.querySelector('#statsTable tbody tr'));
});
after(async () => { await browser?.close(); });

const tableText = () => page.locator('#statsTable').innerText();

test('page loads with all strategies and no script errors', async () => {
  const options = await page.locator('#slot0 option').count();
  assert.equal(options, 28 + 1); // 28 strategies + "N/A"
  assert.match(await page.locator('#seedBadge').innerText(), /^\d+$/);
  assert.deepEqual(errors, []);
});

test('the same seed reproduces the same table', async () => {
  await page.fill('#nSessions', '200');
  await page.fill('#seedInput', '12345');
  await page.click('#runBtn');
  const first = await tableText();
  await page.click('#rerollBtn');
  assert.notEqual(await tableText(), first, 're-roll should change the results');
  await page.fill('#seedInput', '12345');
  await page.click('#runBtn');
  assert.equal(await tableText(), first);
  assert.equal(await page.locator('#seedBadge').innerText(), '12345');
});

test('changing a strategy slot updates the table, and duplicates are flagged', async () => {
  await page.selectOption('#slot1', 'iron_cross');
  await page.click('#runBtn');
  assert.match(await tableText(), /Iron Cross/i);
  await page.selectOption('#slot2', 'iron_cross');
  await page.click('#runBtn');
  await assert.doesNotReject(page.locator('#dupNote:not(.hidden)').waitFor({ timeout: 2000 }));
  await page.selectOption('#slot2', 'na');
});

test('stop-loss and win goal add exit rows to the table', async () => {
  await page.fill('#stopLoss', '500');
  await page.locator('#stopLoss').dispatchEvent('change');
  await page.fill('#winGoal', '500');
  await page.locator('#winGoal').dispatchEvent('change');
  const t = await tableText();
  assert.match(t, /Exited at win goal/);
  assert.match(t, /Exited at stop-loss/);
});

test('both charts draw something', async () => {
  for (const id of ['chart', 'lineChart']) {
    const painted = await page.evaluate(id => {
      const c = document.getElementById(id), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
      return false;
    }, id);
    assert.ok(painted, `#${id} is blank`);
  }
  await page.click('#modeFan');
  await page.click('#modeSingle');
});

test('CSV export downloads with one column per strategy', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#csvBtn')]);
  assert.match(dl.suggestedFilename(), /\.csv$/);
  const csv = await readFile(await dl.path(), 'utf8');
  assert.match(csv, /Craps Strategy Lab export/);
  assert.match(csv, /Iron Cross/i);
});

test('PNG exports download', async () => {
  for (const btn of ['#pngBtn', '#linePngBtn']) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click(btn)]);
    assert.match(dl.suggestedFilename(), /\.png$/);
  }
  assert.deepEqual(errors, []);
});
