import { pairedDelta, strategyRegistry, type Summary } from '@craps/engine';
import type { ReactNode } from 'react';
import { fmt$ } from '../lib/format';
import { slotLetter, type HistRunResult } from './labStore';

interface Metric {
  label: string;
  f: (s: Summary, n: number) => string;
  cls?: (s: Summary) => string;
}

const sign = (v: number) => (v >= 0 ? 'pnl-pos' : 'pnl-neg');
const METRICS: Metric[] = [
  {
    label: 'Session mean ± SE',
    f: (s, n) => fmt$(s.mean) + ' ± ' + fmt$(s.std / Math.sqrt(n)),
    cls: (s) => sign(s.mean),
  },
  { label: 'Session median', f: (s) => fmt$(s.median), cls: (s) => sign(s.median) },
  { label: 'Session std dev', f: (s) => fmt$(s.std) },
  { label: 'Worst session', f: (s) => fmt$(s.min), cls: () => 'pnl-neg' },
  { label: 'Best session', f: (s) => fmt$(s.max), cls: () => 'pnl-pos' },
  { label: 'P(winning session)', f: (s) => (s.pWin * 100).toFixed(1) + '%' },
  { label: '5th percentile', f: (s) => fmt$(s.p5), cls: (s) => sign(s.p5) },
  { label: '95th percentile', f: (s) => fmt$(s.p95), cls: (s) => sign(s.p95) },
  { label: 'Per-shooter mean', f: (s) => fmt$(s.perShooter, 2), cls: (s) => sign(s.perShooter) },
  { label: 'House edge (of handle)', f: (s) => (s.houseEdge * 100).toFixed(2) + '%' },
  { label: 'Busted sessions', f: (s, n) => s.nBusted.toLocaleString() + ' / ' + n.toLocaleString() },
  { label: 'Avg handle / session', f: (s, n) => fmt$(s.handle / n) },
];

export function StatsTable({
  runs,
  n,
  stopLoss,
  winGoal,
}: {
  runs: HistRunResult[];
  n: number;
  stopLoss: number;
  winGoal: number;
}) {
  if (!runs.length) return <div className="faint">Select at least one strategy.</div>;
  const extra = (label: string, cells: ReactNode[]) => (
    <tr key={label}>
      <td className="muted">{label}</td>
      {cells.map((c, i) => (
        <td key={i} className="mono">
          {c}
        </td>
      ))}
    </tr>
  );
  const A = runs[0];
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="stats" data-testid="stats-table">
          <thead>
            <tr>
              <th className="eyebrow" style={{ fontWeight: 400 }}>
                Metric
              </th>
              {runs.map((r) => (
                <th key={r.id}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span className="dot" style={{ background: r.color }} />
                    {nameOf(r)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map((m) => (
              <tr key={m.label}>
                <td className="muted">{m.label}</td>
                {runs.map((r) => (
                  <td key={r.id} className={'mono ' + (m.cls ? m.cls(r.stats) : '')}>
                    {m.f(r.stats, n)}
                  </td>
                ))}
              </tr>
            ))}
            {winGoal > 0 &&
              extra(
                'Exited at win goal',
                runs.map((r) => r.stats.nGoal.toLocaleString() + ' / ' + n.toLocaleString()),
              )}
            {stopLoss > 0 &&
              extra(
                'Exited at stop-loss',
                runs.map((r) => r.stats.nStop.toLocaleString() + ' / ' + n.toLocaleString()),
              )}
            {runs.length > 1 &&
              (() => {
                const deltas = runs.map((r) =>
                  r === A ? null : pairedDelta(A.sim.sessions, r.sim.sessions),
                );
                return [
                  extra(
                    'Δ mean vs ' + slotLetter(A.slot) + ' (paired)',
                    deltas.map((d, i) =>
                      !d ? (
                        <span key={i} className="faint">
                          baseline
                        </span>
                      ) : (
                        <span
                          key={i}
                          className={d.mean >= 0 ? 'pnl-pos' : 'pnl-neg'}
                          style={{ fontWeight: Math.abs(d.mean) > 2 * d.se ? 700 : 400 }}
                        >
                          {(d.mean >= 0 ? '+' : '') + fmt$(d.mean) + ' ± ' + fmt$(d.se)}
                        </span>
                      ),
                    ),
                  ),
                  extra(
                    'Sessions beating ' + slotLetter(A.slot),
                    deltas.map((d) => (d ? (d.beats * 100).toFixed(1) + '%' : '—')),
                  ),
                ];
              })()}
          </tbody>
        </table>
      </div>
      {runs.length > 1 && (
        <div className="faint" style={{ fontSize: 12, marginTop: 12 }}>
          Δ rows are paired on identical dice (common random numbers) against the first selected strategy; ±
          is one standard error; <b>bold</b> marks |Δ| &gt; 2 SE.
        </div>
      )}
    </>
  );
}

export const nameOf = (r: { id: string }) => strategyRegistry.get(r.id)?.name ?? r.id;
