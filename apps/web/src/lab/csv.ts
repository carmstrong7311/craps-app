import { describeRules, type Summary, type TableRules } from '@craps/engine';

export interface CsvRun {
  name: string;
  sessions: readonly number[];
  stats: Summary;
}

const esc = (s: unknown) => '"' + String(s).replace(/"/g, '""') + '"';

/** The prototype's CSV export, plus the table rules used. */
export function labCsv(o: {
  seed: number;
  nSessions: number;
  shooters: number;
  buyIn: number;
  stopLoss: number;
  winGoal: number;
  rules: TableRules;
  runs: readonly CsvRun[];
  now?: Date;
}): string {
  const L: string[] = [];
  L.push('Craps Strategy Lab export');
  L.push('Generated,' + (o.now ?? new Date()).toISOString());
  L.push('Seed,' + o.seed);
  L.push('Sessions,' + o.nSessions);
  L.push('Shooters per session,' + o.shooters);
  L.push('Buy-in per session,' + o.buyIn);
  L.push('Stop-loss,' + (o.stopLoss || 'off'));
  L.push('Win goal,' + (o.winGoal || 'off'));
  L.push('Table rules,' + esc(describeRules(o.rules)));
  L.push('');
  L.push('Session,' + o.runs.map((r) => esc(r.name)).join(','));
  for (let i = 0; i < o.nSessions; i++) L.push(i + 1 + ',' + o.runs.map((r) => r.sessions[i]).join(','));
  L.push('');
  L.push('Metric,' + o.runs.map((r) => esc(r.name)).join(','));
  const rows: [string, (s: Summary) => string | number][] = [
    ['Session mean', (s) => s.mean.toFixed(2)],
    ['Session median', (s) => s.median.toFixed(2)],
    ['Session std dev', (s) => s.std.toFixed(2)],
    ['Min session', (s) => s.min],
    ['Max session', (s) => s.max],
    ['P(winning session)', (s) => (s.pWin * 100).toFixed(2) + '%'],
    ['5th percentile', (s) => s.p5.toFixed(2)],
    ['95th percentile', (s) => s.p95.toFixed(2)],
    ['Per-shooter mean', (s) => s.perShooter.toFixed(3)],
    ['House edge (of handle)', (s) => (s.houseEdge * 100).toFixed(3) + '%'],
    ['Busted sessions', (s) => s.nBusted],
    ['Avg handle per session', (s) => (s.handle / o.nSessions).toFixed(0)],
  ];
  for (const [label, f] of rows) L.push(esc(label) + ',' + o.runs.map((r) => f(r.stats)).join(','));
  return L.join('\n');
}
