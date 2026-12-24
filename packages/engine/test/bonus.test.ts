import { describe, expect, it } from 'vitest';
import { BONUS_NUMBERS, BONUS_PAY, ScriptedDice, Table, type BonusType } from '../src';
import { diceFor, handOn } from './util';

const TYPES: BonusType[] = ['small', 'tall', 'all'];

describe('bonus bets', () => {
  it('pay 34, 34 and 175 to 1 only once every number has rolled', () => {
    for (const type of TYPES) {
      const h = handOn(null);
      const b = h.bet(type, 10)!;
      const nums = BONUS_NUMBERS[type];
      nums.forEach((n, i) => {
        h.resolve(...diceFor(n));
        expect(b.live).toBe(i < nums.length - 1);
      });
      expect(h.pnl).toBe(10 * BONUS_PAY[type]);
      expect(h.bankroll).toBe(10_000 + 10 * BONUS_PAY[type]);
    }
  });

  it('ignore repeats and numbers outside the set', () => {
    const h = handOn(null);
    const b = h.bet('small', 5)!;
    for (const n of [2, 2, 3, 12, 4, 5, 11]) h.resolve(...diceFor(n));
    expect(b.live).toBe(true);
    h.resolve(...diceFor(6));
    expect(b.live).toBe(false);
    expect(h.pnl).toBe(170);
  });

  it('lose on any 7, including a come-out 7, and can then be made again', () => {
    const h = handOn(null);
    h.bet('all', 5);
    h.resolve(3, 4);
    expect(h.pnl).toBe(-5);
    expect(h.over).toBe(false);
    expect(h.check('all', 5)).toBeNull();
  });

  it('are locked once a number has rolled: no new bet, press or removal', () => {
    const h = handOn(null);
    const b = h.bet('tall', 5)!;
    expect(h.press(b, 5)).toBe(true);
    h.resolve(1, 2);
    expect(h.check('small', 5)?.code).toBe('wrong-phase');
    expect(h.checkPress(b, 5)?.code).toBe('contract');
    expect(h.checkRemove(b)?.code).toBe('contract');
  });

  it('have the published house edges (7.76%, 7.76%, 7.46%)', () => {
    // Exact probability that every number in the set rolls before a 7.
    const ways = (n: number) => 6 - Math.abs(n - 7);
    const pWin = (left: number[]): number => {
      if (!left.length) return 1;
      const total = left.reduce((a, n) => a + ways(n), 6);
      return left.reduce((a, n) => a + (ways(n) / total) * pWin(left.filter((x) => x !== n)), 0);
    };
    const edge = (t: BonusType) => 1 - pWin([...BONUS_NUMBERS[t]]) * (BONUS_PAY[t] + 1);
    expect(edge('small')).toBeCloseTo(0.0776, 4);
    expect(edge('tall')).toBeCloseTo(0.0776, 4);
    expect(edge('all')).toBeCloseTo(0.0746, 4);
  });

  it('progress is shared by the table, survives a made point and resets on a seven-out', () => {
    const rolls: [number, number][] = [[1, 3], [2, 2], [2, 3], [3, 4]]; // prettier-ignore
    const t = new Table({ rules: {}, dice: new ScriptedDice(rolls) });
    const you = t.addHuman({ name: 'You', color: '#fff', buyIn: 1000 });
    you.hand.bet('small', 5);
    for (let i = 0; i < 3; i++) t.roll();
    const late = t.addHuman({ name: 'Late', color: '#fff', buyIn: 1000 });
    expect([...late.hand.hits]).toEqual([4, 5]);
    expect(late.hand.check('small', 5)?.code).toBe('wrong-phase');
    t.roll();
    expect(t.hits.size).toBe(0);
    expect(you.hand.hits.size).toBe(0);
    expect(you.hand.check('small', 5)).toBeNull();
    expect(you.byBet.get('small')).toEqual({ wins: 0, losses: 1, wagered: 5, net: -5 });
  });
});
