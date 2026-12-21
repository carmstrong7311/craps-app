import { UNIT } from './tables';
import type { Bet, BetEvent, HandView } from './types';

export type PlaceKind = 'place' | 'buy';
export type PlaceRow = readonly [num: number, amount: number, kind?: PlaceKind];

/** The live place or buy bet on `n`, if any. */
export function placedOn(h: HandView, n: number): Bet | null {
  return h.live((b) => (b.type === 'place' || b.type === 'buy') && b.num === n)[0] || null;
}

/** Place (or buy) every row of `spec` that is not excluded and not already covered. */
export function placeAcross(
  h: HandView,
  spec: readonly PlaceRow[],
  exclude: readonly number[] = [],
  working = false,
): void {
  for (const row of spec) {
    const [n, amt, kind] = row;
    if (exclude.includes(n)) continue;
    if (!placedOn(h, n)) h.bet(kind || 'place', amt, { num: n, working });
  }
}

/** Take down every place and buy bet. */
export function takeAllPlace(h: HandView): void {
  for (const b of h.live((x) => x.type === 'place' || x.type === 'buy')) h.takeDown(b);
}

/**
 * "Press every other hit": on alternate wins, roll the winnings back into the
 * bet (rounded down to the number's legal unit), otherwise just collect.
 */
export function altPressCollect(h: HandView, st: { alt: boolean }, e: BetEvent): void {
  const b = e.bet,
    n = b.num!;
  if (st.alt) {
    const u = UNIT[n];
    const add = Math.floor(e.profit / u) * u;
    if (add > 0) h.press(b, add);
  }
  st.alt = !st.alt;
}
