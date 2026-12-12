import type { RollRecord } from '@craps/engine';

/** One-line description of a roll for the result banner and replays. */
export function describeRoll(r: RollRecord): string {
  if (r.sevenOut) return 'Seven out';
  if (r.madePoint) return `Winner! Point ${r.sum} made`;
  if (r.established) return `Point is ${r.sum}`;
  if (r.phaseBefore === 'comeout') {
    if (r.sum === 7 || r.sum === 11) return `${r.sum}: front-line winner`;
    if ([2, 3, 12].includes(r.sum)) return `Craps ${r.sum}`;
  }
  return `${r.sum}${r.d1 === r.d2 && [4, 6, 8, 10].includes(r.sum) ? ' the hard way' : ''}`;
}
