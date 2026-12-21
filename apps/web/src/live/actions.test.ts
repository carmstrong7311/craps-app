import { describe, expect, it } from 'vitest';
import { ScriptedDice, Table, type TableRules } from '@craps/engine';
import { applyRebet, clearAll, fullPress, maxOdds, pressOne, rebetSnapshot, tapSpot, undo } from './actions';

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
