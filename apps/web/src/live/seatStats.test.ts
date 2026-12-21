import { describe, expect, it } from 'vitest';
import { runSessionTrace, SeededDice, strategyRegistry, Table } from '@craps/engine';
import { bestSeats, seatPoints, seatSeries, sortSeats, summarizeSeat } from './seatStats';

function table(seed: number, ids: string[]) {
  const t = new Table({ dice: new SeededDice(seed) });
  t.addHuman({ id: 'you', name: 'You', color: '#fff', buyIn: 3000 });
  for (const id of ids)
    t.addAI({ name: id, color: '#f00', strategy: strategyRegistry.require(id), buyIn: 3000 });
  return t;
}

describe('seat stats', () => {
  it('live series match the Lab trace on the same seed (what "Run in Lab" shows)', () => {
    const t = table(42, ['iron_cross', 'molly']);
    while (t.shooter <= 3) t.roll();
    for (const seat of t.aiSeats) {
      const tr = runSessionTrace(seat.strategy!, { bankroll: 3000, shooters: 3, seed: 42 });
      const pts = seatPoints(seat, t.log);
      expect(pts.map((p) => p.pnl)).toEqual(tr.points.map((p) => p.pnl));
    }
  });

  it('marks seven-outs and starts at roll 0', () => {
    const t = table(7, []);
    while (t.shooter <= 2) t.roll();
    const [s] = seatSeries(t);
    expect(s.points[0]).toEqual({ roll: 0, pnl: 0 });
    expect(s.points.filter((p) => p.sevenOut)).toHaveLength(2);
    expect(s.emphasis).toBe(true);
  });

  it('summaries and ties', () => {
    const t = table(1, ['pass_only', 'pass_only']);
    for (let i = 0; i < 40; i++) t.roll();
    const rows = t.seats.map((s) => summarizeSeat(s, t));
    expect(rows[1].rolls).toBe(40);
    expect(rows[1].shooters).toBe(t.log[39].shooter);
    expect(bestSeats(rows).map((r) => r.id)).toEqual(
      rows[1].pnl >= 0 ? [rows[1].id, rows[2].id] : [rows[0].id],
    );
    const sorted = sortSeats(t.seats, 'handle', true);
    expect(sorted[0].handle).toBeGreaterThanOrEqual(sorted[sorted.length - 1].handle);
  });
});
