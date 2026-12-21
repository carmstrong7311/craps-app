import { mulberry32 } from './rng';

export interface Dice {
  d1: number;
  d2: number;
}

export type DiceKind = 'seeded' | 'manual' | 'scripted';

/** Where the dice come from. One `next()` call = one throw. */
export interface DiceSource {
  readonly kind: DiceKind;
  next(): Dice;
}

export class DiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiceError';
  }
}

export const isDie = (n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 6;

function checkDice(d1: number, d2: number): Dice {
  if (!isDie(d1) || !isDie(d2))
    throw new DiceError(`Each die must be a whole number from 1 to 6 (got ${d1}, ${d2}).`);
  return { d1, d2 };
}

/**
 * Pseudo-random dice from mulberry32. Draws d1 then d2 exactly as the
 * prototype did, so a given seed produces the identical roll sequence.
 */
export class SeededDice implements DiceSource {
  readonly kind = 'seeded' as const;
  readonly seed: number | null;
  private readonly rng: () => number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
  }

  /** Wrap an existing RNG (shared across hands, as `runSession` does). */
  static fromRng(rng: () => number): SeededDice {
    const d = Object.create(SeededDice.prototype) as SeededDice;
    Object.assign(d, { kind: 'seeded', seed: null, rng });
    return d;
  }

  next(): Dice {
    const d1 = 1 + Math.floor(this.rng() * 6);
    const d2 = 1 + Math.floor(this.rng() * 6);
    return { d1, d2 };
  }
}

/** Dice typed in by the user (e.g. replaying real casino rolls). */
export class ManualDice implements DiceSource {
  readonly kind = 'manual' as const;
  private queue: Dice[] = [];

  /** Queue the next throw. */
  set(d1: number, d2: number): void {
    this.queue.push(checkDice(d1, d2));
  }

  get pending(): number {
    return this.queue.length;
  }

  next(): Dice {
    const d = this.queue.shift();
    if (!d) throw new DiceError('Enter both dice before rolling.');
    return d;
  }
}

/** A fixed list of throws, for tests and replays. */
export class ScriptedDice implements DiceSource {
  readonly kind = 'scripted' as const;
  private i = 0;
  private readonly rolls: readonly Dice[];

  constructor(rolls: readonly (Dice | readonly [number, number])[]) {
    this.rolls = rolls.map((r) =>
      Array.isArray(r) ? checkDice(r[0], r[1]) : checkDice((r as Dice).d1, (r as Dice).d2),
    );
  }

  get remaining(): number {
    return this.rolls.length - this.i;
  }

  next(): Dice {
    if (this.i >= this.rolls.length) throw new DiceError('Scripted dice exhausted.');
    return this.rolls[this.i++];
  }
}
