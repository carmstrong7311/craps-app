/** An rng() that makes Hand.roll() produce the given dice in order. */
export function diceRng(rolls: readonly (readonly [number, number])[]): () => number {
  const vals = rolls.flatMap(([a, b]) => [(a - 1) / 6 + 1e-6, (b - 1) / 6 + 1e-6]);
  let i = 0;
  return () => {
    if (i >= vals.length) throw new Error('diceRng exhausted');
    return vals[i++];
  };
}
