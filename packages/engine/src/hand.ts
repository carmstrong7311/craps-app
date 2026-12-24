import { ODDS_TYPES, PROP_MIN_TYPES, PROP_PAY, TABLE_MIN_TYPES } from './catalog';
import { SeededDice, type DiceSource } from './dice';
import { commission, DEFAULT_RULES, oddsMultiple, tableMaxOf, withDefaults, type TableRules } from './rules';
import {
  BONUS_NUMBERS,
  BONUS_PAY,
  BOX,
  HARD_PAY,
  isBonus,
  isBox,
  LAY_PAY,
  ODDS_PAY,
  PLACE_PAY,
  r2,
  UNIT,
} from './tables';
import type { Bet, BetEvent, BetOpts, BetType, HandView, Phase, RollInfo } from './types';

export type BetErrorCode =
  | 'invalid-amount'
  | 'bad-number'
  | 'wrong-phase'
  | 'no-flat'
  | 'below-min'
  | 'above-max'
  | 'odds-exceeded'
  | 'bad-unit'
  | 'insufficient-funds'
  | 'contract'
  | 'not-live'
  | 'not-applicable';

export interface BetError {
  code: BetErrorCode;
  message: string;
  type: BetType;
  amount: number;
  /** Nearest legal amount, when one exists (for auto-round). */
  suggested?: number;
}

export type BetAttempt = { ok: true; bet: Bet } | { ok: false; error: BetError };
export type ActionResult = { ok: true } | { ok: false; error: BetError };

export interface HandOptions {
  rules?: Partial<TableRules>;
  /**
   * Enforce legal units (place 6/8 in $6, 4/5/9/10 in $5, whole dollars
   * elsewhere). On for human seats. Off in the simulator so the built-in
   * strategies reproduce the prototype exactly (one of them presses the 5/9
   * to $108).
   */
  strictUnits?: boolean;
  /** Start mid-shooter (a seat joining while a point is on). */
  phase?: Phase;
  point?: number | null;
  /** Totals already rolled since the last 7 (bonus bets). */
  hits?: Iterable<number>;
}

const fmt = (n: number) => '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
const EPS = 1e-9;
const BONUS_LOCKED = 'Bonus bets are made before the first roll after a 7.';

/** Legal unit for a bet type and number, used in strict mode and when scaling. */
export function betUnit(type: BetType, num?: number | null): number {
  if (type === 'place' && num != null) return UNIT[num] ?? 1;
  if (type === 'horn') return 4;
  if (type === 'ce') return 2;
  return 1;
}

/**
 * One shooter's hand.
 *
 * Conventions (unchanged from the prototype):
 * - place/buy are OFF on the come-out unless `bet.working === true`.
 * - Hardways are OFF on the come-out unless `bet.working === true`, or
 *   `rules.hardwayWorkingOnComeout` is set and the bet has no explicit flag.
 * - Lay bets are always working (unless `working === false`).
 * - Place/buy/lay/hard bets STAY UP after a win (profit is paid); strategies
 *   press or take them down explicitly.
 * - Buy: commission on the wager; lay: commission on the win. Wins only,
 *   floored, $1 minimum.
 * - Come odds are OFF on the come-out unless `working === true`; if the flat
 *   resolves while they are off they are returned with a `push` event.
 * - Don't-come odds always work.
 * - One-roll propositions always work.
 * - Bonus bets (small/tall/all) are made before the first roll after a 7, stay
 *   up until they win or any 7 rolls, and always work.
 */
export class Hand implements HandView {
  bankroll: number;
  phase: Phase = 'comeout';
  point: number | null = null;
  bets: Bet[] = [];
  events: BetEvent[] = [];
  over = false;
  rolls = 0;
  handle = 0;
  pnl = 0;
  last: RollInfo | null = null;
  /** Distinct totals rolled since the last 7 (bonus bet progress). */
  readonly hits: Set<number>;
  justEstablished = false;
  justMadePoint = false;
  sevenOut = false;
  /** The most recent validation failure from `bet`/`press` (strategies get `null`). */
  lastError: BetError | null = null;

  readonly rules: TableRules;
  readonly strictUnits: boolean;
  private readonly dice: DiceSource | null;

  /**
   * @param dice a DiceSource, or a raw `() => number` RNG (shared across
   *   hands exactly as the prototype did), or `null` for a hand that is only
   *   ever driven by `resolve()` (seats at a `Table`).
   */
  constructor(bankroll: number, dice: DiceSource | (() => number) | null = null, opts: HandOptions = {}) {
    this.bankroll = bankroll;
    this.dice = typeof dice === 'function' ? SeededDice.fromRng(dice) : dice;
    this.rules = opts.rules ? withDefaults(opts.rules) : DEFAULT_RULES;
    this.strictUnits = opts.strictUnits ?? false;
    this.hits = new Set(opts.hits);
    if (opts.phase === 'point' && opts.point != null) {
      this.phase = 'point';
      this.point = opts.point;
    }
  }

  // ---- Placing and managing bets ------------------------------------------

  /** Validate a new bet without placing it. */
  check(type: BetType, amount: number, opts: BetOpts = {}): BetError | null {
    const err = (code: BetErrorCode, message: string, suggested?: number): BetError => ({
      code,
      message,
      type,
      amount,
      ...(suggested !== undefined ? { suggested } : {}),
    });
    const R = this.rules;
    if (!Number.isFinite(amount) || r2(amount) <= 0)
      return err('invalid-amount', 'Bet amount must be positive.');
    amount = r2(amount);

    // Numbers and prerequisites
    switch (type) {
      case 'place':
      case 'buy':
      case 'lay':
        if (!isBox(opts.num)) return err('bad-number', 'Choose 4, 5, 6, 8, 9 or 10.');
        break;
      case 'hard':
        if (!(opts.num === 4 || opts.num === 6 || opts.num === 8 || opts.num === 10))
          return err('bad-number', 'Hardways are 4, 6, 8 and 10.');
        break;
      case 'hop': {
        const h = opts.hop;
        if (!h || !h.every((d) => Number.isInteger(d) && d >= 1 && d <= 6) || h[0] > h[1])
          return err('bad-number', 'Pick a dice combination to hop.');
        break;
      }
      case 'small':
      case 'tall':
      case 'all':
        if (this.hits.size) return err('wrong-phase', BONUS_LOCKED);
        break;
      case 'pass':
      case 'dontpass':
        if (this.phase !== 'comeout')
          return err(
            'wrong-phase',
            `${type === 'pass' ? 'Pass Line' : "Don't Pass"} bets are made on the come-out roll.`,
          );
        break;
      case 'come':
      case 'dontcome':
        if (this.phase !== 'point')
          return err(
            'wrong-phase',
            `${type === 'come' ? 'Come' : "Don't Come"} bets are made once a point is on.`,
          );
        break;
      case 'passodds':
      case 'dpodds': {
        const flat = type === 'passodds' ? 'pass' : 'dontpass';
        if (this.phase !== 'point' || opts.point !== this.point || !this.flatFor(type, opts.point).length)
          return err(
            'no-flat',
            `Odds need a ${flat === 'pass' ? 'Pass Line' : "Don't Pass"} bet with a point established.`,
          );
        break;
      }
      case 'comeodds':
      case 'dcodds':
        if (!isBox(opts.num) || !this.flatFor(type, opts.num).length)
          return err(
            'no-flat',
            `Odds need a ${type === 'comeodds' ? 'Come' : "Don't Come"} bet on that number.`,
          );
        break;
    }

    // Minimums and maximums
    if (TABLE_MIN_TYPES.includes(type) && amount < R.tableMin - EPS)
      return err('below-min', `Table minimum is ${fmt(R.tableMin)}.`, R.tableMin);
    if (PROP_MIN_TYPES.includes(type) && amount < R.propMin - EPS)
      return err('below-min', `Minimum is ${fmt(R.propMin)}.`, R.propMin);
    const max = tableMaxOf(R);
    if (!ODDS_TYPES.includes(type) && amount > max + EPS)
      return err('above-max', `Over the table maximum of ${fmt(max)}.`, max);
    if (ODDS_TYPES.includes(type)) {
      const room = this.oddsRoom(type, type === 'passodds' || type === 'dpodds' ? opts.point! : opts.num!);
      if (amount > room + EPS)
        return err('odds-exceeded', `Odds limit here is ${fmt(room)} more.`, room > 0 ? room : undefined);
    }

    // Units
    const unitErr = this.unitError(type, amount, opts.num);
    if (unitErr) return err('bad-unit', unitErr.message, unitErr.suggested);

    if (this.bankroll < amount - EPS) return err('insufficient-funds', 'Not enough chips.');
    return null;
  }

  /** Place a bet, returning the bet or a typed error. */
  placeBet(type: BetType, amount: number, opts: BetOpts = {}): BetAttempt {
    const error = this.check(type, amount, opts);
    if (error) {
      this.lastError = error;
      return { ok: false, error };
    }
    amount = r2(amount);
    this.bankroll = r2(this.bankroll - amount);
    const b: Bet = Object.assign({ type, amount, live: true }, opts);
    this.bets.push(b);
    this.lastError = null;
    return { ok: true, bet: b };
  }

  /** Strategy API: place a bet or return `null` (reason in `lastError`). */
  bet(type: BetType, amount: number, opts: BetOpts = {}): Bet | null {
    const a = this.placeBet(type, amount, opts);
    return a.ok ? a.bet : null;
  }

  live(pred?: (b: Bet) => boolean): Bet[] {
    return this.bets.filter((b) => b.live && (!pred || pred(b)));
  }

  /** Total chips on the felt. */
  get atRisk(): number {
    return r2(this.live().reduce((a, b) => a + b.amount, 0));
  }

  takeDown(b: Bet | null | undefined): number {
    if (!b || !b.live) return 0;
    b.live = false;
    this.bankroll = r2(this.bankroll + b.amount);
    return b.amount;
  }

  /** Validate adding `add` to a live bet. */
  checkPress(b: Bet, add: number): BetError | null {
    const err = (code: BetErrorCode, message: string, suggested?: number): BetError => ({
      code,
      message,
      type: b.type,
      amount: add,
      ...(suggested !== undefined ? { suggested } : {}),
    });
    if (!b.live) return err('not-live', 'That bet is no longer on the table.');
    if (!Number.isFinite(add) || r2(add) <= 0) return err('invalid-amount', 'Amount must be positive.');
    if (isBonus(b.type) && this.hits.size) return err('contract', BONUS_LOCKED);
    add = r2(add);
    const total = r2(b.amount + add);
    const max = tableMaxOf(this.rules);
    if (!ODDS_TYPES.includes(b.type) && total > max + EPS) {
      const room = r2(max - b.amount);
      return err('above-max', `Over the table maximum of ${fmt(max)}.`, room > 0 ? room : undefined);
    }
    if (ODDS_TYPES.includes(b.type)) {
      const room = this.oddsRoom(b.type, (b.type === 'passodds' || b.type === 'dpodds' ? b.point : b.num)!);
      if (add > room + EPS)
        return err('odds-exceeded', `Odds limit here is ${fmt(room)} more.`, room > 0 ? room : undefined);
    }
    const u = this.unitError(b.type, total, b.num);
    if (u)
      return err('bad-unit', u.message, u.suggested !== undefined ? r2(u.suggested - b.amount) : undefined);
    if (this.bankroll < add - EPS) return err('insufficient-funds', 'Not enough chips.');
    return null;
  }

  tryPress(b: Bet, add: number): ActionResult {
    const error = this.checkPress(b, add);
    if (error) {
      this.lastError = error;
      return { ok: false, error };
    }
    add = r2(add);
    this.bankroll = r2(this.bankroll - add);
    b.amount = r2(b.amount + add);
    this.lastError = null;
    return { ok: true };
  }

  /** Strategy API: add to a live bet; `false` if not allowed. */
  press(b: Bet | null | undefined, add: number): boolean {
    if (!b) return false;
    return this.tryPress(b, add).ok;
  }

  /** Contract bets (pass/come flats once a point is set) cannot be removed. */
  checkRemove(b: Bet): BetError | null {
    const base = { type: b.type, amount: b.amount };
    if (!b.live) return { ...base, code: 'not-live', message: 'That bet is no longer on the table.' };
    if (b.type === 'pass' && b.point != null)
      return {
        ...base,
        code: 'contract',
        message: 'Pass Line bets are contract bets once a point is set and cannot be taken down.',
      };
    if (b.type === 'come' && b.num != null)
      return {
        ...base,
        code: 'contract',
        message: 'A Come bet that has moved to a number is a contract bet and cannot be taken down.',
      };
    if (isBonus(b.type) && this.hits.size)
      return {
        ...base,
        code: 'contract',
        message: 'A bonus bet stays up until it wins or a 7 rolls once the first number has hit.',
      };
    return null;
  }

  /** Take down a removable bet (human action). */
  remove(b: Bet): ActionResult {
    const error = this.checkRemove(b);
    if (error) return { ok: false, error };
    this.takeDown(b);
    return { ok: true };
  }

  /** Remove `amount` from a bet (e.g. one chip), taking it down if it reaches zero. */
  reduce(b: Bet, amount: number): ActionResult {
    const rest = r2(b.amount - amount);
    if (rest <= 0) return this.remove(b);
    const error = this.checkRemove(b);
    if (error) return { ok: false, error };
    const base = { type: b.type, amount: rest };
    if (TABLE_MIN_TYPES.includes(b.type) && rest < this.rules.tableMin - EPS)
      return {
        ok: false,
        error: { ...base, code: 'below-min', message: `Table minimum is ${fmt(this.rules.tableMin)}.` },
      };
    const u = this.unitError(b.type, rest, b.num);
    if (u) return { ok: false, error: { ...base, code: 'bad-unit', message: u.message } };
    b.amount = rest;
    this.bankroll = r2(this.bankroll + amount);
    return { ok: true };
  }

  /** Turn a place/buy/lay/hardway/come-odds bet on or off for the come-out. */
  setWorking(b: Bet, on: boolean): ActionResult {
    if (!['place', 'buy', 'lay', 'hard', 'comeodds'].includes(b.type))
      return {
        ok: false,
        error: {
          code: 'not-applicable',
          message: 'Only place, buy, lay, hardway and come-odds bets can be turned on or off.',
          type: b.type,
          amount: b.amount,
        },
      };
    b.working = on;
    return { ok: true };
  }

  /** Switch a place bet to a buy bet or back. */
  convert(b: Bet, to: 'place' | 'buy'): ActionResult {
    if (!(b.type === 'place' || b.type === 'buy') || !b.live)
      return {
        ok: false,
        error: {
          code: 'not-applicable',
          message: 'Only place and buy bets can be switched.',
          type: b.type,
          amount: b.amount,
        },
      };
    if (b.type === to) return { ok: true };
    const u = this.unitError(to, b.amount, b.num);
    if (u)
      return {
        ok: false,
        error: { code: 'bad-unit', message: u.message, type: to, amount: b.amount, suggested: u.suggested },
      };
    b.type = to;
    return { ok: true };
  }

  /** Move live bets from a previous hand (human seat carries lays etc. across shooters). */
  adopt(bets: readonly Bet[]): void {
    for (const b of bets) if (b.live) this.bets.push(b);
  }

  /** Largest additional odds allowed on `num` for this odds type. */
  oddsRoom(type: BetType, num: number): number {
    const flats = this.flatFor(type, num).reduce((a, b) => a + b.amount, 0);
    const mult = oddsMultiple(this.rules.oddsMax, num);
    const existing = this.live(
      (b) => b.type === type && (type === 'passodds' || type === 'dpodds' ? b.point === num : b.num === num),
    ).reduce((a, b) => a + b.amount, 0);
    if (type === 'passodds' || type === 'comeodds') return Math.max(0, r2(flats * mult - existing));
    // Lay odds: may WIN up to what the maximum take-odds bet would pay on this
    // number (6x the flat at 3-4-5x on every number).
    const maxLay = (flats * mult * ODDS_PAY[num]) / LAY_PAY[num];
    return Math.max(0, r2(maxLay - existing));
  }

  private flatFor(oddsType: BetType, num: number | null | undefined): Bet[] {
    switch (oddsType) {
      case 'passodds':
        return this.live((b) => b.type === 'pass' && b.point === num);
      case 'dpodds':
        return this.live((b) => b.type === 'dontpass' && b.point === num);
      case 'comeodds':
        return this.live((b) => b.type === 'come' && b.num === num);
      case 'dcodds':
        return this.live((b) => b.type === 'dontcome' && b.num === num);
      default:
        return [];
    }
  }

  private unitError(
    type: BetType,
    amount: number,
    num?: number | null,
  ): { message: string; suggested?: number } | null {
    const u = betUnit(type, num);
    // Horn and C&E are split bets and always need their units.
    const always = type === 'horn' || type === 'ce';
    if (!this.strictUnits && !always) return null;
    if (Math.abs(amount / u - Math.round(amount / u)) < 1e-9) return null;
    const down = Math.floor(amount / u + 1e-9) * u;
    const suggested = down > 0 ? down : u;
    let message: string;
    if (type === 'place' && (num === 6 || num === 8)) message = '6 and 8 must be in $6 units.';
    else if (type === 'place') message = '4, 5, 9 and 10 must be in $5 units.';
    else if (type === 'horn') message = 'Horn bets are split four ways: use multiples of $4.';
    else if (type === 'ce') message = 'C & E bets are split two ways: use multiples of $2.';
    else message = 'Use whole-dollar amounts.';
    return { message, suggested };
  }

  // ---- Rolling ---------------------------------------------------------------

  private res(b: Bet, result: 'win' | 'lose', profit = 0, keep = false): void {
    this.handle += b.amount;
    if (result === 'win') {
      profit = r2(profit);
      this.bankroll = r2(this.bankroll + profit + (keep ? 0 : b.amount));
      this.pnl = r2(this.pnl + profit);
      if (!keep) b.live = false;
      this.events.push({ bet: b, result: 'win', profit });
    } else {
      b.live = false;
      this.pnl = r2(this.pnl - b.amount);
      this.events.push({ bet: b, result: 'lose', profit: -b.amount });
    }
  }

  /** Return a bet with no action, recording a `push` event. */
  private pushBack(b: Bet): void {
    b.live = false;
    this.bankroll = r2(this.bankroll + b.amount);
    this.events.push({ bet: b, result: 'push', profit: 0 });
  }

  /** Draw from this hand's dice source and resolve. */
  roll(): void {
    if (!this.dice) throw new Error('This hand has no dice source; use resolve(d1, d2).');
    const { d1, d2 } = this.dice.next();
    this.resolve(d1, d2);
  }

  /** Apply one throw to every live bet and update phase/point/flags. */
  resolve(d1: number, d2: number): void {
    const s = d1 + d2;
    const R = this.rules;
    this.last = { d1, d2, s, hard: d1 === d2 };
    this.rolls++;
    this.events = [];
    this.justEstablished = false;
    this.justMadePoint = false;
    this.sevenOut = false;
    const co = this.phase === 'comeout';
    const craps = s === 2 || s === 3 || s === 12;
    if (s === 7) this.hits.clear();
    else this.hits.add(s);
    for (const b of this.bets) {
      if (!b.live) continue;
      switch (b.type) {
        case 'field': {
          let m: number | null = null;
          if (s === 2) m = R.fieldPays2;
          else if (s === 12) m = R.fieldPays12;
          else if (s === 3 || s === 4 || s === 9 || s === 10 || s === 11) m = 1;
          if (m !== null) this.res(b, 'win', b.amount * m);
          else this.res(b, 'lose');
          break;
        }
        case 'yo':
          if (s === 11) this.res(b, 'win', b.amount * PROP_PAY.yo);
          else this.res(b, 'lose');
          break;
        case 'boxcars':
          if (s === 12) this.res(b, 'win', b.amount * PROP_PAY.boxcars);
          else this.res(b, 'lose');
          break;
        case 'any7':
          if (s === 7) this.res(b, 'win', b.amount * PROP_PAY.any7);
          else this.res(b, 'lose');
          break;
        case 'anycraps':
          if (craps) this.res(b, 'win', b.amount * PROP_PAY.anycraps);
          else this.res(b, 'lose');
          break;
        case 'three':
          if (s === 3) this.res(b, 'win', b.amount * PROP_PAY.three);
          else this.res(b, 'lose');
          break;
        case 'aces':
          if (s === 2) this.res(b, 'win', b.amount * PROP_PAY.aces);
          else this.res(b, 'lose');
          break;
        case 'horn': {
          // Split four ways: the winning quarter is paid, the other three lose.
          const q = b.amount / 4;
          if (s === 2 || s === 12) this.res(b, 'win', q * PROP_PAY.hornTwelveOrTwo - 3 * q);
          else if (s === 3 || s === 11) this.res(b, 'win', q * PROP_PAY.hornThreeOrEleven - 3 * q);
          else this.res(b, 'lose');
          break;
        }
        case 'ce':
          if (craps) this.res(b, 'win', b.amount * PROP_PAY.ceCraps);
          else if (s === 11) this.res(b, 'win', b.amount * PROP_PAY.ceEleven);
          else this.res(b, 'lose');
          break;
        case 'hop': {
          const [a, c] = b.hop!;
          const lo = Math.min(d1, d2),
            hi = Math.max(d1, d2);
          if (lo === a && hi === c)
            this.res(b, 'win', b.amount * (a === c ? PROP_PAY.hopHard : PROP_PAY.hopEasy));
          else this.res(b, 'lose');
          break;
        }
        case 'pass':
          if (b.point == null) {
            if (co) {
              if (s === 7 || s === 11) this.res(b, 'win', b.amount);
              else if (craps) this.res(b, 'lose');
              else b.point = s;
            }
          } else {
            if (s === b.point) this.res(b, 'win', b.amount);
            else if (s === 7) this.res(b, 'lose');
          }
          break;
        case 'dontpass':
          if (b.point == null) {
            if (co) {
              if (s === 7 || s === 11) this.res(b, 'lose');
              else if (s === 2 || s === 3) this.res(b, 'win', b.amount);
              else if (s === 12) this.events.push({ bet: b, result: 'push', profit: 0 });
              else b.point = s;
            }
          } else {
            if (s === 7) this.res(b, 'win', b.amount);
            else if (s === b.point) this.res(b, 'lose');
          }
          break;
        case 'passodds':
          if (s === b.point) this.res(b, 'win', b.amount * ODDS_PAY[b.point]);
          else if (s === 7) this.res(b, 'lose');
          break;
        case 'dpodds':
          if (s === 7) this.res(b, 'win', b.amount * LAY_PAY[b.point!]);
          else if (s === b.point) this.res(b, 'lose');
          break;
        case 'comeodds':
          // Come odds are OFF on the come-out by default and are RETURNED
          // (push event) if the flat come bet resolves while they are off.
          // (The prototype had two `case 'comeodds'` blocks; only the first ran,
          // so the push event was never emitted. Fixed here.)
          if (co && !b.working) {
            if (s === 7 || s === b.num) this.pushBack(b);
            break;
          }
          if (s === b.num) this.res(b, 'win', b.amount * ODDS_PAY[b.num]);
          else if (s === 7) this.res(b, 'lose');
          break;
        case 'dcodds':
          // Don't-come odds always work.
          if (s === 7) this.res(b, 'win', b.amount * LAY_PAY[b.num!]);
          else if (s === b.num) this.res(b, 'lose');
          break;
        case 'come':
          if (b.num == null) {
            if (s === 7 || s === 11) this.res(b, 'win', b.amount);
            else if (craps) this.res(b, 'lose');
            else {
              b.num = s;
              this.events.push({ bet: b, result: 'travel', profit: 0 });
            }
          } else {
            if (s === b.num) this.res(b, 'win', b.amount);
            else if (s === 7) this.res(b, 'lose');
          }
          break;
        case 'dontcome':
          if (b.num == null) {
            if (s === 7 || s === 11) this.res(b, 'lose');
            else if (s === 2 || s === 3) this.res(b, 'win', b.amount);
            else if (s === 12) this.events.push({ bet: b, result: 'push', profit: 0 });
            else {
              b.num = s;
              this.events.push({ bet: b, result: 'travel', profit: 0 });
            }
          } else {
            if (s === 7) this.res(b, 'win', b.amount);
            else if (s === b.num) this.res(b, 'lose');
          }
          break;
        case 'place':
          if (co && !b.working) break;
          if (s === b.num) this.res(b, 'win', b.amount * PLACE_PAY[b.num], true);
          else if (s === 7) this.res(b, 'lose');
          break;
        case 'buy':
          if (co && !b.working) break;
          // Buy bets pay true odds less commission. (The prototype paid 2:1 on
          // every number; only 4/10 were ever bought, where 2:1 is correct.)
          if (s === b.num)
            this.res(b, 'win', b.amount * ODDS_PAY[b.num] - commission(R.buyVig, b.amount), true);
          else if (s === 7) this.res(b, 'lose');
          break;
        case 'lay':
          if (co && b.working === false) break;
          if (s === 7) {
            const w = b.amount * LAY_PAY[b.num!];
            this.res(b, 'win', w - commission(R.layVig, w), true);
          } else if (s === b.num) this.res(b, 'lose');
          break;
        case 'hard':
          if (co && !(b.working ?? R.hardwayWorkingOnComeout)) break;
          if (s === 7) this.res(b, 'lose');
          else if (s === b.num) {
            if (d1 === d2) this.res(b, 'win', b.amount * HARD_PAY[b.num], true);
            else this.res(b, 'lose');
          }
          break;
        case 'small':
        case 'tall':
        case 'all':
          if (s === 7) this.res(b, 'lose');
          else if (BONUS_NUMBERS[b.type].every((n) => this.hits.has(n)))
            this.res(b, 'win', b.amount * BONUS_PAY[b.type]);
          break;
      }
    }
    if (co) {
      if ((BOX as readonly number[]).includes(s)) {
        this.phase = 'point';
        this.point = s;
        this.justEstablished = true;
      }
    } else {
      if (s === 7) {
        this.over = true;
        this.sevenOut = true;
      } else if (s === this.point) {
        this.phase = 'comeout';
        this.point = null;
        this.justMadePoint = true;
      }
    }
    this.bets = this.bets.filter((b) => b.live);
  }
}
