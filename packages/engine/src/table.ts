import type { DiceSource } from './dice';
import { Hand } from './hand';
import { withDefaults, type TableRules } from './rules';
import { scaledMinStart, strategyView } from './scaling';
import { initSession, initShooter, type Strategy } from './strategy';
import { BOX, r2 } from './tables';
import type { BetEvent, BetType, HandView, Phase } from './types';

export type SeatKind = 'human' | 'ai';
/** `busted`: can't fund the strategy's opening bets. `exited`: hit its stop-loss / win goal. */
export type SeatStatus = 'active' | 'busted' | 'exited';

export interface SeatInit {
  id?: string;
  name: string;
  color: string;
  buyIn: number;
}

export interface AiSeatInit extends SeatInit {
  strategy: Strategy;
  /** Leave when realized P/L ≤ −stopLoss (0/undefined = off). */
  stopLoss?: number;
  /** Leave when realized P/L ≥ winGoal (0/undefined = off). */
  winGoal?: number;
}

/** Running results for one kind of bet. */
export interface BetTally {
  wins: number;
  losses: number;
  /** Total wagered on resolved bets. */
  wagered: number;
  net: number;
}

export interface SeatRollSummary {
  /** P/L realized on this roll. */
  roll: number;
  /** Session P/L (realized) after this roll. */
  pnl: number;
  bankroll: number;
  atRisk: number;
  status: SeatStatus;
}

export interface RollRecord {
  /** 1-based roll number for this table session. */
  n: number;
  d1: number;
  d2: number;
  sum: number;
  /** 1-based shooter number for this roll. */
  shooter: number;
  phaseBefore: Phase;
  pointBefore: number | null;
  established: boolean;
  madePoint: boolean;
  sevenOut: boolean;
  seats: Record<string, SeatRollSummary>;
}

let seatCounter = 0;
const nextSeatId = () => `seat-${++seatCounter}`;

export class Seat {
  readonly id: string;
  readonly kind: SeatKind;
  name: string;
  color: string;
  readonly strategy: Strategy | null;
  hand: Hand;
  /** What the strategy sees (scaled when tableMin ≠ $25). */
  view: HandView;
  status: SeatStatus = 'active';
  exit: 'goal' | 'stop' | null = null;
  /** Total bought in, rebuys included. */
  buyIn: number;
  stopLoss: number;
  winGoal: number;
  /** Realized P/L of completed hands. */
  base = 0;
  /** Handle of completed hands. */
  private handleDone = 0;
  /** Session P/L after each table roll since this seat joined. */
  readonly series: number[] = [];
  /** Table roll count when this seat joined. */
  readonly joinedAtRoll: number;
  rollPnl = 0;
  lastEvents: BetEvent[] = [];
  /** Session results by bet type (resolved bets only). */
  readonly byBet = new Map<BetType, BetTally>();
  peak = 0;
  maxDrawdown = 0;
  rebuys = 0;
  ss: unknown = {};
  st: unknown = {};

  constructor(
    private readonly table: Table,
    kind: SeatKind,
    init: SeatInit & Partial<Pick<AiSeatInit, 'strategy' | 'stopLoss' | 'winGoal'>>,
  ) {
    this.id = init.id ?? nextSeatId();
    this.kind = kind;
    this.name = init.name;
    this.color = init.color;
    this.buyIn = init.buyIn;
    this.strategy = init.strategy ?? null;
    this.stopLoss = init.stopLoss ?? 0;
    this.winGoal = init.winGoal ?? 0;
    this.joinedAtRoll = table.rolls;
    this.hand = this.newHand(init.buyIn);
    this.view = this.hand;
    if (this.strategy) {
      this.ss = initSession(this.strategy);
      this.startShooter();
    }
  }

  /** Session P/L, realized (moves when bets resolve, not when chips go down). */
  get pnl(): number {
    return r2(this.base + this.hand.pnl);
  }
  /** Chips in the rack (not on the felt). */
  get bankroll(): number {
    return this.hand.bankroll;
  }
  /** Chips on the felt. */
  get atRisk(): number {
    return this.hand.atRisk;
  }
  /** Total amount wagered on resolved bets this session. */
  get handle(): number {
    return this.handleDone + this.hand.handle;
  }
  /** Bankroll needed to open a shooter (scaled to the table minimum). */
  get minStart(): number {
    return this.strategy ? scaledMinStart(this.strategy, this.table.rules) : 0;
  }
  get isHuman(): boolean {
    return this.kind === 'human';
  }
  /** Seats that bet this roll. Humans always can; AI seats only while active. */
  get playing(): boolean {
    return this.kind === 'human' || this.status === 'active';
  }

  private newHand(bankroll: number): Hand {
    return new Hand(bankroll, null, {
      rules: this.table.rules,
      strictUnits: this.kind === 'human',
      phase: this.table.phase,
      point: this.table.point,
      hits: this.table.hits,
    });
  }

  /** Bust check + shooterInit, as `runSession` does at the start of each shooter. */
  private startShooter(): void {
    if (!this.strategy || this.status !== 'active') return;
    if (this.hand.bankroll < this.minStart) {
      this.status = 'busted';
      return;
    }
    this.view = strategyView(this.hand, this.table.rules);
    this.st = initShooter(this.strategy, this.ss);
  }

  /** @internal Called by the table on a seven-out. */
  endShooter(): void {
    const old = this.hand;
    if (this.kind === 'ai') for (const b of old.live()) old.takeDown(b);
    this.base = r2(this.base + old.pnl);
    this.handleDone += old.handle;
    this.hand = this.newHand(old.bankroll);
    this.view = this.hand;
    // Humans keep bets that survive a seven-out (e.g. lays) on the felt.
    if (this.kind === 'human') this.hand.adopt(old.live());
    this.startShooter();
  }

  /** @internal Record this roll's outcome. */
  record(prevPnl: number): void {
    this.rollPnl = r2(this.hand.pnl - prevPnl);
    this.lastEvents = this.hand.events.slice();
    for (const { bet, result, profit } of this.lastEvents) {
      if (result !== 'win' && result !== 'lose') continue;
      const t = this.byBet.get(bet.type) ?? { wins: 0, losses: 0, wagered: 0, net: 0 };
      if (result === 'win') t.wins++;
      else t.losses++;
      t.wagered = r2(t.wagered + bet.amount);
      t.net = r2(t.net + profit);
      this.byBet.set(bet.type, t);
    }
    const p = this.pnl;
    this.series.push(p);
    if (p > this.peak) this.peak = p;
    if (this.peak - p > this.maxDrawdown) this.maxDrawdown = r2(this.peak - p);
  }

  /** @internal Apply the AI seat's stop-loss / win goal. */
  checkExit(): void {
    if (this.kind !== 'ai' || this.status !== 'active') return;
    const cur = this.pnl;
    const stopAt = this.stopLoss > 0 ? -this.stopLoss : -Infinity;
    const goalAt = this.winGoal > 0 ? this.winGoal : Infinity;
    if (cur <= stopAt || cur >= goalAt) {
      this.exit = cur >= goalAt ? 'goal' : 'stop';
      this.status = 'exited';
      for (const b of this.hand.live()) this.hand.takeDown(b);
    }
  }

  /** Add chips. A busted AI seat that can now fund its strategy rejoins. */
  rebuy(amount: number): void {
    if (!(amount > 0)) return;
    this.hand.bankroll = r2(this.hand.bankroll + amount);
    this.buyIn = r2(this.buyIn + amount);
    this.rebuys++;
    if (this.status === 'busted' && this.hand.bankroll >= this.minStart) {
      this.status = 'active';
      this.startShooter();
    }
  }
}

export interface TableOptions {
  rules?: Partial<TableRules>;
  dice: DiceSource;
}

/**
 * A shared craps table: one dice source, one table phase, and up to
 * `MAX_AI_SEATS` AI seats plus human seats. Every `roll()` draws the dice once
 * and resolves every seat's hand with the same throw.
 */
export class Table {
  static readonly MAX_AI_SEATS = 7;

  readonly rules: TableRules;
  dice: DiceSource;
  phase: Phase = 'comeout';
  point: number | null = null;
  /** 1-based number of the current shooter. */
  shooter = 1;
  rolls = 0;
  /** Distinct totals rolled since the last 7. */
  readonly hits = new Set<number>();
  readonly seats: Seat[] = [];
  readonly log: RollRecord[] = [];

  constructor(opts: TableOptions) {
    this.rules = withDefaults(opts.rules);
    this.dice = opts.dice;
  }

  get human(): Seat | undefined {
    return this.seats.find((s) => s.kind === 'human');
  }
  get aiSeats(): Seat[] {
    return this.seats.filter((s) => s.kind === 'ai');
  }
  seat(id: string): Seat | undefined {
    return this.seats.find((s) => s.id === id);
  }

  addHuman(init: SeatInit): Seat {
    const s = new Seat(this, 'human', init);
    this.seats.push(s);
    return s;
  }

  addAI(init: AiSeatInit): Seat {
    if (this.aiSeats.length >= Table.MAX_AI_SEATS)
      throw new Error(`At most ${Table.MAX_AI_SEATS} AI players.`);
    const s = new Seat(this, 'ai', init);
    this.seats.push(s);
    return s;
  }

  removeSeat(id: string): void {
    const i = this.seats.findIndex((s) => s.id === id);
    if (i >= 0) this.seats.splice(i, 1);
  }

  /** Throw the dice once and resolve every seat. */
  roll(): RollRecord {
    // Draw first so a manual-dice error leaves the table untouched.
    const { d1, d2 } = this.dice.next();
    const playing = this.seats.filter((s) => s.playing);
    const ai = playing.filter((s) => s.strategy);

    for (const s of ai) s.strategy!.beforeRoll?.(s.view, s.st, s.ss);

    const prev = new Map(this.seats.map((s) => [s.id, s.hand.pnl]));
    for (const s of this.seats) s.hand.resolve(d1, d2);
    for (const s of ai) s.strategy!.afterRoll?.(s.view, s.st, s.ss);

    const sum = d1 + d2;
    if (sum === 7) this.hits.clear();
    else this.hits.add(sum);
    const phaseBefore = this.phase,
      pointBefore = this.point;
    let established = false,
      madePoint = false,
      sevenOut = false;
    if (phaseBefore === 'comeout') {
      if ((BOX as readonly number[]).includes(sum)) {
        this.phase = 'point';
        this.point = sum;
        established = true;
      }
    } else if (sum === 7) sevenOut = true;
    else if (sum === pointBefore) {
      this.phase = 'comeout';
      this.point = null;
      madePoint = true;
    }

    this.rolls++;
    const shooter = this.shooter;
    for (const s of this.seats) {
      s.record(prev.get(s.id)!);
      s.checkExit();
    }
    const seats: Record<string, SeatRollSummary> = {};
    for (const s of this.seats)
      seats[s.id] = { roll: s.rollPnl, pnl: s.pnl, bankroll: s.bankroll, atRisk: s.atRisk, status: s.status };

    if (sevenOut) {
      this.phase = 'comeout';
      this.point = null;
      this.shooter++;
      for (const s of this.seats) s.endShooter();
    }

    const rec: RollRecord = {
      n: this.rolls,
      d1,
      d2,
      sum,
      shooter,
      phaseBefore,
      pointBefore,
      established,
      madePoint,
      sevenOut,
      seats,
    };
    this.log.push(rec);
    return rec;
  }
}
