import type { SimResult } from './session';

/** Linear-interpolated percentile of an ascending-sorted array. */
export function percentile(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (!n) return NaN;
  const idx = (p / 100) * (n - 1),
    lo = Math.floor(idx),
    hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface Summary {
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  pWin: number;
  p5: number;
  p95: number;
  perShooter: number;
  houseEdge: number;
  nBusted: number;
  handle: number;
  nGoal: number;
  nStop: number;
}

export function summarize(sim: SimResult): Summary {
  const x = sim.sessions.slice().sort((a, b) => a - b),
    n = x.length;
  const mean = x.reduce((a, b) => a + b, 0) / n;
  const median = percentile(x, 50);
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (n - 1));
  return {
    mean,
    median,
    std: sd,
    min: x[0],
    max: x[n - 1],
    pWin: x.filter((v) => v > 0).length / n,
    p5: percentile(x, 5),
    p95: percentile(x, 95),
    perShooter: sim.tShooters ? sim.tPnl / sim.tShooters : 0,
    houseEdge: sim.tHandle ? -sim.tPnl / sim.tHandle : 0,
    nBusted: sim.nBusted,
    handle: sim.tHandle,
    nGoal: sim.nGoal || 0,
    nStop: sim.nStop || 0,
  };
}

/** Paired difference of B − A on common random numbers (Δ rows in the Lab). */
export function pairedDelta(
  a: readonly number[],
  b: readonly number[],
): { mean: number; se: number; beats: number } {
  const n = Math.min(a.length, b.length);
  let sum = 0,
    sum2 = 0,
    beats = 0;
  for (let i = 0; i < n; i++) {
    const d = b[i] - a[i];
    sum += d;
    sum2 += d * d;
    if (d > 0) beats++;
  }
  const dm = sum / n;
  const sd = Math.sqrt(Math.max(0, (sum2 - n * dm * dm) / (n - 1)));
  return { mean: dm, se: sd / Math.sqrt(n), beats: beats / n };
}
