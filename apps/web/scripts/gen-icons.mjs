// Renders assets/icon.svg into the app icon, iOS splash images and PWA icons.
// Run after changing the icon: `pnpm --filter @craps/web icons` (needs Playwright's Chromium
// and Python 3 with Pillow, used to drop the alpha channel App Store icons must not have).
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(resolve(root, 'assets/icon.svg'), 'utf8');
const BG = '#0A120E';

const iconHtml = (size) =>
  `<html><body style="margin:0;background:${BG}">${svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}</body></html>`;
const maskableHtml = (size) =>
  `<html><body style="margin:0;background:#11432B;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">${svg.replace('width="1024" height="1024"', `width="${Math.round(size * 0.8)}" height="${Math.round(size * 0.8)}"`)}</body></html>`;
const splashHtml = (
  size,
) => `<html><body style="margin:0;background:${BG};width:${size}px;height:${size}px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:-apple-system,system-ui,sans-serif">
  <div style="width:${size * 0.16}px;height:${size * 0.16}px;border-radius:${size * 0.035}px;overflow:hidden">${svg.replace('width="1024" height="1024"', `width="${size * 0.16}" height="${size * 0.16}"`)}</div>
  <div style="color:#F5F1E6;font-weight:800;font-size:${size * 0.03}px;margin-top:${size * 0.02}px;letter-spacing:-0.01em">Craps Lab</div>
  <div style="color:#93A89A;font-size:${size * 0.011}px;margin-top:${size * 0.008}px">Play money only · No cash value</div>
</body></html>`;

const out = [
  ['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', iconHtml, 1024, true],
  ['ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png', splashHtml, 2732, true],
  ['ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-1.png', splashHtml, 2732, true],
  ['ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-2.png', splashHtml, 2732, true],
  ['public/icons/icon-192.png', iconHtml, 192],
  ['public/icons/icon-512.png', iconHtml, 512],
  ['public/icons/maskable-512.png', maskableHtml, 512],
  ['public/icons/apple-touch-icon.png', iconHtml, 180, true],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [file, html, size, opaque] of out) {
  const path = resolve(root, file);
  mkdirSync(dirname(path), { recursive: true });
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html(size));
  await page.screenshot({ path, clip: { x: 0, y: 0, width: size, height: size } });
  if (opaque) {
    // Drop the alpha channel; splash images are flat, so a small palette keeps them light.
    const big = size > 1024 ? '.quantize(64)' : '';
    execFileSync('python3', [
      '-c',
      `from PIL import Image; Image.open(${JSON.stringify(path)})${big}.convert('RGB').save(${JSON.stringify(path)}, optimize=True)`,
    ]);
  }
  console.log('wrote', file);
}
await browser.close();
