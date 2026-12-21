import { ODDS_TYPES, PROP_MIN_TYPES, TABLE_MIN_TYPES } from './catalog';
import type { Hand } from './hand';
import type { TableRules } from './rules';
import type { Strategy } from './strategy';
import { r2, UNIT } from './tables';
import type { Bet, BetEvent, BetOpts, BetType, HandView } from './types';

/** Strategies are written for a $25 table. */
export const BASE_TABLE_MIN = 25;

export const scaleFactor = (rules: Pick<TableRules, 'tableMin'>): number => rules.tableMin / BASE_TABLE_MIN;

/** Take-odds and buy units that pay evenly at true odds. */
const EVEN_TAKE: Readonly<Record<number, number>> = { 4: 1, 10: 1, 5: 2, 9: 2, 6: 5, 8: 5 };
/** Lay units whose win is a whole dollar. */
const EVEN_LAY: Readonly<Record<number, number>> = { 4: 2, 10: 2, 5: 3, 9: 3, 6: 6, 8: 6 };

/**
 * The unit a scaled amount is rounded down to:
 * - place 6/8 in $6, place 4/5/9/10 in $5;
 * - buy and take odds so they pay evenly ($1 on 4/10, $2 on 5/9, $5 on 6/8);
 * - lay and lay odds so the win is whole ($2 vs 4/10, $3 vs 5/9, $6 vs 6/8);
 * - horn $4, C&E $2, everything else $1.
 */
export function scaleUnit(type: BetType, num?: number | null): number {
  const n = num ?? 0;
  switch (type) {
    case 'place':
      return UNIT[n] ?? 1;
    case 'buy':
    case 'passodds':
    case 'comeodds':
      return EVEN_TAKE[n] ?? 1;
    case 'lay':
    case 'dpodds':
    case 'dcodds':
      return EVEN_LAY[n] ?? 1;
    case 'horn':
      return 4;
    case 'ce':
      return 2;
    default:
      return 1;
  }
}

/**
 * Scale a $25-table amount to this table: multiply by k = tableMin / 25, round
 * DOWN to the bet's legal unit, but never below the bet's minimum (the table
 * minimum for line/come/field/place/buy/lay, the prop minimum for hardways and
 * propositions, one unit for odds; each rounded up to the unit).
 */
export function scaleAmount(
  type: BetType,
  amount: number,
  k: number,
  rules: TableRules,
  num?: number | null,
): number {
  const u = scaleUnit(type, num);
  const raw = amount * k;
  let real = Math.floor(raw / u + 1e-9) * u;
  if (ODDS_TYPES.includes(type) && real <= 0) real = Math.max(1, Math.floor(raw + 1e-9));
  let min = 0;
  if (TABLE_MIN_TYPES.includes(type)) min = rules.tableMin;
  else if (PROP_MIN_TYPES.includes(type)) min = rules.propMin;
  if (real < min) real = Math.ceil(min / u - 1e-9) * u;
  return r2(real);
}

/** Bankroll needed to open a shooter at this table. */
export const scaledMinStart = (s: Pick<Strategy, 'minStart'>, rules: Pick<TableRules, 'tableMin'>): number =>
  r2(s.minStart * scaleFactor(rules));

/**
 * A view of a real `Hand` in $25-table dollars, for running a strategy at any
 * table minimum. Amounts the strategy writes (`bet`, `press`) are scaled up or
 * down by k and rounded to legal units; amounts it reads (`bankroll`,
 * `bet.amount`, `event.profit`) are divided by k. Bet identity is preserved,
 * so strategies can compare bets with `===`.
 *
 * At k = 1 use the real hand directly (see `strategyView`), which keeps the
 * $25 table bit-for-bit identical to the prototype.
 */
export class ScaledHand implements HandView {
  private readonly views = new WeakMap<Bet, Bet>();
  private readonly reals = new WeakMap<Bet, Bet>();
  private evSrc: readonly BetEvent[] | null = null;
  private evView: BetEvent[] = [];

  constructor(
    readonly real: Hand,
    readonly k: number,
  ) {}

  private view(b: Bet): Bet {
    let v = this.views.get(b);
    if (!v) {
      const k = this.k;
      v = new Proxy(b, {
        get: (t, p, r) => (p === 'amount' ? t.amount / k : Reflect.get(t, p, r)),
        set: (t, p, val, r) => (p === 'amount' ? false : Reflect.set(t, p, val, r)),
      });
      this.views.set(b, v);
      this.reals.set(v, b);
    }
    return v;
  }

  private unview(b: Bet): Bet {
    return this.reals.get(b) ?? b;
  }

  get bankroll() {
    return this.real.bankroll / this.k;
  }
  get phase() {
    return this.real.phase;
  }
  get point() {
    return this.real.point;
  }
  get over() {
    return this.real.over;
  }
  get rolls() {
    return this.real.rolls;
  }
  get last() {
    return this.real.last;
  }
  get justEstablished() {
    return this.real.justEstablished;
  }
  get justMadePoint() {
    return this.real.justMadePoint;
  }
  get sevenOut() {
    return this.real.sevenOut;
  }
  get events(): readonly BetEvent[] {
    if (this.evSrc !== this.real.events) {
      this.evSrc = this.real.events;
      this.evView = this.real.events.map((e) => ({
        bet: this.view(e.bet),
        result: e.result,
        profit: e.profit / this.k,
      }));
    }
    return this.evView;
  }

  bet(type: BetType, amount: number, opts: BetOpts = {}): Bet | null {
    const num = type === 'passodds' || type === 'dpodds' ? (opts.point ?? null) : (opts.num ?? null);
    const real = scaleAmount(type, amount, this.k, this.real.rules, num);
    let a = this.real.placeBet(type, real, opts);
    if (!a.ok && a.error.code === 'odds-exceeded' && a.error.suggested) {
      // Rounding can tip odds over the limit: take the largest legal amount.
      const u = scaleUnit(type, num);
      const fit = Math.floor(a.error.suggested / u + 1e-9) * u || Math.floor(a.error.suggested);
      if (fit > 0) a = this.real.placeBet(type, fit, opts);
    }
    return a.ok ? this.view(a.bet) : null;
  }

  live(pred?: (b: Bet) => boolean): Bet[] {
    const all = this.real.live().map((b) => this.view(b));
    return pred ? all.filter(pred) : all;
  }

  takeDown(b: Bet | null | undefined): number {
    return b ? this.real.takeDown(this.unview(b)) / this.k : 0;
  }

  press(b: Bet | null | undefined, add: number): boolean {
    if (!b) return false;
    const real = this.unview(b);
    if (!real.live) return false;
    const num = real.type === 'passodds' || real.type === 'dpodds' ? real.point : real.num;
    const u = scaleUnit(real.type, num);
    const target = Math.floor(((real.amount / this.k + add) * this.k) / u + 1e-9) * u;
    const addReal = r2(target - real.amount);
    if (addReal <= 0) return false;
    return this.real.press(real, addReal);
  }
}

/** The hand a strategy should see at this table: the real hand at $25, a ScaledHand otherwise. */
export function strategyView(h: Hand, rules: Pick<TableRules, 'tableMin'>): HandView {
  const k = scaleFactor(rules);
  return k === 1 ? h : new ScaledHand(h, k);
}

/** Text appended to strategy notes in the UI when the table minimum is not $25. */
export function scalingNote(rules: Pick<TableRules, 'tableMin'>): string | null {
  const k = scaleFactor(rules);
  if (k === 1) return null;
  return (
    `Scaled ×${r2(k)} for a $${rules.tableMin} table: every amount above is multiplied by ${r2(k)} and rounded down to a legal unit ` +
    `(place 6/8 in $6, 4/5/9/10 in $5; buys and odds to amounts that pay evenly; lays so the win is whole), ` +
    `but never below the table minimum ($1 for hardways and propositions).`
  );
}
