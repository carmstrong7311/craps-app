import type { HandView } from './types';

/**
 * A betting strategy. `sessionInit` runs once per session, `shooterInit` once
 * per shooter; `beforeRoll` places bets before the dice are thrown and
 * `afterRoll` reacts to resolutions via `hand.events` and the
 * `justEstablished / justMadePoint / sevenOut` flags.
 *
 * Amounts are written for a $25 table; other table minimums are handled by the
 * scaling wrapper (see `ScaledHand`).
 */
export interface StrategyDef<SS, ST> {
  id: string;
  name: string;
  /** Minimum bankroll (at a $25 table) needed to open a shooter. */
  minStart: number;
  notes: string;
  sessionInit?(): SS;
  shooterInit?(ss: SS): ST;
  beforeRoll?(h: HandView, st: ST, ss: SS): void;
  afterRoll?(h: HandView, st: ST, ss: SS): void;
}

/** Where a strategy came from. v1 only ships built-ins; see docs/custom-strategies.md. */
export type StrategySource = 'builtin' | 'custom';

/**
 * Type-erased strategy as stored in the registry. Session/shooter state is
 * opaque to the runner; each strategy's own definition is fully typed via
 * `defineStrategy`.
 */
export interface Strategy extends StrategyDef<unknown, unknown> {
  source: StrategySource;
}

export function defineStrategy<SS = Record<string, never>, ST = Record<string, never>>(
  def: StrategyDef<SS, ST>,
  source: StrategySource = 'builtin',
): Strategy {
  return { ...(def as unknown as StrategyDef<unknown, unknown>), source };
}

/** Runner helpers: initialise state exactly as the prototype did (`{}` when absent). */
export const initSession = (s: Strategy): unknown => (s.sessionInit ? s.sessionInit() : {});
export const initShooter = (s: Strategy, ss: unknown): unknown => (s.shooterInit ? s.shooterInit(ss) : {});
