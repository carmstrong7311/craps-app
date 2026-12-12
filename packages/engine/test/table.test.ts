import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ManualDice,
  runSessionTrace,
  ScriptedDice,
  SeededDice,
  STRATEGIES,
  Table,
  type Strategy,
} from '../src';

const strat = (id: string) => STRATEGIES.find((s) => s.id === id)!;

/** Play a table until `shooters` shooters have finished. */
function playShooters(t: Table, shooters: number, cap = 5000) {
  while (t.shooter <= shooters && t.rolls < cap) t.roll();
}

describe('Table', () => {
  it('draws the dice once and resolves every seat with the same throw', () => {
    const t = new Table({
      dice: new ScriptedDice([
        [3, 3],
        [3, 3],
      ]),
    });
    const me = t.addHuman({ name: 'You', color: '#fff', buyIn: 1000 });
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 3000, strategy: strat('pass_only') });
    const b = t.addAI({ name: 'B', color: '#0f0', buyIn: 3000, strategy: strat('dp_only') });
    expect(me.hand.placeBet('pass', 25).ok).toBe(true);
    let rec = t.roll();
    expect(rec).toMatchObject({ sum: 6, established: true, shooter: 1 });
    expect(t.phase).toBe('point');
    expect(t.point).toBe(6);
    for (const s of t.seats) expect(s.hand.last).toEqual({ d1: 3, d2: 3, s: 6, hard: true });
    rec = t.roll();
    expect(rec.madePoint).toBe(true);
    expect(me.rollPnl).toBe(25);
    expect(a.rollPnl).toBe(25);
    expect(b.rollPnl).toBe(-25);
    expect(rec.seats[b.id]).toMatchObject({ roll: -25, pnl: -25 });
  });

  it('starts a new shooter for every seat on a seven-out', () => {
    const t = new Table({
      dice: new ScriptedDice([
        [2, 2],
        [3, 4],
        [5, 6],
      ]),
    });
    const me = t.addHuman({ name: 'You', color: '#fff', buyIn: 1000 });
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 3000, strategy: strat('lay_410') });
    me.hand.placeBet('pass', 25);
    t.roll(); // 4
    const lay = me.hand.placeBet('lay', 40, { num: 10 });
    expect(lay.ok).toBe(true);
    const rec = t.roll(); // 7 out
    expect(rec.sevenOut).toBe(true);
    expect(t.shooter).toBe(2);
    expect(t.phase).toBe('comeout');
    expect(me.hand.phase).toBe('comeout');
    expect(me.pnl).toBe(-25 + 19); // pass lost, lay won 20 - $1 vig
    // the human's lay stays on the felt across shooters; the AI's comes down
    expect(me.hand.live().map((b) => b.type)).toEqual(['lay']);
    expect(a.hand.live()).toEqual([]);
    expect(a.hand.bankroll).toBe(3000 + a.pnl);
  });

  it('busts an AI seat that cannot fund its strategy, and rebuys it', () => {
    const t = new Table({ dice: new SeededDice(1) });
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 500, strategy: strat('big_swing') });
    expect(a.status).toBe('busted');
    expect(a.minStart).toBe(860);
    t.roll();
    expect(a.series).toEqual([0]);
    a.rebuy(500);
    expect(a.status).toBe('active');
    expect(a.buyIn).toBe(1000);
  });

  it('applies AI stop-loss and win goals', () => {
    const t = new Table({ dice: new SeededDice(2024) });
    const a = t.addAI({
      name: 'A',
      color: '#f00',
      buyIn: 3000,
      strategy: strat('dallas'),
      stopLoss: 300,
      winGoal: 300,
    });
    playShooters(t, 10);
    expect(a.status).toBe('exited');
    expect(a.hand.live()).toEqual([]);
    const tr = runSessionTrace(strat('dallas'), {
      seed: 2024,
      bankroll: 3000,
      shooters: 10,
      stopLoss: 300,
      winGoal: 300,
    });
    expect(a.exit).toBe(tr.exit);
    expect(a.pnl).toBe(tr.pnl);
  });

  it('allows at most 7 AI players', () => {
    const t = new Table({ dice: new SeededDice(1) });
    for (let i = 0; i < 7; i++)
      t.addAI({ name: 'A' + i, color: '#f00', buyIn: 3000, strategy: STRATEGIES[i] });
    expect(() => t.addAI({ name: 'X', color: '#f00', buyIn: 3000, strategy: STRATEGIES[8] })).toThrow();
  });

  it('manual dice drive every seat and a missing roll leaves the table untouched', () => {
    const dice = new ManualDice();
    const t = new Table({ dice });
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 3000, strategy: strat('pass_only') });
    expect(() => t.roll()).toThrow();
    expect(t.rolls).toBe(0);
    expect(a.hand.live()).toEqual([]);
    dice.set(6, 5);
    t.roll();
    expect(a.pnl).toBe(25);
  });

  it('a seat joining mid-shooter starts on the current point', () => {
    const t = new Table({
      dice: new ScriptedDice([
        [4, 4],
        [4, 4],
      ]),
    });
    t.roll();
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 3000, strategy: strat('pass_odds') });
    expect(a.hand.phase).toBe('point');
    expect(a.hand.point).toBe(8);
    t.roll();
    expect(a.pnl).toBe(0); // no flat, so no odds
  });

  it('tracks handle, peak and max drawdown', () => {
    const t = new Table({ dice: new SeededDice(42) });
    const a = t.addAI({ name: 'A', color: '#f00', buyIn: 3000, strategy: strat('iron_cross') });
    playShooters(t, 10);
    expect(a.handle).toBeGreaterThan(0);
    const peak = Math.max(0, ...a.series);
    expect(a.peak).toBe(peak);
    let dd = 0,
      p = 0;
    for (const v of a.series) {
      p = Math.max(p, v);
      dd = Math.max(dd, p - v);
    }
    expect(a.maxDrawdown).toBeCloseTo(dd, 6);
  });
});

/**
 * Property: on the same seed, an AI seat at the Live Table produces exactly
 * the same P/L series as runSessionTrace for that strategy (matching rules,
 * no exit rules), even with other seats sharing the dice.
 */
describe('property: Table AI seat == runSessionTrace', () => {
  const tableMins = [5, 10, 25, 50];
  it('holds for every strategy on random seeds and table minimums', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: 0, max: STRATEGIES.length - 1 }),
        fc.constantFrom(...tableMins),
        fc.integer({ min: 0, max: STRATEGIES.length - 1 }),
        (seed, i, tableMin, j) => {
          const s: Strategy = STRATEGIES[i];
          const k = tableMin / 25;
          const rules = { tableMin };
          const bankroll = 3000 * k;
          const tr = runSessionTrace(s, { seed, bankroll, shooters: 10, rules });
          const t = new Table({ dice: new SeededDice(seed), rules });
          const me = t.addHuman({ name: 'You', color: '#fff', buyIn: 10_000 });
          const seat = t.addAI({ name: 'AI', color: '#f00', buyIn: bankroll, strategy: s });
          t.addAI({ name: 'Other', color: '#0f0', buyIn: bankroll, strategy: STRATEGIES[j] });
          const target = tr.points.length - 1;
          while (t.rolls < target) {
            if (t.phase === 'comeout' && !me.hand.live().length) me.hand.placeBet('pass', tableMin);
            t.roll();
          }
          expect(seat.series).toEqual(tr.points.slice(1).map((p) => p.pnl));
          expect(t.log.map((r) => r.sum)).toEqual(tr.points.slice(1).map((p) => p.dice));
          if (!tr.busted && !tr.exit) expect(seat.pnl).toBe(tr.pnl);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('holds for all 28 strategies at $25 on a fixed seed', () => {
    for (const s of STRATEGIES) {
      const tr = runSessionTrace(s, { seed: 777, bankroll: 3000, shooters: 10 });
      const t = new Table({ dice: new SeededDice(777) });
      const seat = t.addAI({ name: 'AI', color: '#f00', buyIn: 3000, strategy: s });
      while (t.rolls < tr.points.length - 1) t.roll();
      expect(seat.series, s.id).toEqual(tr.points.slice(1).map((p) => p.pnl));
    }
  });
});
