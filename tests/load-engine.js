// Loads the DOM-free simulation engine out of craps-dashboard.html so it can
// be tested in Node without changing the single-file app. The engine is the
// first <script> block (the one with no src attribute).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const HTML_PATH = fileURLToPath(new URL('../craps-dashboard.html', import.meta.url));

export function loadEngine() {
  const html = readFileSync(HTML_PATH, 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('engine <script> block not found in craps-dashboard.html');
  const exportsList = [
    'mulberry32', 'Hand', 'STRATEGIES', 'simulate', 'summarize', 'percentile',
    'runSession', 'runSessionTrace', 'BOX', 'PLACE_PAY', 'ODDS_PAY', 'LAY_PAY',
    'HARD_PAY', 'vig', 'r2',
  ];
  return new Function(`${m[1]}\n;return {${exportsList.join(',')}};`)();
}

// An rng that makes Hand.roll() throw the given dice, in order.
// Hand computes each die as 1 + floor(rng() * 6).
export function diceRng(...pairs) {
  const vals = pairs.flat().map(d => (d - 0.5) / 6);
  let i = 0;
  return () => {
    if (i >= vals.length) throw new Error('diceRng ran out of scripted dice');
    return vals[i++];
  };
}
