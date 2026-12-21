import { describe, expect, it } from 'vitest';
import { DiceError, Hand, ManualDice, mulberry32, ScriptedDice, SeededDice } from '../src';

describe('DiceSource', () => {
  it('SeededDice draws d1 then d2 from mulberry32, like the prototype', () => {
    const rng = mulberry32(42);
    const dice = new SeededDice(42);
    for (let i = 0; i < 1000; i++) {
      const d1 = 1 + Math.floor(rng() * 6),
        d2 = 1 + Math.floor(rng() * 6);
      expect(dice.next()).toEqual({ d1, d2 });
    }
  });

  it('SeededDice.fromRng shares the RNG stream', () => {
    const rng = mulberry32(7);
    const a = SeededDice.fromRng(rng),
      b = SeededDice.fromRng(rng);
    const ref = new SeededDice(7);
    expect(a.next()).toEqual(ref.next());
    expect(b.next()).toEqual(ref.next());
  });

  it('ManualDice returns queued throws and refuses to roll without dice', () => {
    const d = new ManualDice();
    expect(() => d.next()).toThrow(DiceError);
    d.set(3, 4);
    d.set(6, 6);
    expect(d.pending).toBe(2);
    expect(d.next()).toEqual({ d1: 3, d2: 4 });
    expect(d.next()).toEqual({ d1: 6, d2: 6 });
    expect(() => d.set(0, 7)).toThrow(DiceError);
    expect(() => d.set(2.5, 1)).toThrow(DiceError);
  });

  it('ScriptedDice replays a list then stops', () => {
    const d = new ScriptedDice([[1, 2], { d1: 5, d2: 5 }]);
    expect(d.remaining).toBe(2);
    expect(d.next()).toEqual({ d1: 1, d2: 2 });
    expect(d.next()).toEqual({ d1: 5, d2: 5 });
    expect(() => d.next()).toThrow(DiceError);
    expect(() => new ScriptedDice([[0, 1]])).toThrow(DiceError);
  });

  it('Hand.roll() is resolve(...dice.next())', () => {
    const a = new Hand(1000, new SeededDice(99));
    const b = new Hand(1000);
    const dice = new SeededDice(99);
    for (let i = 0; i < 50 && !a.over; i++) {
      a.roll();
      const { d1, d2 } = dice.next();
      b.resolve(d1, d2);
      expect(a.last).toEqual(b.last);
      expect(a.phase).toBe(b.phase);
      expect(a.point).toBe(b.point);
    }
  });

  it('a hand without a dice source cannot roll()', () => {
    expect(() => new Hand(100).roll()).toThrow();
  });
});
