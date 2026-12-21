import { r2, type RollRecord, type Seat, type Table } from '@craps/engine';
import type { TracePt, TraceSeries } from '../charts/draw';

/** Cumulative P/L points for a seat, aligned to table roll numbers (starts at 0). */
export function seatPoints(
  seat: Pick<Seat, 'joinedAtRoll' | 'series'>,
  log: readonly Pick<RollRecord, 'shooter' | 'sum' | 'sevenOut'>[],
): TracePt[] {
  const pts: TracePt[] = [{ roll: seat.joinedAtRoll, pnl: 0 }];
  seat.series.forEach((pnl, i) => {
    const rec = log[seat.joinedAtRoll + i];
    pts.push({
      roll: seat.joinedAtRoll + i + 1,
      pnl,
      shooter: rec?.shooter,
      dice: rec?.sum ?? null,
      sevenOut: rec?.sevenOut,
    });
  });
  return pts;
}

export function seatSeries(table: Table): TraceSeries[] {
  return table.seats.map((s) => ({
    name: s.isHuman ? `${s.name} (you)` : s.name,
    color: s.color,
    points: seatPoints(s, table.log),
    end: s.status === 'busted' ? 'busted' : s.status === 'exited' ? 'exit' : 'done',
    emphasis: s.isHuman,
  }));
}

export interface SeatSummary {
  id: string;
  name: string;
  color: string;
  human: boolean;
  strategy: string | null;
  pnl: number;
  peak: number;
  maxDrawdown: number;
  rolls: number;
  shooters: number;
  handle: number;
  /** Empirical house edge: −P/L ÷ handle (null with no handle). */
  edge: number | null;
  status: Seat['status'];
  exit: Seat['exit'];
  rebuys: number;
  buyIn: number;
}

export function summarizeSeat(seat: Seat, table: Table): SeatSummary {
  const rolls = seat.series.length;
  const first = table.log[seat.joinedAtRoll];
  const lastRec = table.log[seat.joinedAtRoll + rolls - 1];
  const shooters = first && lastRec ? lastRec.shooter - first.shooter + 1 : 0;
  const handle = r2(seat.handle);
  return {
    id: seat.id,
    name: seat.name,
    color: seat.color,
    human: seat.isHuman,
    strategy: seat.strategy?.name ?? null,
    pnl: seat.pnl,
    peak: seat.peak,
    maxDrawdown: seat.maxDrawdown,
    rolls,
    shooters,
    handle,
    edge: handle > 0 ? -seat.pnl / handle : null,
    status: seat.status,
    exit: seat.exit,
    rebuys: seat.rebuys,
    buyIn: seat.buyIn,
  };
}

/** The seat(s) that did best on these dice: highest P/L, all tied seats. */
export function bestSeats(rows: readonly SeatSummary[]): SeatSummary[] {
  const played = rows.filter((r) => r.rolls > 0);
  if (!played.length) return [];
  const top = Math.max(...played.map((r) => r.pnl));
  return played.filter((r) => r.pnl === top);
}

export type SortKey = 'name' | 'bankroll' | 'pnl' | 'roll' | 'atRisk' | 'handle';

export function sortSeats(seats: readonly Seat[], key: SortKey, desc: boolean): Seat[] {
  const val = (s: Seat): number | string =>
    key === 'name'
      ? s.name.toLowerCase()
      : key === 'bankroll'
        ? s.bankroll + s.atRisk
        : key === 'pnl'
          ? s.pnl
          : key === 'roll'
            ? s.rollPnl
            : key === 'atRisk'
              ? s.atRisk
              : s.handle;
  return [...seats].sort((a, b) => {
    const x = val(a),
      y = val(b);
    const c = x < y ? -1 : x > y ? 1 : 0;
    return desc ? -c : c;
  });
}
