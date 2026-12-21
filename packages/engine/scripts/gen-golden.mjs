// Golden-output generator. Runs the ORIGINAL prototype engine (extracted to
// test/fixtures/original-engine.cjs) for every strategy across several seeds
// and configurations, and records simulate(), summarize() and
// runSessionTrace() results to test/golden/golden.json.
//
// The TypeScript port must reproduce these exactly (test/golden.test.ts).
// Regenerate ONLY when a behaviour change is deliberate, and say so in the PR:
//   pnpm --filter @craps/engine golden
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const E = require('../test/fixtures/original-engine.cjs');

export const CONFIGS = [
  {
    name: 'base',
    bankroll: 3000,
    shooters: 10,
    stopLoss: 0,
    winGoal: 0,
    nSessions: 250,
    seeds: [1, 42, 2024, 3735928559],
  },
  {
    name: 'exits',
    bankroll: 3000,
    shooters: 10,
    stopLoss: 500,
    winGoal: 750,
    nSessions: 250,
    seeds: [7, 99],
  },
  {
    name: 'short-bankroll',
    bankroll: 600,
    shooters: 20,
    stopLoss: 0,
    winGoal: 0,
    nSessions: 120,
    seeds: [5],
  },
];

const out = { generatedFrom: 'craps-dashboard.html (original engine)', configs: [] };
for (const c of CONFIGS) {
  const cfgOut = { ...c, results: {} };
  for (const strat of E.STRATEGIES) {
    const perSeed = [];
    for (const seed of c.seeds) {
      const cfg = {
        seed,
        nSessions: c.nSessions,
        bankroll: c.bankroll,
        shooters: c.shooters,
        stopLoss: c.stopLoss,
        winGoal: c.winGoal,
      };
      const sim = E.simulate(strat, cfg);
      const summary = E.summarize(sim);
      const tr = E.runSessionTrace(strat, cfg);
      perSeed.push({
        seed,
        sim,
        summary,
        trace: {
          pnl: tr.pnl,
          busted: tr.busted,
          shooters: tr.shooters,
          exit: tr.exit,
          // compact points: [roll, pnl, shooter, dice, sevenOut(0/1), exit]
          points: tr.points.map((p) => [
            p.roll,
            p.pnl,
            p.shooter,
            p.dice,
            p.sevenOut ? 1 : 0,
            p.exit ?? null,
          ]),
        },
      });
    }
    cfgOut.results[strat.id] = perSeed;
  }
  out.configs.push(cfgOut);
}
writeFileSync(resolve(here, '../test/golden/golden.json'), JSON.stringify(out));
console.log('wrote test/golden/golden.json');
