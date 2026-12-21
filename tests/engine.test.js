import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadEngine, diceRng } from './load-engine.js';

const E = loadEngine();
const { Hand, STRATEGIES, simulate, summarize, percentile, runSessionTrace, mulberry32, vig } = E;

// Throw scripted dice and return the Hand. Each pair is [d1, d2].
function play(bank, setup, ...pairs) {
  const h = new Hand(bank, diceRng(...pairs));
  setup(h);
  return h;
}
const roll = (h, n = 1) => { for (let i = 0; i < n; i++) h.roll(); return h; };
const ev = (h, type) => h.events.find(e => e.bet.type === type);

// Dice that sum to each total (non-doubles where possible).
const D = { 2: [1, 1], 3: [1, 2], 4: [1, 3], 5: [1, 4], 6: [2, 4], 7: [3, 4], 8: [3, 5], 9: [4, 5], 10: [4, 6], 11: [5, 6], 12: [6, 6] };
const HARD = { 4: [2, 2], 6: [3, 3], 8: [4, 4], 10: [5, 5] };

// Put the hand on a point using a come-out roll of `point`.
function onPoint(h, point) { h.roll(); assert.equal(h.point, point); }

// ---------------------------------------------------------------------------
describe('pass line and don\'t pass', () => {
  for (const s of [7, 11]) test(`pass wins even money on come-out ${s}`, () => {
    const h = play(1000, h => h.bet('pass', 25), D[s]);
    roll(h);
    assert.equal(ev(h, 'pass').result, 'win');
    assert.equal(h.bankroll, 1025);
  });
  for (const s of [2, 3, 12]) test(`pass loses on come-out ${s}`, () => {
    const h = play(1000, h => h.bet('pass', 25), D[s]);
    roll(h);
    assert.equal(ev(h, 'pass').result, 'lose');
    assert.equal(h.bankroll, 975);
  });
  test('pass wins when point repeats, loses on seven-out', () => {
    let h = play(1000, h => h.bet('pass', 25), D[6], D[5], D[6]);
    roll(h, 3);
    assert.equal(h.bankroll, 1025);
    assert.equal(h.phase, 'comeout');
    assert.ok(h.justMadePoint);
    h = play(1000, h => h.bet('pass', 25), D[6], D[7]);
    roll(h, 2);
    assert.equal(h.bankroll, 975);
    assert.ok(h.over && h.sevenOut);
  });
  test('don\'t pass: 2/3 win, 7/11 lose, 12 pushes', () => {
    // On a 12 push the $25 stays on the felt, so the bankroll reads 975.
    const cases = { 2: ['win', 1025], 3: ['win', 1025], 7: ['lose', 975], 11: ['lose', 975], 12: ['push', 975] };
    for (const [s, [result, bank]] of Object.entries(cases)) {
      const h = play(1000, h => h.bet('dontpass', 25), D[s]);
      roll(h);
      assert.equal(ev(h, 'dontpass').result, result, `sum ${s}`);
      assert.equal(h.bankroll, bank, `sum ${s}`);
    }
  });
  test('don\'t pass wins on seven-out, loses when point repeats', () => {
    let h = play(1000, h => h.bet('dontpass', 25), D[4], D[7]);
    roll(h, 2);
    assert.equal(h.bankroll, 1025);
    h = play(1000, h => h.bet('dontpass', 25), D[4], D[4]);
    roll(h, 2);
    assert.equal(h.bankroll, 975);
  });
});

// ---------------------------------------------------------------------------
describe('odds pay true odds', () => {
  const take = { 4: [25, 50], 5: [20, 30], 6: [25, 30], 8: [25, 30], 9: [20, 30], 10: [25, 50] };
  for (const [p, [amt, profit]] of Object.entries(take)) test(`pass odds on ${p}: $${amt} wins $${profit}`, () => {
    const n = +p;
    const h = play(1000, h => h.bet('pass', 25), D[n], D[n]);
    onPoint(h, n);
    h.bet('passodds', amt, { point: n });
    roll(h);
    assert.equal(ev(h, 'passodds').profit, profit);
    assert.equal(h.bankroll, 1000 + 25 + profit);
  });
  const lay = { 4: [50, 25], 5: [30, 20], 6: [30, 25], 10: [50, 25] };
  for (const [p, [amt, profit]] of Object.entries(lay)) test(`don't pass lay odds vs ${p}: $${amt} wins $${profit}`, () => {
    const n = +p;
    const h = play(1000, h => h.bet('dontpass', 25), D[n], D[7]);
    onPoint(h, n);
    h.bet('dpodds', amt, { point: n });
    roll(h);
    assert.equal(ev(h, 'dpodds').profit, profit);
  });
});

// ---------------------------------------------------------------------------
describe('come and don\'t come', () => {
  test('come bet travels to the number and wins when it repeats', () => {
    const h = play(1000, () => {}, D[6], D[5], D[5]);
    onPoint(h, 6);
    const c = h.bet('come', 25);
    roll(h);
    assert.equal(c.num, 5);
    assert.equal(ev(h, 'come').result, 'travel');
    roll(h);
    assert.equal(ev(h, 'come').result, 'win');
    assert.equal(h.bankroll, 1025);
  });
  test('come odds are off on the come-out and returned if the flat loses', () => {
    // point 6, come travels to 5, shooter makes the 6, then come-out 7
    const h = play(1000, () => {}, D[6], D[5], D[6], D[7]);
    onPoint(h, 6);
    h.bet('come', 25);
    roll(h);                       // come -> 5
    h.bet('comeodds', 20, { num: 5, working: false });
    roll(h);                       // point made, back to come-out
    assert.equal(h.phase, 'comeout');
    roll(h);                       // come-out 7: flat loses, odds returned
    assert.equal(h.bankroll, 1000 - 25);
  });
  test('don\'t come: 12 pushes on the first roll, then wins on a seven', () => {
    const h = play(1000, () => {}, D[6], D[12], D[9], D[7]);
    onPoint(h, 6);
    const dc = h.bet('dontcome', 25);
    roll(h);
    assert.equal(ev(h, 'dontcome').result, 'push');
    roll(h);
    assert.equal(dc.num, 9);
    roll(h);
    assert.equal(ev(h, 'dontcome').result, 'win');
  });
});

// ---------------------------------------------------------------------------
describe('place, buy, lay, hardways', () => {
  const place = { 4: [25, 45], 5: [25, 35], 6: [30, 35], 8: [30, 35], 9: [25, 35], 10: [25, 45] };
  for (const [n, [amt, profit]] of Object.entries(place)) test(`place ${n}: $${amt} pays $${profit} and stays up`, () => {
    const h = play(1000, () => {}, D[n === '6' ? 8 : 6], D[n]);
    h.roll();
    const b = h.bet('place', amt, { num: +n });
    roll(h);
    assert.equal(ev(h, 'place').profit, profit);
    assert.ok(b.live, 'place bet should stay up after a win');
  });
  test('place bets are off on the come-out unless working', () => {
    const h = play(1000, h => { h.bet('place', 30, { num: 6 }); h.bet('place', 30, { num: 8, working: true }); }, D[6]);
    roll(h);
    // Come-out 6: the 6 is off (no action); the working 8 doesn't resolve either.
    assert.equal(h.events.filter(e => e.bet.type === 'place').length, 0);
    const h2 = play(1000, h => { h.bet('place', 30, { num: 6 }); h.bet('place', 30, { num: 8, working: true }); }, D[8]);
    roll(h2);
    assert.deepEqual(h2.events.map(e => [e.bet.num, e.profit]), [[8, 35]]);
  });
  test('place bets lose on seven-out', () => {
    const h = play(1000, () => {}, D[5], D[7]);
    h.roll();
    h.bet('place', 30, { num: 6 });
    roll(h);
    assert.equal(ev(h, 'place').result, 'lose');
  });
  test('buy pays true odds minus 5% vig on the win', () => {
    const h = play(1000, () => {}, D[6], D[4], D[4]);
    h.roll();
    h.bet('buy', 25, { num: 4 });
    h.bet('buy', 100, { num: 10 });
    roll(h);
    assert.equal(ev(h, 'buy').profit, 50 - 1); // $1 minimum vig
  });
  test('buy $100 on 10 pays $195', () => {
    const h = play(1000, () => {}, D[6], D[10]);
    h.roll();
    h.bet('buy', 100, { num: 10 });
    roll(h);
    assert.equal(ev(h, 'buy').profit, 195);
  });
  test('lay bets win on a seven minus vig, and work on the come-out', () => {
    const h = play(1000, h => { h.bet('lay', 40, { num: 4 }); h.bet('lay', 30, { num: 6 }); }, D[7]);
    roll(h);
    const wins = h.events.filter(e => e.bet.type === 'lay').map(e => [e.bet.num, e.profit]);
    assert.deepEqual(wins.sort(), [[4, 19], [6, 24]]);
  });
  test('lay loses when its number rolls', () => {
    const h = play(1000, h => h.bet('lay', 40, { num: 4 }), D[4]);
    roll(h);
    assert.equal(ev(h, 'lay').result, 'lose');
  });
  test('hard 8 pays 9:1 on 4-4, loses on easy 8 and on 7', () => {
    let h = play(1000, () => {}, D[6], HARD[8]);
    h.roll(); h.bet('hard', 5, { num: 8 }); roll(h);
    assert.equal(ev(h, 'hard').profit, 45);
    h = play(1000, () => {}, D[6], D[8]);
    h.roll(); h.bet('hard', 5, { num: 8 }); roll(h);
    assert.equal(ev(h, 'hard').result, 'lose');
    h = play(1000, () => {}, D[6], D[7]);
    h.roll(); h.bet('hard', 5, { num: 8 }); roll(h);
    assert.equal(ev(h, 'hard').result, 'lose');
  });
  test('hard 4 and hard 10 pay 7:1', () => {
    for (const n of [4, 10]) {
      const h = play(1000, () => {}, D[6], HARD[n]);
      h.roll(); h.bet('hard', 5, { num: n }); roll(h);
      assert.equal(ev(h, 'hard').profit, 35);
    }
  });
});

// ---------------------------------------------------------------------------
describe('one-roll bets', () => {
  const field = { 2: 50, 3: 25, 4: 25, 9: 25, 10: 25, 11: 25, 12: 75, 5: -25, 6: -25, 7: -25, 8: -25 };
  for (const [s, profit] of Object.entries(field)) test(`field on ${s} → ${profit >= 0 ? '+' : ''}${profit}`, () => {
    const h = play(1000, h => h.bet('field', 25), D[s]);
    roll(h);
    assert.equal(ev(h, 'field').profit, profit);
  });
  test('yo pays 15:1, boxcars pays 30:1', () => {
    let h = play(1000, h => h.bet('yo', 2), D[11]); roll(h);
    assert.equal(ev(h, 'yo').profit, 30);
    h = play(1000, h => h.bet('boxcars', 1), D[12]); roll(h);
    assert.equal(ev(h, 'boxcars').profit, 30);
  });
});

// ---------------------------------------------------------------------------
describe('bankroll handling', () => {
  test('vig is 5% floored with a $1 minimum', () => {
    assert.equal(vig(10), 1);
    assert.equal(vig(20), 1);
    assert.equal(vig(39), 1);
    assert.equal(vig(40), 2);
    assert.equal(vig(100), 5);
  });
  test('cannot bet more than the bankroll', () => {
    const h = new Hand(20, diceRng());
    assert.equal(h.bet('pass', 25), null);
    assert.equal(h.bankroll, 20);
  });
  test('takeDown returns the bet to the bankroll', () => {
    const h = new Hand(100, diceRng());
    const b = h.bet('place', 30, { num: 6 });
    assert.equal(h.bankroll, 70);
    h.takeDown(b);
    assert.equal(h.bankroll, 100);
  });
});

// ---------------------------------------------------------------------------
describe('dice and RNG', () => {
  test('two-dice totals match the 1-2-3-4-5-6-5-4-3-2-1 distribution', () => {
    const rng = mulberry32(2024), n = 600000, c = Array(13).fill(0);
    for (let i = 0; i < n; i++) c[2 + Math.floor(rng() * 6) + Math.floor(rng() * 6)]++;
    const ways = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
    for (const [s, w] of Object.entries(ways)) {
      const p = w / 36, se = Math.sqrt(p * (1 - p) / n);
      assert.ok(Math.abs(c[s] / n - p) < 4 * se, `total ${s}: ${c[s] / n} vs ${p}`);
    }
  });
  test('same seed gives identical results', () => {
    const cfg = { bankroll: 3000, shooters: 10, nSessions: 50, seed: 99, stopLoss: 0, winGoal: 0 };
    for (const s of STRATEGIES) assert.deepEqual(simulate(s, cfg).sessions, simulate(s, cfg).sessions, s.id);
  });
  test('different seeds give different results', () => {
    const s = STRATEGIES[0];
    const base = { bankroll: 3000, shooters: 10, nSessions: 50, stopLoss: 0, winGoal: 0 };
    assert.notDeepEqual(simulate(s, { ...base, seed: 1 }).sessions, simulate(s, { ...base, seed: 2 }).sessions);
  });
});

// ---------------------------------------------------------------------------
describe('every strategy', () => {
  const cfg = { bankroll: 3000, shooters: 10, nSessions: 200, seed: 4242, stopLoss: 0, winGoal: 0 };

  test('has a unique id, a name, notes and a minStart', () => {
    const ids = new Set();
    for (const s of STRATEGIES) {
      assert.ok(s.id && !ids.has(s.id), `duplicate or missing id: ${s.id}`);
      ids.add(s.id);
      assert.ok(s.name && s.notes, s.id);
      assert.ok(s.minStart > 0, s.id);
    }
  });

  for (const s of STRATEGIES) test(`${s.id} runs and conserves money`, () => {
    const sim = simulate(s, cfg);
    const st = summarize(sim);
    for (const k of ['mean', 'median', 'std', 'houseEdge', 'perShooter']) assert.ok(Number.isFinite(st[k]), `${k} = ${st[k]}`);
    for (const p of sim.sessions) {
      assert.ok(p >= -cfg.bankroll - 1e-6, `lost more than the buy-in: ${p}`);
      assert.equal(p, Math.round(p * 100) / 100, `P&L not whole cents: ${p}`);
    }
    // Money conservation: bankroll moves only by realized profit/loss.
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const h = new Hand(3000, rng), ss = s.sessionInit ? s.sessionInit() : {}, sh = s.shooterInit ? s.shooterInit(ss) : {};
      while (!h.over && h.rolls < 500) {
        if (s.beforeRoll) s.beforeRoll(h, sh, ss);
        h.roll();
        if (s.afterRoll) s.afterRoll(h, sh, ss);
      }
      for (const b of h.live()) h.takeDown(b);
      assert.ok(Math.abs(h.bankroll - (3000 + h.pnl)) < 0.01, `bankroll ${h.bankroll} vs 3000 + pnl ${h.pnl}`);
    }
  });

  test('stop-loss and win goal end sessions at the right place', () => {
    const s = STRATEGIES.find(x => x.id === 'pass_only');
    const sim = simulate(s, { ...cfg, stopLoss: 100, winGoal: 100 });
    assert.ok(sim.nGoal > 0 && sim.nStop > 0);
    for (const p of sim.sessions) assert.ok(p > -100 - 25 - 1e-6 && p < 100 + 25 + 1e-6, `session P&L ${p} overshot the exit rule`);
  });

  test('single-session trace ends at the same P&L as its last point', () => {
    for (const s of STRATEGIES) {
      const t = runSessionTrace(s, { bankroll: 3000, shooters: 10, seed: 31, stopLoss: 0, winGoal: 0 });
      assert.ok(Math.abs(t.points.at(-1).pnl - t.pnl) < 0.01, s.id);
    }
  });
});

// ---------------------------------------------------------------------------
describe('house edge matches craps math', () => {
  // Long fixed-seed runs; deterministic, so these never flake. Tolerances are
  // about 3 standard errors for this many decisions.
  const cfg = { bankroll: 1e9, shooters: 50, nSessions: 8000, seed: 7, stopLoss: 0, winGoal: 0 };
  const edge = id => summarize(simulate(STRATEGIES.find(s => s.id === id), cfg)).houseEdge;

  test('pass line ≈ 1.41%', () => {
    const e = edge('pass_only');
    assert.ok(Math.abs(e - 0.01414) < 0.004, `pass edge ${e}`);
  });
  test('don\'t pass ≈ 1.40% per resolved bet', () => {
    const e = edge('dp_only');
    assert.ok(Math.abs(e - 0.01403) < 0.004, `don't pass edge ${e}`);
  });
  test('adding odds lowers the edge per dollar wagered', () => {
    assert.ok(edge('pass_max') < edge('pass_odds'));
    assert.ok(edge('pass_odds') < edge('pass_only'));
  });
});

// ---------------------------------------------------------------------------
describe('statistics helpers', () => {
  test('percentile interpolates', () => {
    assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
    assert.equal(percentile([0, 10], 25), 2.5);
    assert.ok(Number.isNaN(percentile([], 50)));
  });
  test('summarize computes mean, median, win rate and edge', () => {
    const st = summarize({ sessions: [-100, 0, 50, 250], tHandle: 1000, tPnl: 200, tShooters: 4, nBusted: 0 });
    assert.equal(st.mean, 50);
    assert.equal(st.median, 25);
    assert.equal(st.pWin, 0.5);
    assert.equal(st.houseEdge, -0.2);
    assert.equal(st.perShooter, 50);
    assert.equal(st.min, -100);
    assert.equal(st.max, 250);
  });
});
