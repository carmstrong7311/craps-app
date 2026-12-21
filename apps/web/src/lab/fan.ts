import type { TraceResult } from '@craps/engine';
import type { FanQ } from '../charts/draw';

/** Per-roll quantiles across traces; early-ended sessions carry forward flat (prototype computeFan). */
export function computeFan(traces: readonly TraceResult[]): {
  q: FanQ;
  maxRoll: number;
  medianFinal: number;
} {
  const lens = traces.map((t) => t.points[t.points.length - 1].roll).sort((a, b) => a - b);
  const maxRoll = Math.max(30, lens[Math.min(lens.length - 1, Math.floor(0.95 * (lens.length - 1)))]);
  const q: FanQ = { roll: [], p10: [], p25: [], p50: [], p75: [], p90: [] };
  const vals = new Array<number>(traces.length);
  for (let r = 0; r <= maxRoll; r++) {
    for (let j = 0; j < traces.length; j++) {
      const pts = traces[j].points;
      vals[j] = pts[Math.min(r, pts.length - 1)].pnl;
    }
    const s = vals.slice().sort((a, b) => a - b),
      n = s.length;
    const pick = (p: number) => {
      const i = p * (n - 1),
        lo = Math.floor(i),
        hi = Math.ceil(i);
      return s[lo] + (s[hi] - s[lo]) * (i - lo);
    };
    q.roll.push(r);
    q.p10.push(pick(0.1));
    q.p25.push(pick(0.25));
    q.p50.push(pick(0.5));
    q.p75.push(pick(0.75));
    q.p90.push(pick(0.9));
  }
  const finals = traces.map((t) => t.pnl);
  return {
    q,
    maxRoll,
    medianFinal: finals.slice().sort((a, b) => a - b)[Math.floor((finals.length - 1) / 2)],
  };
}
