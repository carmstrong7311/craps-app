import { describeRules, type RollRecord, type Table, type TableRules } from '@craps/engine';
import type { TraceSeries } from '../charts/draw';
import type { DiceMode, SessionMeta } from '../live/liveStore';
import { seatPoints, summarizeSeat, type SeatSummary } from '../live/seatStats';

export interface SavedSeat {
  id: string;
  name: string;
  color: string;
  human: boolean;
  strategyId: string | null;
  buyIn: number;
  stopLoss: number;
  winGoal: number;
  joinedAtRoll: number;
  /** Session P/L after each roll since the seat joined. */
  series: number[];
  summary: SeatSummary;
}

/** Everything needed to show, replay, export or rerun a finished session. */
export interface SavedSession {
  v: 1;
  id: string;
  startedAt: number;
  endedAt: number;
  mode: DiceMode;
  /** Seed for seeded sessions; null for manual dice (see `log` for the rolls). */
  seed: number | null;
  rules: TableRules;
  rolls: number;
  shooters: number;
  seats: SavedSeat[];
  /** Full roll log: dice, table state and every seat's result per roll. */
  log: RollRecord[];
}

export function buildRecord(meta: SessionMeta, table: Table, endedAt = Date.now()): SavedSession {
  return {
    v: 1,
    id: meta.id,
    startedAt: meta.startedAt,
    endedAt,
    mode: meta.mode,
    seed: meta.seed,
    rules: { ...meta.rules },
    rolls: table.rolls,
    shooters: table.log.length ? table.log[table.log.length - 1].shooter : 0,
    seats: table.seats.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      human: s.isHuman,
      strategyId: s.strategy?.id ?? null,
      buyIn: s.buyIn,
      stopLoss: s.stopLoss,
      winGoal: s.winGoal,
      joinedAtRoll: s.joinedAtRoll,
      series: [...s.series],
      summary: summarizeSeat(s, table),
    })),
    // RollRecords are plain data; copy so later mutation can't leak in.
    log: table.log.map((r) => ({ ...r, seats: { ...r.seats } })),
  };
}

/** Chart series for a saved session, optionally cut off at roll `upTo`. */
export function savedSeries(rec: SavedSession, upTo = Infinity): TraceSeries[] {
  return rec.seats.map((s) => {
    const n = Math.max(0, Math.min(s.series.length, upTo - s.joinedAtRoll));
    const pts = seatPoints({ joinedAtRoll: s.joinedAtRoll, series: s.series.slice(0, n) }, rec.log);
    const done = n === s.series.length;
    return {
      name: s.human ? `${s.name} (you)` : s.name,
      color: s.color,
      points: s.joinedAtRoll <= upTo ? pts : [],
      end:
        done && s.summary.status === 'busted'
          ? 'busted'
          : done && s.summary.status === 'exited'
            ? 'exit'
            : 'done',
      emphasis: s.human,
    };
  });
}

export const humanSeat = (rec: SavedSession) => rec.seats.find((s) => s.human);

const esc = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

function rollEvent(r: RollRecord): string {
  if (r.sevenOut) return 'seven-out';
  if (r.established) return `point ${r.sum} set`;
  if (r.madePoint) return `point ${r.sum} made`;
  if (r.phaseBefore === 'comeout' && r.sum === 7) return 'come-out 7';
  if (r.phaseBefore === 'comeout' && r.sum === 11) return 'come-out 11';
  if (r.phaseBefore === 'comeout' && [2, 3, 12].includes(r.sum)) return 'craps';
  return '';
}

/** CSV of a saved session: header block, per-seat summary, then the roll log. */
export function sessionCsv(rec: SavedSession): string {
  const L: string[] = [];
  L.push('Craps Lab session export (play money; no cash value)');
  L.push(`Date,${esc(new Date(rec.startedAt).toISOString())}`);
  L.push(`Dice,${rec.mode === 'manual' ? 'manual' : `seeded ${rec.seed}`}`);
  L.push(`Rules,${esc(describeRules(rec.rules))}`);
  L.push(`Rolls,${rec.rolls}`);
  L.push(`Shooters,${rec.shooters}`);
  L.push('');
  L.push('Player,Strategy,Buy-in,Final P/L,Peak,Max drawdown,Rolls,Shooters,Handle,House edge,Status');
  for (const s of rec.seats) {
    const m = s.summary;
    L.push(
      [
        s.human ? 'You' : s.name,
        s.human ? '(you)' : (m.strategy ?? ''),
        s.buyIn,
        m.pnl,
        m.peak,
        m.maxDrawdown,
        m.rolls,
        m.shooters,
        m.handle,
        m.edge == null ? '' : (m.edge * 100).toFixed(2) + '%',
        m.status,
      ]
        .map(esc)
        .join(','),
    );
  }
  L.push('');
  const names = rec.seats.map((s) => (s.human ? 'You' : s.name));
  L.push(
    ['Roll', 'Shooter', 'Die 1', 'Die 2', 'Total', 'Point before', 'Event']
      .concat(names.flatMap((n) => [`${n} roll P/L`, `${n} session P/L`]))
      .map(esc)
      .join(','),
  );
  for (const r of rec.log) {
    const cells: unknown[] = [r.n, r.shooter, r.d1, r.d2, r.sum, r.pointBefore ?? 'off', rollEvent(r)];
    for (const s of rec.seats) {
      const x = r.seats[s.id];
      cells.push(x ? x.roll : '', x ? x.pnl : '');
    }
    L.push(cells.map(esc).join(','));
  }
  return L.join('\n') + '\n';
}

export const sessionFileName = (rec: SavedSession) =>
  `craps-session_${new Date(rec.startedAt).toISOString().slice(0, 10)}_${rec.seed ?? 'manual'}.csv`;
