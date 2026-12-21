import { describe, expect, it } from 'vitest';
import type { Bet, BetType, Hand } from '../src';
import { diceFor, handOn } from './util';

function outcome(h: Hand, b: Bet) {
  const e = h.events.find((x) => x.bet === b);
  return e ? { result: e.result, profit: e.profit } : null;
}

function rollOnce(
  point: number | null,
  type: BetType,
  amount: number,
  opts: object,
  total: number,
  hard = false,
) {
  const h = handOn(point);
  if ((type === 'pass' || type === 'dontpass') && point) {
    // flats with a point: build via the come-out
    const c = handOn(null);
    const b = c.bet(type, amount)!;
    c.resolve(...diceFor(point));
    c.resolve(...diceFor(total, hard));
    return { h: c, out: outcome(c, b), b };
  }
  const b = h.bet(type, amount, opts as never)!;
  expect(b, `${type} placed`).not.toBeNull();
  h.resolve(...diceFor(total, hard));
  return { h, out: outcome(h, b), b };
}

describe('line bets', () => {
  it.each([
    [7, 'win', 25],
    [11, 'win', 25],
    [2, 'lose', -25],
    [3, 'lose', -25],
    [12, 'lose', -25],
  ])('pass on the come-out: %i -> %s', (t, r, p) => {
    expect(rollOnce(null, 'pass', 25, {}, t).out).toEqual({ result: r, profit: p });
  });
  it('pass with a point: point wins, 7 loses, others no action', () => {
    expect(rollOnce(6, 'pass', 25, {}, 6).out).toEqual({ result: 'win', profit: 25 });
    expect(rollOnce(6, 'pass', 25, {}, 7).out).toEqual({ result: 'lose', profit: -25 });
    expect(rollOnce(6, 'pass', 25, {}, 8).out).toBeNull();
  });
  it.each([
    [7, 'lose', -25],
    [11, 'lose', -25],
    [2, 'win', 25],
    [3, 'win', 25],
    [12, 'push', 0],
  ])("don't pass on the come-out: %i -> %s", (t, r, p) => {
    expect(rollOnce(null, 'dontpass', 25, {}, t).out).toEqual({ result: r, profit: p });
  });
  it("don't pass with a point: 7 wins, point loses", () => {
    expect(rollOnce(4, 'dontpass', 25, {}, 7).out).toEqual({ result: 'win', profit: 25 });
    expect(rollOnce(4, 'dontpass', 25, {}, 4).out).toEqual({ result: 'lose', profit: -25 });
  });
});

describe("come / don't come", () => {
  it('come: 7/11 win, craps lose, box numbers travel', () => {
    expect(rollOnce(6, 'come', 25, {}, 11).out).toEqual({ result: 'win', profit: 25 });
    expect(rollOnce(6, 'come', 25, {}, 3).out).toEqual({ result: 'lose', profit: -25 });
    const { h, b, out } = rollOnce(6, 'come', 25, {}, 5);
    expect(out).toEqual({ result: 'travel', profit: 0 });
    expect(b.num).toBe(5);
    h.resolve(...diceFor(5));
    expect(outcome(h, b)).toEqual({ result: 'win', profit: 25 });
  });
  it("don't come: bar 12, 2/3 win, travels, then 7 wins", () => {
    expect(rollOnce(6, 'dontcome', 25, {}, 12).out).toEqual({ result: 'push', profit: 0 });
    expect(rollOnce(6, 'dontcome', 25, {}, 2).out).toEqual({ result: 'win', profit: 25 });
    expect(rollOnce(6, 'dontcome', 25, {}, 7).out).toEqual({ result: 'lose', profit: -25 });
    const { h, b } = rollOnce(6, 'dontcome', 25, {}, 9);
    expect(b.num).toBe(9);
    h.resolve(...diceFor(7));
    expect(outcome(h, b)).toEqual({ result: 'win', profit: 25 });
  });
});

describe('odds', () => {
  it.each([
    [4, 50, 100],
    [5, 50, 75],
    [6, 50, 60],
  ])('pass odds on %i pay true odds', (pt, amt, profit) => {
    const h = handOn(null);
    h.bet('pass', 25);
    h.resolve(...diceFor(pt));
    const o = h.bet('passodds', amt, { point: pt })!;
    h.resolve(...diceFor(pt));
    expect(outcome(h, o)).toEqual({ result: 'win', profit });
  });
  it.each([
    [4, 50, 25],
    [5, 45, 30],
    [6, 60, 50],
  ])("don't pass odds vs %i pay true odds", (pt, amt, profit) => {
    const h = handOn(null);
    h.bet('dontpass', 25);
    h.resolve(...diceFor(pt));
    const o = h.bet('dpodds', amt, { point: pt })!;
    h.resolve(...diceFor(7));
    expect(outcome(h, o)).toEqual({ result: 'win', profit });
  });
});

describe('place, buy, lay', () => {
  it.each([
    [4, 25, 45],
    [5, 25, 35],
    [6, 30, 35],
    [8, 30, 35],
    [9, 25, 35],
    [10, 25, 45],
  ])('place %i pays and stays up', (n, amt, profit) => {
    const { out, b } = rollOnce(5 === n ? 6 : 5, 'place', amt, { num: n }, n);
    expect(out).toEqual({ result: 'win', profit });
    expect(b.live).toBe(true);
  });
  it('place loses to 7 and is off on the come-out unless working', () => {
    expect(rollOnce(5, 'place', 30, { num: 6 }, 7).out).toEqual({ result: 'lose', profit: -30 });
    expect(rollOnce(null, 'place', 30, { num: 6 }, 6).out).toBeNull();
    expect(rollOnce(null, 'place', 30, { num: 6 }, 7).out).toBeNull();
    expect(rollOnce(null, 'place', 30, { num: 6, working: true }, 6).out).toEqual({
      result: 'win',
      profit: 35,
    });
  });
  it('lay pays true odds less 5% of the win and works on the come-out', () => {
    expect(rollOnce(5, 'lay', 100, { num: 4 }, 7).out).toEqual({ result: 'win', profit: 48 });
    expect(rollOnce(null, 'lay', 100, { num: 4 }, 7).out).toEqual({ result: 'win', profit: 48 });
    expect(rollOnce(null, 'lay', 100, { num: 4, working: false }, 7).out).toBeNull();
    expect(rollOnce(5, 'lay', 100, { num: 4 }, 4).out).toEqual({ result: 'lose', profit: -100 });
  });
  it('buy 10 pays 2:1 less 5% of the wager', () => {
    expect(rollOnce(5, 'buy', 40, { num: 10 }, 10).out).toEqual({ result: 'win', profit: 78 });
  });
});

describe('hardways', () => {
  it('win hard, lose easy or on 7', () => {
    expect(rollOnce(5, 'hard', 10, { num: 8 }, 8, true).out).toEqual({ result: 'win', profit: 90 });
    expect(rollOnce(5, 'hard', 10, { num: 4 }, 4, true).out).toEqual({ result: 'win', profit: 70 });
    expect(rollOnce(5, 'hard', 10, { num: 8 }, 8).out).toEqual({ result: 'lose', profit: -10 });
    expect(rollOnce(5, 'hard', 10, { num: 8 }, 7).out).toEqual({ result: 'lose', profit: -10 });
  });
  it('are off on the come-out by default and follow the rule otherwise', () => {
    expect(rollOnce(null, 'hard', 10, { num: 8 }, 7).out).toBeNull();
    const h = handOn(null, { rules: { hardwayWorkingOnComeout: true } });
    const b = h.bet('hard', 10, { num: 6 })!;
    h.resolve(3, 3);
    expect(outcome(h, b)).toEqual({ result: 'win', profit: 90 });
    const h2 = handOn(null, { rules: { hardwayWorkingOnComeout: true } });
    const b2 = h2.bet('hard', 10, { num: 6, working: false })!;
    h2.resolve(3, 4);
    expect(outcome(h2, b2)).toBeNull();
  });
});

describe('field', () => {
  it.each([
    [2, 50],
    [3, 25],
    [4, 25],
    [9, 25],
    [10, 25],
    [11, 25],
    [12, 75],
    [5, -25],
    [6, -25],
    [7, -25],
    [8, -25],
  ])('default field on %i', (t, p) => {
    expect(rollOnce(6, 'field', 25, {}, t).out!.profit).toBe(p);
  });
  it('field 12 can pay 2x and the 2 is configurable', () => {
    const h = handOn(5, { rules: { fieldPays12: 2, fieldPays2: 3 } });
    const b = h.bet('field', 25)!;
    h.resolve(6, 6);
    expect(outcome(h, b)!.profit).toBe(50);
    const h2 = handOn(5, { rules: { fieldPays2: 3 } });
    const b2 = h2.bet('field', 25)!;
    h2.resolve(1, 1);
    expect(outcome(h2, b2)!.profit).toBe(75);
  });
});
