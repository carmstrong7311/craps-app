// Canvas chart rendering, ported from the prototype's drawChartInto /
// drawLineInto. Pure functions of (ctx, size, data) so they can draw on screen,
// into PNG exports, and into the Live Table's chart.
import { fmtK, hexA, niceNum } from '../lib/format';

const AXIS = '#5F7568';
const RAIL = 'rgba(232,237,228,0.85)';
const MONO11 = '11px ui-monospace,Menlo,monospace';
const MONO10 = '10px ui-monospace,Menlo,monospace';

export const PAD = { l: 58, r: 14, t: 20, b: 34 };

// ---------------------------------------------------------------- histogram

export interface HistRun {
  name: string;
  color: string;
  sessions: readonly number[];
}

export interface Bins {
  start: number;
  w: number;
  nb: number;
  counts: number[][];
  maxC: number;
}

export function computeBins(runs: readonly HistRun[]): Bins {
  let lo = Infinity,
    hi = -Infinity;
  for (const r of runs)
    for (const v of r.sessions) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  if (!isFinite(lo)) {
    lo = -100;
    hi = 100;
  }
  if (lo === hi) {
    lo -= 50;
    hi += 50;
  }
  const w = niceNum((hi - lo) / 26);
  const start = Math.floor(lo / w) * w;
  const nb = Math.max(1, Math.ceil((hi - start) / w + 1e-9));
  const counts = runs.map((r) => {
    const c = new Array<number>(nb).fill(0);
    for (const v of r.sessions) {
      let k = Math.floor((v - start) / w);
      if (k < 0) k = 0;
      if (k >= nb) k = nb - 1;
      c[k]++;
    }
    return c;
  });
  return { start, w, nb, counts, maxC: Math.max(1, ...counts.flat()) };
}

export function drawHistogram(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  runs: readonly HistRun[],
): Bins | null {
  ctx.clearRect(0, 0, W, H);
  if (!runs.length) return null;
  const B = computeBins(runs);
  const padL = PAD.l,
    padR = PAD.r,
    padT = PAD.t,
    padB = PAD.b;
  const pw = W - padL - padR,
    ph = H - padT - padB;
  const x0 = B.start,
    x1 = B.start + B.nb * B.w;
  const X = (v: number) => padL + ((v - x0) / (x1 - x0)) * pw;
  const Y = (c: number) => padT + ph - (c / B.maxC) * ph;

  const zx = Math.max(padL, Math.min(padL + pw, X(0)));
  ctx.fillStyle = 'rgba(228,89,79,0.05)';
  ctx.fillRect(padL, padT, zx - padL, ph);
  ctx.fillStyle = 'rgba(94,200,140,0.05)';
  ctx.fillRect(zx, padT, padL + pw - zx, ph);

  const yStep = niceNum(B.maxC / 4);
  ctx.font = MONO11;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let c = 0; c <= B.maxC + 1e-9; c += yStep) {
    const y = Y(c);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + pw, y);
    ctx.stroke();
    ctx.fillStyle = AXIS;
    ctx.fillText(String(Math.round(c)), padL - 8, y);
  }
  ctx.save();
  ctx.translate(14, padT + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = AXIS;
  ctx.fillText('SESSIONS', 0, 0);
  ctx.restore();

  const xStep = niceNum((x1 - x0) / 7);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let v = Math.ceil(x0 / xStep) * xStep; v <= x1 + 1e-9; v += xStep) {
    ctx.fillStyle = AXIS;
    ctx.fillText(fmtK(v), X(v), padT + ph + 8);
  }

  runs.forEach((r, i) => {
    const c = B.counts[i];
    ctx.fillStyle = hexA(r.color, 0.34);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < B.nb; k++) {
      if (!c[k]) continue;
      const bx = X(x0 + k * B.w),
        bw = X(x0 + (k + 1) * B.w) - bx;
      const by = Y(c[k]),
        bh = padT + ph - by;
      ctx.fillRect(bx + 0.5, by, bw - 1, bh);
      ctx.strokeRect(bx + 0.5, by, bw - 1, bh);
    }
  });

  if (zx > padL && zx < padL + pw) breakEvenV(ctx, zx, padT, ph);

  ctx.strokeStyle = '#2E4638';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT + ph + 0.5);
  ctx.lineTo(padL + pw, padT + ph + 0.5);
  ctx.stroke();
  return B;
}

function breakEvenV(ctx: CanvasRenderingContext2D, zx: number, padT: number, ph: number) {
  ctx.strokeStyle = RAIL;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(zx, padT - 4);
  ctx.lineTo(zx, padT + ph);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = MONO10;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = RAIL;
  ctx.fillText('BREAK-EVEN', zx + 5, padT + 2);
}

/** Bin index under x (css px), or null. */
export function histBinAt(B: Bins, mx: number, W: number): number | null {
  const pw = W - PAD.l - PAD.r;
  if (mx < PAD.l || mx > PAD.l + pw) return null;
  const v = B.start + ((mx - PAD.l) / pw) * (B.nb * B.w);
  const k = Math.floor((v - B.start) / B.w);
  return k < 0 || k >= B.nb ? null : k;
}

// ---------------------------------------------------------------- line chart

export interface TracePt {
  roll: number;
  pnl: number;
  shooter?: number;
  dice?: number | null;
  sevenOut?: boolean;
}

export type TraceEnd = 'busted' | 'exit' | 'done';

export interface TraceSeries {
  name: string;
  color: string;
  points: readonly TracePt[];
  end: TraceEnd;
  /** Draw thicker (the human seat at the Live Table). */
  emphasis?: boolean;
}

export interface FanQ {
  roll: number[];
  p10: number[];
  p25: number[];
  p50: number[];
  p75: number[];
  p90: number[];
}

export interface FanSeries {
  name: string;
  color: string;
  fan: { q: FanQ; maxRoll: number; medianFinal: number };
  traces: { points: readonly TracePt[] }[];
}

export type LineData =
  | { mode: 'single'; series: readonly TraceSeries[]; minRolls?: number }
  | { mode: 'fan'; series: readonly FanSeries[] };

export interface LineExtents {
  maxRoll: number;
  lo: number;
  hi: number;
  longest: readonly TracePt[] | null;
}

export function lineExtents(d: LineData): LineExtents {
  let maxRoll = 0,
    lo = 0,
    hi = 0;
  let longest: readonly TracePt[] | null = null;
  if (d.mode === 'single') {
    for (const r of d.series) {
      const pts = r.points;
      if (!pts.length) continue;
      if (pts[pts.length - 1].roll > maxRoll || !longest) {
        maxRoll = Math.max(maxRoll, pts[pts.length - 1].roll);
        longest = pts;
      }
      for (const p of pts) {
        if (p.pnl < lo) lo = p.pnl;
        if (p.pnl > hi) hi = p.pnl;
      }
    }
    if (d.minRolls && maxRoll < d.minRolls) maxRoll = d.minRolls;
  } else {
    for (const r of d.series) {
      if (r.fan.maxRoll > maxRoll) maxRoll = r.fan.maxRoll;
      for (const v of r.fan.q.p10) if (v < lo) lo = v;
      for (const v of r.fan.q.p90) if (v > hi) hi = v;
      if (d.series.length === 1)
        for (const t of r.traces)
          for (const p of t.points) {
            if (p.pnl < lo) lo = p.pnl;
            if (p.pnl > hi) hi = p.pnl;
          }
    }
  }
  if (maxRoll === 0) maxRoll = 1;
  const pad = Math.max(25, (hi - lo) * 0.08);
  return { maxRoll, lo: lo - pad, hi: hi + pad, longest };
}

export function drawLine(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  d: LineData,
): LineExtents | null {
  ctx.clearRect(0, 0, W, H);
  if (!d.series.length) return null;
  const E = lineExtents(d);
  const pw = W - PAD.l - PAD.r,
    ph = H - PAD.t - PAD.b;
  const X = (r: number) => PAD.l + (r / E.maxRoll) * pw;
  const Y = (v: number) => PAD.t + ph - ((v - E.lo) / (E.hi - E.lo)) * ph;

  const zy = Math.max(PAD.t, Math.min(PAD.t + ph, Y(0)));
  ctx.fillStyle = 'rgba(94,200,140,0.05)';
  ctx.fillRect(PAD.l, PAD.t, pw, zy - PAD.t);
  ctx.fillStyle = 'rgba(228,89,79,0.05)';
  ctx.fillRect(PAD.l, zy, pw, PAD.t + ph - zy);

  // shooter boundaries (7-outs) from the longest trace: identical dice across series
  ctx.font = MONO10;
  if (d.mode === 'single' && E.longest) {
    let shooterStart = 0;
    for (const p of E.longest) {
      if (p.sevenOut) {
        const x = X(p.roll);
        ctx.strokeStyle = 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(x, PAD.t);
        ctx.lineTo(x, PAD.t + ph);
        ctx.stroke();
        ctx.setLineDash([]);
        // seven-out tick on the x-axis
        ctx.fillStyle = 'rgba(228,89,79,0.8)';
        ctx.fillRect(x - 1, PAD.t + ph - 4, 2, 6);
        const mid = X((shooterStart + p.roll) / 2);
        ctx.fillStyle = '#3E534699';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        if (p.shooter) ctx.fillText(String(p.shooter), mid, PAD.t + 2);
        shooterStart = p.roll;
      }
    }
  }

  const yStep = niceNum((E.hi - E.lo) / 5);
  ctx.font = MONO11;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = Math.ceil(E.lo / yStep) * yStep; v <= E.hi + 1e-9; v += yStep) {
    const y = Y(v);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(PAD.l + pw, y);
    ctx.stroke();
    ctx.fillStyle = AXIS;
    ctx.fillText(fmtK(v), PAD.l - 8, y);
  }
  const xStep = Math.max(1, niceNum(E.maxRoll / 8));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let r = 0; r <= E.maxRoll + 1e-9; r += xStep) {
    ctx.fillStyle = AXIS;
    ctx.fillText(String(Math.round(r)), X(r), PAD.t + ph + 8);
  }
  ctx.fillStyle = AXIS;
  ctx.textAlign = 'center';
  ctx.fillText('ROLL', PAD.l + pw / 2, PAD.t + ph + 22);

  if (zy > PAD.t && zy < PAD.t + ph) {
    ctx.strokeStyle = RAIL;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(PAD.l, zy);
    ctx.lineTo(PAD.l + pw, zy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = MONO10;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = RAIL;
    ctx.fillText('BREAK-EVEN', PAD.l + 4, zy - 3);
  }

  if (d.mode === 'single') {
    // emphasised series last so it sits on top
    const ordered = [...d.series].sort((a, b) => Number(!!a.emphasis) - Number(!!b.emphasis));
    for (const r of ordered) {
      const pts = r.points;
      if (!pts.length) continue;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.emphasis ? 3 : 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(X(pts[0].roll), Y(pts[0].pnl));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(X(pts[i].roll), Y(pts[i - 1].pnl));
        ctx.lineTo(X(pts[i].roll), Y(pts[i].pnl));
      }
      ctx.stroke();
      const lastP = pts[pts.length - 1];
      const bx = X(lastP.roll),
        by = Y(lastP.pnl);
      if (r.end === 'busted') {
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx - 4, by - 4);
        ctx.lineTo(bx + 4, by + 4);
        ctx.moveTo(bx + 4, by - 4);
        ctx.lineTo(bx - 4, by + 4);
        ctx.stroke();
      } else if (r.end === 'exit') {
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(bx, by - 5);
        ctx.lineTo(bx + 5, by);
        ctx.lineTo(bx, by + 5);
        ctx.lineTo(bx - 5, by);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    if (d.series.length === 1) {
      const r = d.series[0];
      ctx.strokeStyle = hexA(r.color, 0.07);
      ctx.lineWidth = 1;
      for (const t of r.traces) {
        const pts = t.points;
        ctx.beginPath();
        ctx.moveTo(X(0), Y(0));
        for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i].roll), Y(pts[i].pnl));
        ctx.stroke();
      }
    }
    const band = (r: FanSeries, loA: number[], hiA: number[], alpha: number) => {
      const q = r.fan.q;
      ctx.fillStyle = hexA(r.color, alpha);
      ctx.beginPath();
      ctx.moveTo(X(q.roll[0]), Y(loA[0]));
      for (let i = 1; i < q.roll.length; i++) ctx.lineTo(X(q.roll[i]), Y(loA[i]));
      for (let i = q.roll.length - 1; i >= 0; i--) ctx.lineTo(X(q.roll[i]), Y(hiA[i]));
      ctx.closePath();
      ctx.fill();
    };
    for (const r of d.series) {
      band(r, r.fan.q.p10, r.fan.q.p90, 0.1);
      band(r, r.fan.q.p25, r.fan.q.p75, 0.16);
    }
    for (const r of d.series) {
      const q = r.fan.q;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(X(q.roll[0]), Y(q.p50[0]));
      for (let i = 1; i < q.roll.length; i++) ctx.lineTo(X(q.roll[i]), Y(q.p50[i]));
      ctx.stroke();
    }
  }

  ctx.strokeStyle = '#2E4638';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD.l, PAD.t + ph + 0.5);
  ctx.lineTo(PAD.l + pw, PAD.t + ph + 0.5);
  ctx.stroke();
  return E;
}

/** Roll index under x (css px), or null. */
export function lineRollAt(E: LineExtents, mx: number, W: number): number | null {
  const pw = W - PAD.l - PAD.r;
  if (mx < PAD.l || mx > PAD.l + pw) return null;
  return Math.round(((mx - PAD.l) / pw) * E.maxRoll);
}

// ---------------------------------------------------------------- PNG export

export interface ExportLegend {
  name: string;
  color: string;
}

/** Render a titled chart to a PNG blob (1500x860 @2x), as the prototype did. */
export function chartPng(
  title: string,
  sub: string,
  legend: readonly ExportLegend[],
  draw: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
): Promise<Blob> {
  const W = 1500,
    H = 860,
    dpr = 2;
  const cv = document.createElement('canvas');
  cv.width = W * dpr;
  cv.height = H * dpr;
  const ctx = cv.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#0A120E';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#E8EDE4';
  ctx.font = '700 26px ui-sans-serif,system-ui';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title, 36, 30);
  ctx.font = '13px ui-monospace,Menlo,monospace';
  ctx.fillStyle = '#93A89A';
  ctx.fillText(sub, 36, 66);
  let lx = 36;
  ctx.font = '14px ui-sans-serif,system-ui';
  for (const r of legend) {
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(lx + 5, 101, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E8EDE4';
    ctx.fillText(r.name, lx + 16, 94);
    lx += 16 + ctx.measureText(r.name).width + 26;
  }
  ctx.save();
  ctx.translate(36, 126);
  draw(ctx, W - 72, H - 162);
  ctx.restore();
  ctx.font = '12px ui-sans-serif,system-ui';
  ctx.fillStyle = '#5F7568';
  ctx.fillText('Play money · for entertainment and education only', 36, H - 28);
  return new Promise((res, rej) =>
    cv.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'),
  );
}

// ---------------------------------------------------------------- sparkline

/** Tiny P/L lines for list rows: no axes, a break-even rule, human on top. */
export function drawMini(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  series: readonly TraceSeries[],
) {
  ctx.clearRect(0, 0, W, H);
  let maxRoll = 1,
    lo = 0,
    hi = 0;
  for (const s of series)
    for (const p of s.points) {
      if (p.roll > maxRoll) maxRoll = p.roll;
      if (p.pnl < lo) lo = p.pnl;
      if (p.pnl > hi) hi = p.pnl;
    }
  if (hi === lo) hi = lo + 1;
  const pad = 3;
  const X = (r: number) => pad + (r / maxRoll) * (W - 2 * pad);
  const Y = (v: number) => pad + (H - 2 * pad) * (1 - (v - lo) / (hi - lo));
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(0, Y(0));
  ctx.lineTo(W, Y(0));
  ctx.stroke();
  ctx.setLineDash([]);
  const ordered = [...series].sort((a, b) => Number(!!a.emphasis) - Number(!!b.emphasis));
  for (const s of ordered) {
    if (!s.points.length) continue;
    ctx.strokeStyle = s.emphasis ? s.color : hexA(s.color, 0.7);
    ctx.lineWidth = s.emphasis ? 2 : 1;
    ctx.beginPath();
    s.points.forEach((p, i) => (i ? ctx.lineTo(X(p.roll), Y(p.pnl)) : ctx.moveTo(X(p.roll), Y(p.pnl))));
    ctx.stroke();
  }
}
