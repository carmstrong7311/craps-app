import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { SeededDice, strategyRegistry, Table, DEFAULT_RULES } from '@craps/engine';
import { idbStorage, memoryStorage } from '../platform/storage';
import { buildRecord, savedSeries, sessionCsv } from './record';
import type { SessionMeta } from '../live/liveStore';

function played(seed = 9, rolls = 30) {
  const table = new Table({ dice: new SeededDice(seed) });
  const you = table.addHuman({ id: 'you', name: 'You', color: '#fff', buyIn: 3000 });
  table.addAI({ name: 'Molly', color: '#f00', strategy: strategyRegistry.require('molly'), buyIn: 3000 });
  you.hand.placeBet('pass', 25);
  for (let i = 0; i < rolls; i++) table.roll();
  const meta: SessionMeta = {
    id: 'abc',
    startedAt: Date.UTC(2026, 11, 12),
    mode: 'seeded',
    seed,
    rules: { ...DEFAULT_RULES },
    humanBuyIn: 3000,
  };
  return { table, meta, rec: buildRecord(meta, table, meta.startedAt + 60_000) };
}

describe('saved sessions', () => {
  it('captures rules, seats, series and the full roll log', () => {
    const { table, rec } = played();
    expect(rec.rolls).toBe(30);
    expect(rec.log).toHaveLength(30);
    expect(rec.seats.map((s) => s.name)).toEqual(['You', 'Molly']);
    expect(rec.seats[1].strategyId).toBe('molly');
    expect(rec.seats[1].series).toEqual(table.aiSeats[0].series);
    expect(rec.seats[1].summary.pnl).toBe(table.aiSeats[0].pnl);
  });

  it('replay series stop at the replay position', () => {
    const { rec } = played();
    const at10 = savedSeries(rec, 10);
    expect(at10[0].points.at(-1)!.roll).toBe(10);
    expect(savedSeries(rec)[1].points).toHaveLength(31);
  });

  it('exports CSV with a summary and one line per roll', () => {
    const { rec } = played();
    const csv = sessionCsv(rec).trim().split('\n');
    expect(csv[0]).toContain('play money');
    expect(csv).toContain('Dice,seeded 9');
    const header = csv.findIndex((l) => l.startsWith('Roll,'));
    expect(csv[header]).toContain('Molly session P/L');
    expect(csv.length - header - 1).toBe(30);
  });

  for (const [name, make] of [
    ['IndexedDB', () => idbStorage('test-' + Math.random())],
    ['memory', memoryStorage],
  ] as const)
    it(`${name} storage round-trips items and sessions`, async () => {
      const st = make();
      await st.setItem('wallet', 1234);
      expect(await st.getItem('wallet')).toBe(1234);
      const a = played(1, 5).rec;
      const b = { ...played(2, 5).rec, id: 'later', startedAt: a.startedAt + 1000 };
      await st.putSession(a);
      await st.putSession(b);
      expect((await st.listSessions()).map((s) => s.id)).toEqual(['later', 'abc']);
      expect((await st.getSession('abc'))!.log).toHaveLength(5);
      await st.deleteSession('later');
      expect(await st.listSessions()).toHaveLength(1);
      await st.clearSessions();
      expect(await st.listSessions()).toHaveLength(0);
    });
});
