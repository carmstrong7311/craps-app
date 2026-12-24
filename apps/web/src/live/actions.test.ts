import { describe, expect, it } from 'vitest';
import { ScriptedDice, Table, type TableRules } from '@craps/engine';
import {
  applyRebet,
  buyNumber,
  clearAll,
  fullPress,
  maxOdds,
  oddsOnEverything,
  placeAcross,
  pressOne,
  pressSpot,
  rebetSnapshot,
  takeDownSpot,
  tapSpot,
  toggleWorking,
  undo,
} from './actions';

function setup(rolls: [number, number][] = [], rules: Partial<TableRules> = {}) {
  const table = new Table({ dice: new ScriptedDice(rolls), rules });
  const seat = table.addHuman({ name: 'You', color: '#fff', buyIn: 1000 });
  return { table, seat, hand: () => seat.hand };
}

describe('tapSpot', () => {
  it('places a new bet and stacks further chips on it', () => {
    const { hand } = setup();
    expect(tapSpot(hand(), 'pass', 25, false).ok).toBe(true);
    const r = tapSpot(hand(), 'pass', 25, false);
    expect(r.ok).toBe(true);
    expect(r.undo?.kind).toBe('press');
    expect(hand().live((b) => b.type === 'pass')[0]!.amount).toBe(50);
  });

  it('rejects illegal units with the engine message, or auto-rounds', () => {
    const { hand } = setup([[3, 3]]);
    const bad = tapSpot(hand(), 'place-6', 25, false);
    expect(bad.ok).toBe(false);
    expect(bad.error).toMatch(/\$6/);
    const ok = tapSpot(hand(), 'place-6', 25, true);
    expect(ok.ok).toBe(true);
    expect(ok.note).toMatch(/Rounded/);
    expect(hand().live((b) => b.type === 'place')[0]!.amount % 6).toBe(0);
  });

  it('locks contract bets once the point is set', () => {
    const { table, hand } = setup([[2, 2]]);
    tapSpot(hand(), 'pass', 25, false);
    table.roll();
    const r = tapSpot(hand(), 'pass', 25, false);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/odds/i);
    expect(clearAll(hand())).toBe(0);
  });

  it('odds need a point, and max odds fills to the limit', () => {
    const { table, hand } = setup([[2, 2]]);
    expect(tapSpot(hand(), 'passodds', 25, false).ok).toBe(false);
    tapSpot(hand(), 'pass', 25, false);
    table.roll(); // point 4, 3x at 3-4-5x
    expect(maxOdds(hand(), 'passodds').ok).toBe(true);
    expect(hand().live((b) => b.type === 'passodds')[0]!.amount).toBe(75);
    expect(maxOdds(hand(), 'passodds').ok).toBe(false);
  });
});

describe('undo / press / clear', () => {
  it('undo reverses new bets and presses exactly', () => {
    const { hand } = setup();
    const bank = hand().bankroll;
    const a = tapSpot(hand(), 'field', 25, false);
    const b = tapSpot(hand(), 'field', 5, false);
    expect(undo(hand(), b.undo!)).toBe(true);
    expect(hand().live((x) => x.type === 'field')[0]!.amount).toBe(25);
    expect(undo(hand(), a.undo!)).toBe(true);
    expect(hand().live()).toHaveLength(0);
    expect(hand().bankroll).toBe(bank);
  });

  it('press 1 unit and full press', () => {
    const { hand } = setup();
    tapSpot(hand(), 'place-6', 30, false);
    const six = hand().live((b) => b.type === 'place')[0]!;
    expect(pressOne(hand(), six, false).ok).toBe(true);
    expect(six.amount).toBe(60);
    expect(fullPress(hand(), six, false).ok).toBe(true);
    expect(six.amount).toBe(120);
  });

  it('clearAll takes down removable bets', () => {
    const { hand } = setup();
    tapSpot(hand(), 'place-8', 30, false);
    tapSpot(hand(), 'field', 25, false);
    expect(clearAll(hand())).toBe(2);
    expect(hand().live()).toHaveLength(0);
  });
});

describe('rebet', () => {
  it('re-places the come-out bets that are missing', () => {
    const { table, hand } = setup([[6, 5]]);
    tapSpot(hand(), 'pass', 25, false);
    tapSpot(hand(), 'field', 10, false);
    const snap = rebetSnapshot(hand());
    table.roll(); // 11: pass is paid and comes down; the field bet stays up
    const r = applyRebet(hand(), snap);
    expect(r.failed).toEqual([]);
    expect(r.placed.map((u) => u.bet.type)).toEqual(['pass']);
  });
});

describe('table buttons', () => {
  const amounts = (h: { live(): { type: string; num?: number | null; amount: number }[] }) =>
    h.live().map((b) => `${b.type}${b.num ?? ''}:${b.amount}`);

  it('across covers every open number, skips the point, and undoes completely', () => {
    const { table, hand } = setup([[2, 2]]);
    tapSpot(hand(), 'pass', 25, false);
    table.roll();
    const r = placeAcross(hand(), 25);
    expect(amounts(hand())).toEqual([
      'pass:25',
      'place5:25',
      'place6:30',
      'place8:30',
      'place9:25',
      'place10:25',
    ]);
    expect(placeAcross(hand(), 25).ok).toBe(false);
    [...r.undos!].reverse().forEach((u) => undo(hand(), u));
    expect(hand().bankroll).toBe(975);
  });

  it('odds fills every line and come bet to the limit', () => {
    const { table, hand } = setup([[2, 2], [2, 3]]); // prettier-ignore
    expect(oddsOnEverything(hand()).ok).toBe(false);
    tapSpot(hand(), 'pass', 25, false);
    table.roll();
    tapSpot(hand(), 'come', 25, false);
    table.roll();
    expect(oddsOnEverything(hand()).undos).toHaveLength(2);
    expect(amounts(hand())).toContain('comeodds5:100');
    expect(hand().live((b) => b.type === 'passodds')[0]!.amount).toBe(75);
  });

  it('buy makes, converts and adds to buy bets', () => {
    const { hand } = setup();
    tapSpot(hand(), 'place-4', 25, false);
    expect(buyNumber(hand(), 4, 25, true).ok).toBe(true);
    buyNumber(hand(), 4, 25, true);
    buyNumber(hand(), 10, 5, true); // rounded up to the table minimum
    expect(amounts(hand())).toEqual(['buy4:50', 'buy10:25']);
  });

  it('press doubles, down picks up, and both respect contract bets', () => {
    const { table, hand } = setup([[2, 2]]);
    tapSpot(hand(), 'pass', 25, false);
    tapSpot(hand(), 'place-9', 25, false);
    expect(pressSpot(hand(), 'place-9', true).ok).toBe(true);
    table.roll();
    expect(amounts(hand())).toEqual(['pass:25', 'place9:50']);
    expect(pressSpot(hand(), 'pass', true).ok).toBe(false);
    expect(takeDownSpot(hand(), 'pass').error).toMatch(/contract/);
    expect(takeDownSpot(hand(), 'place-9').ok).toBe(true);
    expect(amounts(hand())).toEqual(['pass:25']);
  });

  it('on/off flips number bets together', () => {
    const { hand } = setup();
    expect(toggleWorking(hand()).ok).toBe(false);
    tapSpot(hand(), 'place-9', 25, false);
    tapSpot(hand(), 'hard-8', 5, false);
    toggleWorking(hand());
    expect(
      hand()
        .live()
        .every((b) => b.working),
    ).toBe(true);
    toggleWorking(hand());
    expect(
      hand()
        .live()
        .some((b) => b.working),
    ).toBe(false);
  });

  it('rebet leaves bonus bets out until the next 7', () => {
    const { table, hand } = setup([[4, 4], [3, 4]]); // prettier-ignore
    tapSpot(hand(), 'small', 5, false);
    const snap = rebetSnapshot(hand());
    table.roll();
    hand()
      .live()
      .forEach((b) => hand().takeDown(b));
    expect(applyRebet(hand(), snap)).toEqual({ placed: [], failed: [] });
    table.roll();
    expect(applyRebet(hand(), snap).placed).toHaveLength(1);
  });
});
