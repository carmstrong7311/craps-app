export type BetType =
  | 'pass'
  | 'dontpass'
  | 'passodds'
  | 'dpodds'
  | 'come'
  | 'dontcome'
  | 'comeodds'
  | 'dcodds'
  | 'place'
  | 'buy'
  | 'lay'
  | 'hard'
  | 'field'
  | 'yo'
  | 'boxcars'
  // one-roll propositions (always working)
  | 'any7'
  | 'anycraps'
  | 'three'
  | 'aces'
  | 'horn'
  | 'ce'
  | 'hop'
  // bonus bets: every number in the set before a 7
  | 'small'
  | 'tall'
  | 'all';

export interface Bet {
  type: BetType;
  amount: number;
  live: boolean;
  /** Box number for place/buy/lay/hard and traveled come/don't come (and their odds). */
  num?: number | null;
  /** Point for pass/don't pass (set when established) and their odds. */
  point?: number | null;
  /** Explicit working flag for come-out behaviour (see Hand docs). */
  working?: boolean;
  /** Hop bets: the two dice faces, low first (e.g. [2, 4] or [3, 3]). */
  hop?: readonly [number, number];
}

export interface BetOpts {
  num?: number | null;
  point?: number | null;
  working?: boolean;
  hop?: readonly [number, number];
}

export type BetResult = 'win' | 'lose' | 'push' | 'travel';

export interface BetEvent {
  bet: Bet;
  result: BetResult;
  /** Net profit: positive on a win, -amount on a loss, 0 on push/travel. */
  profit: number;
}

export interface RollInfo {
  d1: number;
  d2: number;
  s: number;
  hard: boolean;
}

export type Phase = 'comeout' | 'point';

/**
 * What a strategy sees of a hand. `Hand` implements it directly; scaled AI
 * seats receive a `ScaledHand` proxy with the same shape.
 */
export interface HandView {
  readonly bankroll: number;
  readonly phase: Phase;
  readonly point: number | null;
  readonly events: readonly BetEvent[];
  readonly over: boolean;
  readonly rolls: number;
  readonly last: RollInfo | null;
  readonly justEstablished: boolean;
  readonly justMadePoint: boolean;
  readonly sevenOut: boolean;
  bet(type: BetType, amount: number, opts?: BetOpts): Bet | null;
  live(pred?: (b: Bet) => boolean): Bet[];
  takeDown(b: Bet | null | undefined): number;
  press(b: Bet | null | undefined, add: number): boolean;
}
