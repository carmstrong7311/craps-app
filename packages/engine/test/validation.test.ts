import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, Hand, oddsMultiple, tableMaxOf } from '../src';
import { diceFor, handOn } from './util';

const strict = { strictUnits: true };

function onPoint(point: number, flat: 'pass' | 'dontpass' = 'pass', opts = {}) {
  const h = handOn(null, opts);
  h.bet(flat, 25);
  h.resolve(...diceFor(point));
  return h;
}

describe('bet validation', () => {
  it('enforces place units in strict mode with a suggestion', () => {
    const h = handOn(5, strict);
    const e = h.check('place', 32, { num: 6 })!;
    expect(e.code).toBe('bad-unit');
    expect(e.message).toBe('6 and 8 must be in $6 units.');
    expect(e.suggested).toBe(30);
    expect(h.check('place', 27, { num: 5 })!.message).toBe('4, 5, 9 and 10 must be in $5 units.');
    expect(h.check('place', 30, { num: 6 })).toBeNull();
    expect(h.check('buy', 25.5, { num: 4 })!.code).toBe('bad-unit');
  });

  it('does not enforce units for strategies (lenient mode)', () => {
    expect(handOn(5).check('place', 108, { num: 5 })).toBeNull();
  });

  it('enforces table minimum and maximum', () => {
    const h = handOn(null, { rules: { tableMin: 10 } });
    expect(h.check('pass', 5)).toMatchObject({ code: 'below-min', suggested: 10 });
    expect(tableMaxOf(h.rules)).toBe(10_000);
    expect(h.check('pass', 10_005)).toMatchObject({ code: 'above-max', suggested: 10_000 });
    expect(handOn(null).check('yo', 1)).toBeNull(); // props: $1 minimum
    expect(handOn(null, { rules: { tableMax: 500 } }).check('pass', 600)!.code).toBe('above-max');
  });

  it('default table max is 1000x the minimum', () => {
    expect(tableMaxOf(DEFAULT_RULES)).toBe(25_000);
    expect(tableMaxOf({ tableMin: 5, tableMax: null })).toBe(5_000);
  });

  it('presses are validated against the table max', () => {
    const h = handOn(5, { rules: { tableMin: 5 } });
    const b = h.bet('place', 4998, { num: 6 })!;
    expect(h.checkPress(b, 6)!.code).toBe('above-max');
    expect(h.press(b, 6)).toBe(false);
    expect(h.lastError!.code).toBe('above-max');
  });

  it('checks the phase for line and come bets', () => {
    expect(handOn(6).check('pass', 25)!.code).toBe('wrong-phase');
    expect(handOn(6).check('dontpass', 25)!.code).toBe('wrong-phase');
    expect(handOn(null).check('come', 25)!.code).toBe('wrong-phase');
    expect(handOn(null).check('dontcome', 25)!.code).toBe('wrong-phase');
  });

  it('odds need a flat bet', () => {
    expect(handOn(6).check('passodds', 25, { point: 6 })!.code).toBe('no-flat');
    expect(handOn(6).check('comeodds', 25, { num: 5 })!.code).toBe('no-flat');
    expect(onPoint(6).check('passodds', 25, { point: 8 })!.code).toBe('no-flat');
  });

  it('3-4-5x odds limits on the take side', () => {
    for (const [pt, max] of [
      [4, 75],
      [5, 100],
      [6, 125],
    ] as const) {
      const h = onPoint(pt);
      expect(h.check('passodds', max, { point: pt })).toBeNull();
      const e = h.check('passodds', max + 5, { point: pt })!;
      expect(e.code).toBe('odds-exceeded');
      expect(e.suggested).toBe(max);
    }
  });

  it('odds limit counts existing odds and allows pressing up to it', () => {
    const h = onPoint(6);
    const o = h.bet('passodds', 100, { point: 6 })!;
    expect(h.oddsRoom('passodds', 6)).toBe(25);
    expect(h.checkPress(o, 30)!.code).toBe('odds-exceeded');
    expect(h.press(o, 25)).toBe(true);
    expect(h.oddsRoom('passodds', 6)).toBe(0);
  });

  it('lay odds may win up to what max take odds would pay (6x flat at 3-4-5x)', () => {
    expect(onPoint(4, 'dontpass').oddsRoom('dpodds', 4)).toBe(300);
    expect(onPoint(5, 'dontpass').oddsRoom('dpodds', 5)).toBe(225);
    expect(onPoint(6, 'dontpass').oddsRoom('dpodds', 6)).toBe(180);
  });

  it.each(['1x', '2x', '5x', '10x', '100x'] as const)('%s odds', (o) => {
    const h = onPoint(8, 'pass', { rules: { oddsMax: o } });
    expect(h.oddsRoom('passodds', 8)).toBe(25 * oddsMultiple(o, 8));
  });

  it('rejects bets the bankroll cannot cover', () => {
    const h = new Hand(20, null);
    expect(h.check('yo', 25)!.code).toBe('insufficient-funds');
    expect(h.check('field', 0)!.code).toBe('invalid-amount');
    expect(h.check('field', NaN)!.code).toBe('invalid-amount');
  });

  it('requires valid numbers', () => {
    const h = handOn(5);
    expect(h.check('place', 25, { num: 7 })!.code).toBe('bad-number');
    expect(h.check('hard', 25, { num: 5 })!.code).toBe('bad-number');
    expect(h.check('lay', 25)!.code).toBe('bad-number');
  });
});

describe('managing bets', () => {
  it('contract bets cannot be removed once a point is set', () => {
    const h = onPoint(6);
    const pass = h.live((b) => b.type === 'pass')[0];
    expect(h.remove(pass)).toMatchObject({ ok: false, error: { code: 'contract' } });
    const come = h.bet('come', 25)!;
    expect(h.checkRemove(come)).toBeNull(); // not yet traveled
    h.resolve(...diceFor(5));
    expect(h.checkRemove(come)!.code).toBe('contract');
  });

  it("don't bets, odds, place bets can be taken down", () => {
    const h = onPoint(6, 'dontpass');
    const dp = h.live()[0];
    const bank = h.bankroll;
    expect(h.remove(dp).ok).toBe(true);
    expect(h.bankroll).toBe(bank + 25);
  });

  it('reduce removes chips but respects minimums and units', () => {
    const h = handOn(5, strict);
    const b = h.bet('place', 60, { num: 6 })!;
    expect(h.reduce(b, 30).ok).toBe(true);
    expect(b.amount).toBe(30);
    expect(h.reduce(b, 6)).toMatchObject({ ok: false, error: { code: 'below-min' } });
    expect(h.reduce(b, 30).ok).toBe(true);
    expect(b.live).toBe(false);
  });

  it('turns bets on and off and switches place <-> buy', () => {
    const h = handOn(5, strict);
    const b = h.bet('place', 25, { num: 4 })!;
    expect(h.setWorking(b, true).ok).toBe(true);
    expect(b.working).toBe(true);
    expect(h.convert(b, 'buy').ok).toBe(true);
    expect(b.type).toBe('buy');
    const p = h.bet('place', 30, { num: 6 })!;
    p.amount = 30;
    const buy6 = h.bet('buy', 31, { num: 6 })!;
    expect(h.convert(buy6, 'place')).toMatchObject({ ok: false, error: { code: 'bad-unit' } });
    const fld = h.bet('field', 25)!;
    expect(h.setWorking(fld, false).ok).toBe(false);
  });
});
