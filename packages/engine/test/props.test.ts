import { describe, expect, it } from 'vitest';
import { BET_INFO, toAndFor, type BetType } from '../src';
import { handOn } from './util';

function prop(type: BetType, amount: number, d1: number, d2: number, opts = {}, point: number | null = null) {
  const h = handOn(point);
  const b = h.bet(type, amount, opts);
  expect(b, h.lastError?.message).not.toBeNull();
  h.resolve(d1, d2);
  const e = h.events.find((x) => x.bet === b)!;
  expect(b!.live).toBe(false); // one-roll
  return e.profit;
}

const ALL: [number, number][] = [];
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) ALL.push([a, b]);

describe('one-roll propositions', () => {
  it('any 7 pays 4 to 1', () => {
    for (const [a, b] of ALL) expect(prop('any7', 5, a, b)).toBe(a + b === 7 ? 20 : -5);
  });
  it('any craps pays 7 to 1', () => {
    for (const [a, b] of ALL) expect(prop('anycraps', 5, a, b)).toBe([2, 3, 12].includes(a + b) ? 35 : -5);
  });
  it('ace-deuce pays 15 to 1', () => {
    for (const [a, b] of ALL) expect(prop('three', 5, a, b)).toBe(a + b === 3 ? 75 : -5);
  });
  it('aces pays 30 to 1', () => {
    for (const [a, b] of ALL) expect(prop('aces', 5, a, b)).toBe(a + b === 2 ? 150 : -5);
  });
  it('yo pays 15 to 1 and twelve pays 30 to 1', () => {
    for (const [a, b] of ALL) {
      expect(prop('yo', 2, a, b)).toBe(a + b === 11 ? 30 : -2);
      expect(prop('boxcars', 1, a, b)).toBe(a + b === 12 ? 30 : -1);
    }
  });
  it('horn: $4 split four ways', () => {
    for (const [a, b] of ALL) {
      const s = a + b;
      // 2/12: $1 wins 30, other $3 lose -> +27; 3/11: $1 wins 15, $3 lose -> +12
      const expected = s === 2 || s === 12 ? 27 : s === 3 || s === 11 ? 12 : -4;
      expect(prop('horn', 4, a, b)).toBe(expected);
    }
  });
  it('C&E: craps pays 3 to 1, 11 pays 7 to 1', () => {
    for (const [a, b] of ALL) {
      const s = a + b;
      expect(prop('ce', 2, a, b)).toBe([2, 3, 12].includes(s) ? 6 : s === 11 ? 14 : -2);
    }
  });
  it('easy hop pays 15 to 1 in either order', () => {
    for (const [a, b] of ALL) {
      const hit = (a === 2 && b === 4) || (a === 4 && b === 2);
      expect(prop('hop', 5, a, b, { hop: [2, 4] })).toBe(hit ? 75 : -5);
    }
  });
  it('hard hop pays 30 to 1', () => {
    for (const [a, b] of ALL)
      expect(prop('hop', 5, a, b, { hop: [3, 3] })).toBe(a === 3 && b === 3 ? 150 : -5);
  });
  it('props work on the come-out and during a point', () => {
    expect(prop('any7', 5, 3, 4, {}, null)).toBe(20);
    expect(prop('any7', 5, 3, 4, {}, 6)).toBe(20);
  });
  it('horn and C&E require their split units', () => {
    const h = handOn(null);
    expect(h.check('horn', 5)?.code).toBe('bad-unit');
    expect(h.check('ce', 3)?.code).toBe('bad-unit');
    expect(h.check('hop', 5, { hop: [4, 2] })?.code).toBe('bad-number');
  });
  it('shows "to 1" and "for 1" payouts', () => {
    expect(toAndFor(15)).toBe('15 to 1 (16 for 1)');
    expect(BET_INFO.any7.pays).toBe('4 to 1 (5 for 1)');
    expect(BET_INFO.aces.pays).toBe('30 to 1 (31 for 1)');
  });
});
