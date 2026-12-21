import { BOX, HARD_PAY, LAY_PAY, ODDS_PAY, PLACE_PAY, r2, vig } from './tables';
import type { Bet, BetEvent, BetOpts, BetType, HandView, Phase, RollInfo } from './types';

/**
 * One shooter's hand.
 *
 * Conventions (unchanged from the prototype):
 * - place/buy/hard are OFF on the come-out unless `bet.working === true`.
 * - Lay bets are always working (unless `working === false`).
 * - Place/buy/lay/hard bets STAY UP after a win (profit is paid); strategies
 *   press or take them down explicitly.
 * - Buy & lay: 5% commission on wins only, $1 minimum, floored.
 * - Come odds are OFF on the come-out unless `working === true`; if the flat
 *   resolves while they are off they are returned with a `push` event.
 * - Don't-come odds always work.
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
  justEstablished = false;
  justMadePoint = false;
  sevenOut = false;

  constructor(
    bankroll: number,
    private readonly rng: () => number,
  ) {
    this.bankroll = bankroll;
  }

  bet(type: BetType, amount: number, opts: BetOpts = {}): Bet | null {
    amount = r2(amount);
    if (amount <= 0 || this.bankroll < amount - 1e-9) return null;
    this.bankroll = r2(this.bankroll - amount);
    const b: Bet = Object.assign({ type, amount, live: true }, opts);
    this.bets.push(b);
    return b;
  }

  live(pred?: (b: Bet) => boolean): Bet[] {
    return this.bets.filter((b) => b.live && (!pred || pred(b)));
  }

  takeDown(b: Bet | null | undefined): number {
    if (!b || !b.live) return 0;
    b.live = false;
    this.bankroll = r2(this.bankroll + b.amount);
    return b.amount;
  }

  press(b: Bet | null | undefined, add: number): boolean {
    add = r2(add);
    if (!b || !b.live || add <= 0 || this.bankroll < add - 1e-9) return false;
    this.bankroll = r2(this.bankroll - add);
    b.amount = r2(b.amount + add);
    return true;
  }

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

  roll(): void {
    const r = this.rng;
    const d1 = 1 + Math.floor(r() * 6),
      d2 = 1 + Math.floor(r() * 6),
      s = d1 + d2;
    this.last = { d1, d2, s, hard: d1 === d2 };
    this.rolls++;
    this.events = [];
    this.justEstablished = false;
    this.justMadePoint = false;
    this.sevenOut = false;
    const co = this.phase === 'comeout';
    for (const b of this.bets) {
      if (!b.live) continue;
      switch (b.type) {
        case 'field': {
          let m: number | null = null;
          if (s === 2) m = 2;
          else if (s === 12) m = 3;
          else if (s === 3 || s === 4 || s === 9 || s === 10 || s === 11) m = 1;
          if (m !== null) this.res(b, 'win', b.amount * m);
          else this.res(b, 'lose');
          break;
        }
        case 'yo':
          if (s === 11) this.res(b, 'win', b.amount * 15);
          else this.res(b, 'lose');
          break;
        case 'boxcars':
          if (s === 12) this.res(b, 'win', b.amount * 30);
          else this.res(b, 'lose');
          break;
        case 'pass':
          if (b.point == null) {
            if (co) {
              if (s === 7 || s === 11) this.res(b, 'win', b.amount);
              else if (s === 2 || s === 3 || s === 12) this.res(b, 'lose');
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
            else if (s === 2 || s === 3 || s === 12) this.res(b, 'lose');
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
          if (s === b.num) this.res(b, 'win', b.amount * ODDS_PAY[b.num] - vig(b.amount), true);
          else if (s === 7) this.res(b, 'lose');
          break;
        case 'lay':
          if (co && b.working === false) break;
          if (s === 7) {
            const w = b.amount * LAY_PAY[b.num!];
            this.res(b, 'win', w - vig(w), true);
          } else if (s === b.num) this.res(b, 'lose');
          break;
        case 'hard':
          if (co && !b.working) break;
          if (s === 7) this.res(b, 'lose');
          else if (s === b.num) {
            if (this.last.hard) this.res(b, 'win', b.amount * HARD_PAY[b.num], true);
            else this.res(b, 'lose');
          }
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
