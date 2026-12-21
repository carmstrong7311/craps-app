import { describe, expect, it } from 'vitest';
import {
  Hand,
  ScaledHand,
  STRATEGIES,
  scaleAmount,
  scaledMinStart,
  simulate,
  strategyView,
  UNIT,
  withDefaults,
  type BetType,
} from '../src';

const rulesAt = (tableMin: number) => withDefaults({ tableMin });

describe('scaling to the table minimum', () => {
  it('k = 1 uses the real hand (bit-for-bit prototype behaviour)', () => {
    const h = new Hand(1000);
    expect(strategyView(h, rulesAt(25))).toBe(h);
    expect(strategyView(h, rulesAt(5))).toBeInstanceOf(ScaledHand);
  });

  it('$25 table under default rules matches simulate() with no rules', () => {
    for (const s of STRATEGIES) {
      const cfg = { seed: 11, nSessions: 20, bankroll: 3000, shooters: 10 };
      expect(simulate(s, { ...cfg, rules: rulesAt(25) })).toEqual(simulate(s, cfg));
    }
  });

  it('rounds down to legal units with minimums', () => {
    const r5 = rulesAt(5);
    expect(scaleAmount('place', 30, 0.2, r5, 6)).toBe(6);
    expect(scaleAmount('place', 25, 0.2, r5, 5)).toBe(5);
    expect(scaleAmount('place', 108, 0.6, rulesAt(15), 5)).toBe(60); // 64.8 -> 60
    expect(scaleAmount('place', 36, 0.2, r5, 8)).toBe(6); // 7.2 -> 6
    expect(scaleAmount('field', 25, 0.2, r5)).toBe(5);
    expect(scaleAmount('yo', 2, 0.2, r5)).toBe(1); // never below the $1 prop minimum
    expect(scaleAmount('dpodds', 37.5, 0.2, r5, 5)).toBe(6); // lay vs 5 in $3 so the win is whole
    expect(scaleAmount('passodds', 25, 0.2, r5, 6)).toBe(5);
    expect(scaleAmount('passodds', 25, 0.2, r5, 5)).toBe(4);
    expect(scaleAmount('pass', 25, 4, rulesAt(100))).toBe(100);
    expect(scaleAmount('lay', 30, 0.4, rulesAt(10), 6)).toBe(12);
  });

  it('scales minStart', () => {
    const s = STRATEGIES.find((x) => x.id === 'big_swing')!;
    expect(scaledMinStart(s, rulesAt(25))).toBe(860);
    expect(scaledMinStart(s, rulesAt(5))).toBe(172);
    expect(scaledMinStart(s, rulesAt(100))).toBe(3440);
  });

  it('flat-bet strategies scale exactly at higher minimums', () => {
    for (const id of ['pass_only', 'dp_only', 'pass_max', 'molly', 'iron_cross']) {
      const s = STRATEGIES.find((x) => x.id === id)!;
      const base = simulate(s, { seed: 3, nSessions: 30, bankroll: 3000, shooters: 10 });
      const x4 = simulate(s, { seed: 3, nSessions: 30, bankroll: 12000, shooters: 10, rules: rulesAt(100) });
      expect(x4.sessions).toEqual(base.sessions.map((v) => v * 4));
    }
  });

  it.each([5, 10, 15, 50])('every strategy places only legal amounts at a $%i table', (min) => {
    const rules = rulesAt(min);
    const seen: { type: BetType; amount: number; num?: number | null }[] = [];
    const orig = Hand.prototype.placeBet;
    const origPress = Hand.prototype.tryPress;
    Hand.prototype.placeBet = function (type, amount, opts = {}) {
      const r = orig.call(this, type, amount, opts);
      if (r.ok) seen.push({ type, amount: r.bet.amount, num: r.bet.num });
      return r;
    };
    Hand.prototype.tryPress = function (b, add) {
      const r = origPress.call(this, b, add);
      if (r.ok) seen.push({ type: b.type, amount: b.amount, num: b.num });
      return r;
    };
    try {
      for (const s of STRATEGIES)
        simulate(s, { seed: 5, nSessions: 15, bankroll: 3000 * (min / 25), shooters: 10, rules });
    } finally {
      Hand.prototype.placeBet = orig;
      Hand.prototype.tryPress = origPress;
    }
    expect(seen.length).toBeGreaterThan(1000);
    for (const b of seen) {
      expect(Number.isInteger(Math.round(b.amount * 100) / 100), JSON.stringify(b)).toBe(true);
      if (b.type === 'place') expect(b.amount % UNIT[b.num!], JSON.stringify(b)).toBe(0);
      if (['pass', 'dontpass', 'come', 'dontcome', 'field', 'place', 'buy', 'lay'].includes(b.type))
        expect(b.amount).toBeGreaterThanOrEqual(min);
    }
  });

  it('strategies see amounts in $25-table dollars', () => {
    const h = new Hand(600, null, { rules: rulesAt(5) });
    const v = new ScaledHand(h, 0.2);
    expect(v.bankroll).toBe(3000);
    const b = v.bet('field', 25)!;
    expect(h.live()[0].amount).toBe(5);
    expect(b.amount).toBe(25);
    expect(v.live()[0]).toBe(b); // identity preserved
    h.resolve(5, 6);
    expect(v.events[0].profit).toBe(25);
    expect(v.events[0].bet).toBe(b);
    expect(v.takeDown(b)).toBe(0); // already resolved
  });
});
