import { Hand, type HandOptions } from '../src';

/** An rng() that makes Hand.roll() produce the given dice in order. */
export function diceRng(rolls: readonly (readonly [number, number])[]): () => number {
  const vals = rolls.flatMap(([a, b]) => [(a - 1) / 6 + 1e-6, (b - 1) / 6 + 1e-6]);
  let i = 0;
  return () => {
    if (i >= vals.length) throw new Error('diceRng exhausted');
    return vals[i++];
  };
}

/** A dice-less hand driven by resolve(); optionally starting on a point. */
export function handOn(point: number | null, opts: HandOptions = {}, bankroll = 10_000): Hand {
  return new Hand(bankroll, null, { ...opts, phase: point ? 'point' : 'comeout', point });
}

/** Resolve a total as specific dice (hard when even and `hard`). */
export function diceFor(total: number, hard = false): [number, number] {
  if (hard) return [total / 2, total / 2];
  for (let a = 1; a <= 6; a++) {
    const b = total - a;
    if (b >= 1 && b <= 6 && a !== b) return [a, b];
  }
  return [total / 2, total / 2]; // 2 and 12 are always "hard"
}
