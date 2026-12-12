import { Hand } from './hand';
import { mulberry32, sessionSeed } from './rng';
import { initSession, initShooter, type Strategy } from './strategy';
import { withDefaults, type TableRules } from './rules';
import { scaledMinStart, strategyView } from './scaling';
import { r2 } from './tables';

export interface SessionConfig {
  bankroll: number;
  shooters: number;
  /** Exit when realized P&L ≤ −stopLoss (0/undefined = off). */
  stopLoss?: number;
  /** Exit when realized P&L ≥ winGoal (0/undefined = off). */
  winGoal?: number;
  /** Table rules (defaults when omitted). Strategies are scaled to `tableMin`. */
  rules?: Partial<TableRules>;
}

export type ExitReason = 'goal' | 'stop' | null;

export interface SessionResult {
  pnl: number;
  shooters: number;
  handle: number;
  busted: boolean;
  exit: ExitReason;
}

export interface TracePoint {
  roll: number;
  pnl: number;
  shooter: number;
  dice: number | null;
  sevenOut: boolean;
  exit?: Exclude<ExitReason, null>;
}

export interface TraceResult {
  points: TracePoint[];
  pnl: number;
  busted: boolean;
  shooters: number;
  exit: ExitReason;
}

export interface SimConfig extends SessionConfig {
  seed: number;
  nSessions: number;
}

export interface SimResult {
  sessions: number[];
  tHandle: number;
  tShooters: number;
  tPnl: number;
  nBusted: number;
  nGoal: number;
  nStop: number;
}

const exitBounds = (cfg: SessionConfig) => ({
  stopAt: cfg.stopLoss && cfg.stopLoss > 0 ? -cfg.stopLoss : -Infinity,
  goalAt: cfg.winGoal && cfg.winGoal > 0 ? cfg.winGoal : Infinity,
});

/** Play one session of `cfg.shooters` shooters with a shared RNG. */
export function runSession(strat: Strategy, rng: () => number, cfg: SessionConfig): SessionResult {
  let bank = cfg.bankroll,
    shooters = 0,
    handle = 0,
    busted = false,
    exit: ExitReason = null;
  const { stopAt, goalAt } = exitBounds(cfg);
  const rules = withDefaults(cfg.rules);
  const minStart = scaledMinStart(strat, rules);
  const ss = initSession(strat);
  for (let i = 0; i < cfg.shooters && !exit; i++) {
    if (bank < minStart) {
      busted = true;
      break;
    }
    const h = new Hand(bank, rng, { rules });
    const v = strategyView(h, rules);
    const st = initShooter(strat, ss);
    while (!h.over) {
      strat.beforeRoll?.(v, st, ss);
      h.roll();
      strat.afterRoll?.(v, st, ss);
      const cur = r2(bank - cfg.bankroll + h.pnl);
      if (cur <= stopAt || cur >= goalAt) {
        exit = cur >= goalAt ? 'goal' : 'stop';
        break;
      }
      if (h.rolls > 500) break;
    }
    for (const b of h.live()) h.takeDown(b);
    bank = h.bankroll;
    handle += h.handle;
    shooters++;
  }
  return { pnl: r2(bank - cfg.bankroll), shooters, handle, busted, exit };
}

/**
 * Roll-by-roll trace of a single session: cumulative REALIZED P&L after each
 * roll (moves only when bets resolve, not when chips go on the felt).
 */
export function runSessionTrace(strat: Strategy, cfg: SessionConfig & { seed: number }): TraceResult {
  const rng = mulberry32(cfg.seed >>> 0);
  let bank = cfg.bankroll,
    base = 0,
    busted = false,
    shooters = 0,
    exit: ExitReason = null;
  const { stopAt, goalAt } = exitBounds(cfg);
  const rules = withDefaults(cfg.rules);
  const minStart = scaledMinStart(strat, rules);
  const points: TracePoint[] = [{ roll: 0, pnl: 0, shooter: 0, dice: null, sevenOut: false }];
  let roll = 0;
  const ss = initSession(strat);
  for (let i = 0; i < cfg.shooters && !exit; i++) {
    if (bank < minStart) {
      busted = true;
      break;
    }
    const h = new Hand(bank, rng, { rules });
    const v = strategyView(h, rules);
    const st = initShooter(strat, ss);
    while (!h.over) {
      strat.beforeRoll?.(v, st, ss);
      h.roll();
      strat.afterRoll?.(v, st, ss);
      roll++;
      const cur = r2(base + h.pnl);
      points.push({ roll, pnl: cur, shooter: i + 1, dice: h.last!.s, sevenOut: h.sevenOut });
      if (cur <= stopAt || cur >= goalAt) {
        exit = cur >= goalAt ? 'goal' : 'stop';
        break;
      }
      if (h.rolls > 500) break;
    }
    for (const b of h.live()) h.takeDown(b);
    bank = h.bankroll;
    base = r2(base + h.pnl);
    shooters++;
  }
  if (exit) points[points.length - 1].exit = exit;
  return { points, pnl: r2(bank - cfg.bankroll), busted, shooters, exit };
}

/**
 * Monte Carlo over `cfg.nSessions` sessions. Each session gets its own dice
 * stream derived from (seed, session index), so every strategy compared under
 * the same seed faces IDENTICAL dice (common random numbers).
 */
export function simulate(strat: Strategy, cfg: SimConfig): SimResult {
  const sessions: number[] = [];
  let tHandle = 0,
    tShooters = 0,
    tPnl = 0,
    nBusted = 0,
    nGoal = 0,
    nStop = 0;
  for (let i = 0; i < cfg.nSessions; i++) {
    const rng = mulberry32(sessionSeed(cfg.seed, i));
    const s = runSession(strat, rng, cfg);
    sessions.push(s.pnl);
    tHandle += s.handle;
    tShooters += s.shooters;
    tPnl += s.pnl;
    if (s.busted) nBusted++;
    if (s.exit === 'goal') nGoal++;
    else if (s.exit === 'stop') nStop++;
  }
  return { sessions, tHandle, tShooters, tPnl: r2(tPnl), nBusted, nGoal, nStop };
}
