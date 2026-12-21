import { describe, expect, it } from 'vitest';
import { Hand } from '../src';
import { diceRng } from './util';

// Come-out with a point of 6 established, then a come bet travels to 5,
// then the point is made (back to come-out) with the come bet + odds on 5.
function setupComeOnFive(extra: [number, number][]) {
  const h = new Hand(1000, diceRng([[3, 3], [2, 3], [4, 2], ...extra]));
  h.bet('pass', 25);
  h.roll(); // 6: point established
  h.bet('come', 25);
  h.roll(); // 5: come travels
  return h;
}

describe('come odds (bug fix: duplicate switch cases)', () => {
  it('are OFF on the come-out and returned with a push event when the flat wins', () => {
    const h = setupComeOnFive([[3, 2]]);
    const odds = h.bet('comeodds', 20, { num: 5, working: false })!;
    h.roll(); // 6: point made -> come-out
    expect(h.phase).toBe('comeout');
    const bank = h.bankroll;
    const pnl = h.pnl;
    h.roll(); // 5 on the come-out: flat come wins, odds returned
    const ev = h.events.find((e) => e.bet === odds)!;
    expect(ev).toEqual({ bet: odds, result: 'push', profit: 0 });
    expect(odds.live).toBe(false);
    // +25 flat stake + 25 profit + 20 odds returned
    expect(h.bankroll).toBe(bank + 25 + 25 + 20);
    expect(h.pnl - pnl).toBe(25); // odds neither won nor lost
  });

  it('are returned with a push event when a come-out 7 loses the flat', () => {
    const h = setupComeOnFive([[4, 3]]);
    const odds = h.bet('comeodds', 20, { num: 5, working: false })!;
    h.roll(); // 6: point made
    h.roll(); // 7 on come-out: come flat loses, odds returned
    const ev = h.events.find((e) => e.bet === odds)!;
    expect(ev.result).toBe('push');
    expect(h.events.find((e) => e.bet.type === 'come')!.result).toBe('lose');
  });

  it('do not count toward handle when returned', () => {
    const h = setupComeOnFive([[3, 2]]);
    h.bet('comeodds', 20, { num: 5, working: false });
    h.roll();
    const handleBefore = h.handle;
    h.roll(); // come wins (25 handle), odds push (no handle)
    expect(h.handle).toBe(handleBefore + 25);
  });

  it('work on the come-out when explicitly turned on', () => {
    const h = setupComeOnFive([[3, 2]]);
    const odds = h.bet('comeodds', 20, { num: 5, working: true })!;
    h.roll();
    h.roll(); // 5: odds pay 3:2
    expect(h.events.find((e) => e.bet === odds)).toEqual({ bet: odds, result: 'win', profit: 30 });
  });

  function pointPhaseComeOnFive(next: [number, number]) {
    const h = new Hand(1000, diceRng([[3, 3], [2, 3], next]));
    h.bet('pass', 25);
    h.roll();
    h.bet('come', 25);
    h.roll();
    return h;
  }

  it('pay true odds during the point phase', () => {
    const h = pointPhaseComeOnFive([4, 1]);
    const odds = h.bet('comeodds', 20, { num: 5 })!;
    h.roll(); // 5 during point phase
    expect(h.events.find((e) => e.bet === odds)!.profit).toBe(30);
  });

  it('lose to a point-phase seven', () => {
    const h = pointPhaseComeOnFive([6, 1]);
    const odds = h.bet('comeodds', 20, { num: 5 })!;
    h.roll();
    expect(h.events.find((e) => e.bet === odds)!.result).toBe('lose');
  });
});

describe("don't-come odds always work", () => {
  function setupDcOnFive(extra: [number, number][]) {
    const h = new Hand(1000, diceRng([[3, 3], [2, 3], [4, 2], ...extra]));
    h.bet('pass', 25);
    h.roll();
    h.bet('dontcome', 25);
    h.roll(); // DC travels to 5
    h.roll(); // point made -> come-out
    return h;
  }
  it('win on a come-out seven', () => {
    const h = setupDcOnFive([[4, 3]]);
    const odds = h.bet('dcodds', 30, { num: 5 })!;
    h.roll();
    expect(h.events.find((e) => e.bet === odds)).toEqual({ bet: odds, result: 'win', profit: 20 });
  });
  it('lose when the number rolls on the come-out', () => {
    const h = setupDcOnFive([[1, 4]]);
    const odds = h.bet('dcodds', 30, { num: 5 })!;
    h.roll();
    expect(h.events.find((e) => e.bet === odds)!.result).toBe('lose');
  });
});

describe('buy bets pay true odds less commission', () => {
  const cases: [number, [number, number], number][] = [
    [4, [2, 2], 50 - 1], // 2:1, vig 1
    [5, [2, 3], 37.5 - 1], // 3:2
    [6, [2, 4], 30 - 1], // 6:5
  ];
  for (const [num, dice, profit] of cases) {
    it(`buy ${num}`, () => {
      const h = new Hand(1000, diceRng([[6, 4], dice]));
      h.bet('pass', 25);
      h.roll(); // point 10
      const b = h.bet('buy', 25, { num })!;
      h.roll();
      expect(h.events.find((e) => e.bet === b)!.profit).toBe(profit);
    });
  }
});
