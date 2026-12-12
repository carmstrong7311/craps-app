import { describeRules, scaledMinStart, scalingNote, STRATEGIES, strategyRegistry } from '@craps/engine';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ChartCanvas } from '../components/ChartCanvas';
import { RulesEditor } from '../components/RulesEditor';
import {
  chartPng,
  drawHistogram,
  drawLine,
  histBinAt,
  lineRollAt,
  type HistRun,
  type LineData,
} from '../charts/draw';
import { fmt$, fmtK, randomSeed } from '../lib/format';
import { saveFile } from '../platform/files';
import { scaledBuyIn, useSettings } from '../state/settings';
import { labCsv } from './csv';
import {
  exitRules,
  NA,
  selectedSlots,
  SLOT_COLORS,
  slotLetter,
  useLab,
  type FanRunResult,
  type HistRunResult,
  type TraceRunResult,
} from './labStore';
import { Methodology } from './Methodology';
import { nameOf, StatsTable } from './StatsTable';
import { labClient } from './workerClient';
import { Banner } from '../platform/ads/Banner';

const SHOOTERS = 10;

function useLabActions() {
  const rules = useSettings((s) => s.rules);
  const latest = useRef({ hist: 0, line: 0 });

  const cfg = useCallback(() => {
    const L = useLab.getState();
    return { bankroll: scaledBuyIn(rules), shooters: SHOOTERS, rules, ...exitRules(L.stopLoss, L.winGoal) };
  }, [rules]);

  const run = useCallback(async () => {
    const L = useLab.getState();
    let n = Math.round(Number(L.nSessions));
    if (!Number.isFinite(n)) n = 100;
    n = Math.max(10, Math.min(20000, n));
    let seed: number;
    const raw = L.seedInput.trim();
    if (raw !== '') seed = parseInt(raw, 10) >>> 0 || 0;
    else seed = L.seedUsed != null ? L.seedUsed : randomSeed();
    const { slots } = selectedSlots(L.slots);
    const c = cfg();
    L.set({ nSessions: n, seedUsed: seed, busy: true });
    const token = ++latest.current.hist;
    const res = await labClient.run({
      kind: 'hist',
      ids: slots.map((s) => s.id),
      seed,
      nSessions: n,
      cfg: c,
    });
    if (token !== latest.current.hist) return;
    if (res.kind !== 'hist') return useLab.getState().set({ busy: false });
    const hist: HistRunResult[] = res.runs.map((r, i) => ({ ...slots[i], sim: r.sim, stats: r.stats }));
    const ex = exitRules(L.stopLoss, L.winGoal);
    const parts = [
      ex.stopLoss ? 'stop −' + fmt$(ex.stopLoss) : '',
      ex.winGoal ? 'goal +' + fmt$(ex.winGoal) : '',
    ].filter(Boolean);
    useLab.getState().set({
      hist,
      busy: false,
      ran: {
        nSessions: n,
        seed,
        buyIn: c.bankroll,
        tableMin: rules.tableMin,
        rulesText: parts.length ? ' · ' + parts.join(' · ') : '',
      },
    });
  }, [cfg, rules]);

  const runLine = useCallback(
    async (newSeed: boolean) => {
      const L = useLab.getState();
      let seed = L.lineSeed;
      if (newSeed || seed == null) seed = randomSeed();
      const { slots } = selectedSlots(L.lineSlots);
      const c = cfg();
      L.set({ lineSeed: seed, lineBusy: true });
      const token = ++latest.current.line;
      if (L.lineMode === 'single') {
        const res = await labClient.run({ kind: 'trace', ids: slots.map((s) => s.id), seed, cfg: c });
        if (token !== latest.current.line || res.kind !== 'trace') return;
        const line: TraceRunResult[] = res.runs.map((r, i) => ({ ...slots[i], tr: r.tr }));
        useLab.getState().set({ line, lineBusy: false });
      } else {
        let fn = Math.round(Number(L.fanN));
        if (!Number.isFinite(fn)) fn = 100;
        fn = Math.max(10, Math.min(200, fn));
        L.set({ fanN: fn });
        const res = await labClient.run({ kind: 'fan', ids: slots.map((s) => s.id), seed, fanN: fn, cfg: c });
        if (token !== latest.current.line || res.kind !== 'fan') return;
        const fan: FanRunResult[] = res.runs.map((r, i) => ({ ...slots[i], traces: r.traces, fan: r.fan }));
        useLab.getState().set({ fan, lineBusy: false });
      }
    },
    [cfg],
  );
  return { run, runLine, rules };
}

export function LabScreen() {
  const L = useLab();
  const { run, runLine, rules } = useLabActions();
  const buyIn = scaledBuyIn(rules);
  const ex = exitRules(L.stopLoss, L.winGoal);
  const histDups = selectedSlots(L.slots).dups;
  const lineDups = selectedSlots(L.lineSlots).dups;

  // Initial run, and re-run whenever the shared table rules change.
  useEffect(() => {
    void run();
    void runLine(false);
  }, [run, runLine]);

  const histRuns: HistRun[] = useMemo(
    () => L.hist.map((r) => ({ name: nameOf(r), color: r.color, sessions: r.sim.sessions })),
    [L.hist],
  );
  const drawHist = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawHistogram(ctx, W, H, histRuns),
    [histRuns],
  );

  const lineData: LineData = useMemo(
    () =>
      L.lineMode === 'single'
        ? {
            mode: 'single',
            series: L.line.map((r) => ({
              name: nameOf(r),
              color: r.color,
              points: r.tr.points,
              end: r.tr.busted ? 'busted' : r.tr.exit ? 'exit' : 'done',
            })),
          }
        : {
            mode: 'fan',
            series: L.fan.map((r) => ({ name: nameOf(r), color: r.color, fan: r.fan, traces: r.traces })),
          },
    [L.lineMode, L.line, L.fan],
  );
  const drawLineCb = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawLine(ctx, W, H, lineData),
    [lineData],
  );

  const exportCsv = () => {
    if (!L.hist.length || !L.ran) return;
    const csv = labCsv({
      seed: L.ran.seed,
      nSessions: L.ran.nSessions,
      shooters: SHOOTERS,
      buyIn: L.ran.buyIn,
      stopLoss: ex.stopLoss,
      winGoal: ex.winGoal,
      rules,
      runs: L.hist.map((r) => ({ name: nameOf(r), sessions: r.sim.sessions, stats: r.stats })),
    });
    void saveFile(`craps-strategy-lab_seed${L.ran.seed}.csv`, new Blob([csv], { type: 'text/csv' }));
  };
  const exportHistPng = async () => {
    if (!L.hist.length || !L.ran) return;
    const blob = await chartPng(
      'Craps Strategy Lab — Session P&L distribution',
      `${L.ran.nSessions.toLocaleString()} sessions × 10 shooters · ${fmt$(L.ran.buyIn)} buy-in · $${L.ran.tableMin} table · seed ${L.ran.seed}${L.ran.rulesText}`,
      histRuns,
      (ctx, W, H) => drawHistogram(ctx, W, H, histRuns),
    );
    await saveFile(`craps-strategy-lab_seed${L.ran.seed}.png`, blob);
  };
  const exportLinePng = async () => {
    const fan = L.lineMode === 'fan';
    const legend = fan
      ? L.fan.map((r) => ({ name: `${nameOf(r)}  median ${signed(r.fan.medianFinal)}`, color: r.color }))
      : L.line.map((r) => ({
          name: `${nameOf(r)}  ${signed(r.tr.pnl)}${r.tr.busted ? ' (busted)' : r.tr.exit ? ` (${r.tr.exit} exit)` : ''}`,
          color: r.color,
        }));
    if (!legend.length) return;
    const blob = await chartPng(
      fan
        ? 'Craps Strategy Lab — Fan chart, roll by roll'
        : 'Craps Strategy Lab — Single session, roll by roll',
      `${fan ? `${L.fanN} sessions · median with 25–75 and 10–90 pct bands` : 'Cumulative realized P&L · 10 shooters'} · ${fmt$(buyIn)} buy-in · $${rules.tableMin} table · seed ${L.lineSeed}`,
      legend,
      (ctx, W, H) => drawLine(ctx, W, H, lineData),
    );
    await saveFile(`${fan ? 'craps-fan_seed' : 'craps-session-trace_seed'}${L.lineSeed}.png`, blob);
  };

  const setSlot = (key: 'slots' | 'lineSlots', i: number, v: string) => {
    const arr = [...L[key]];
    arr[i] = v;
    L.set({ [key]: arr });
    if (key === 'slots') void run();
    else void runLine(false);
  };

  return (
    <div className="page" data-testid="lab-screen">
      <header style={{ marginBottom: 24 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Session Monte Carlo · ${rules.tableMin} Table · {fmt$(buyIn)} Buy-in
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h1 className="display" style={{ fontSize: 34, fontWeight: 800 }}>
            Strategy Lab
          </h1>
          <div className="mono muted" style={{ fontSize: 12, display: 'flex', gap: 12 }}>
            <span>10 shooters / session</span>
            <span className="faint">·</span>
            <span>
              seed{' '}
              <span style={{ color: 'var(--ivory)' }} data-testid="seed-badge">
                {L.seedUsed ?? '—'}
              </span>
            </span>
          </div>
        </div>
      </header>

      <section className="card">
        <div className="grid-slots" style={{ marginBottom: 16 }}>
          {L.slots.map((v, i) => (
            <SlotSelect key={i} i={i} value={v} onChange={(x) => setSlot('slots', i, x)} prefix="slot" />
          ))}
        </div>
        <div className="row">
          <label>
            <span className="eyebrow label">Sessions</span>
            <input
              className="field mono"
              style={{ width: 112 }}
              type="number"
              min={10}
              max={20000}
              step={10}
              value={L.nSessions}
              data-testid="n-sessions"
              onChange={(e) => L.set({ nSessions: Number(e.target.value) })}
              onBlur={() => void run()}
            />
          </label>
          <label>
            <span className="eyebrow label">
              Seed <span style={{ textTransform: 'none', letterSpacing: 0 }}>(blank = random)</span>
            </span>
            <input
              className="field mono"
              style={{ width: 144 }}
              inputMode="numeric"
              placeholder={L.seedUsed != null ? String(L.seedUsed) : 'random'}
              value={L.seedInput}
              data-testid="seed-input"
              onChange={(e) => L.set({ seedInput: e.target.value })}
              onBlur={() => void run()}
            />
          </label>
          <label>
            <span className="eyebrow label">
              Stop-loss $ <span style={{ textTransform: 'none', letterSpacing: 0 }}>(blank = off)</span>
            </span>
            <input
              className="field mono"
              style={{ width: 112 }}
              type="number"
              min={rules.tableMin}
              step={rules.tableMin}
              placeholder="off"
              value={L.stopLoss}
              title="Exit the session when realized P&L reaches this loss. Applies to both charts."
              onChange={(e) => L.set({ stopLoss: e.target.value })}
              onBlur={() => {
                void run();
                void runLine(false);
              }}
            />
          </label>
          <label>
            <span className="eyebrow label">
              Win goal $ <span style={{ textTransform: 'none', letterSpacing: 0 }}>(blank = off)</span>
            </span>
            <input
              className="field mono"
              style={{ width: 112 }}
              type="number"
              min={rules.tableMin}
              step={rules.tableMin}
              placeholder="off"
              value={L.winGoal}
              title="Exit the session when realized P&L reaches this profit. Applies to both charts."
              onChange={(e) => L.set({ winGoal: e.target.value })}
              onBlur={() => {
                void run();
                void runLine(false);
              }}
            />
          </label>
          <button
            className="btn btn-primary"
            onClick={() => void run()}
            data-testid="run-btn"
            disabled={L.busy}
          >
            {L.busy ? 'Running…' : 'Run simulation'}
          </button>
          <button
            className="btn btn-ghost"
            title="New random seed"
            onClick={() => {
              L.set({ seedInput: '', seedUsed: null });
              void run();
            }}
          >
            Re-roll dice
          </button>
          <div className="grow" />
          <button className="btn btn-ghost" onClick={exportCsv} data-testid="csv-btn">
            Export CSV
          </button>
          <button className="btn btn-ghost" onClick={() => void exportHistPng()} data-testid="png-btn">
            Export chart PNG
          </button>
        </div>
        {histDups.length > 0 && (
          <div className="note-gold">
            Duplicate selection ignored: {histDups.map((i) => 'Strategy ' + slotLetter(i)).join(', ')} repeats
            an earlier slot.
          </div>
        )}
        <details style={{ marginTop: 16 }}>
          <summary className="eyebrow">
            <span className="chev">›</span> Table rules (shared with the Live Table)
          </summary>
          <div style={{ marginTop: 12 }}>
            <RulesEditor />
          </div>
        </details>
      </section>

      <section className="card">
        <div
          className="row"
          style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}
        >
          <h2 className="display" style={{ fontSize: 18, fontWeight: 700 }}>
            Session P&amp;L distribution
          </h2>
          <div className="mono muted" style={{ fontSize: 12 }}>
            {L.ran &&
              `${L.ran.nSessions.toLocaleString()} sessions × 10 shooters · ${fmt$(L.ran.buyIn)} buy-in${L.ran.rulesText}`}
          </div>
        </div>
        <Legend
          items={L.hist.map((r) => ({
            color: r.color,
            name: nameOf(r),
            value: `${signed(r.stats.mean)} avg`,
            v: r.stats.mean,
          }))}
        />
        <ChartCanvas
          height={380}
          draw={drawHist}
          label="Histogram of session profit and loss for each selected strategy"
          testId="hist-chart"
          empty={!L.hist.length && !L.busy ? 'Select at least one strategy to run.' : undefined}
          tooltip={(B, mx, _my, W) => {
            if (!B) return null;
            const k = histBinAt(B, mx, W);
            if (k == null) return null;
            return (
              <>
                <div className="muted" style={{ marginBottom: 4 }}>
                  {fmtK(B.start + k * B.w)} to {fmtK(B.start + (k + 1) * B.w)}
                </div>
                {histRuns.map((r, i) => (
                  <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="dot" style={{ background: r.color }} />
                    <span>{B.counts[i][k]}</span>
                    <span className="faint">{r.name}</span>
                  </div>
                ))}
              </>
            );
          }}
        />
      </section>

      <section className="card">
        <div
          className="row"
          style={{ justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}
        >
          <h2 className="display" style={{ fontSize: 18, fontWeight: 700 }}>
            Single session · roll by roll
          </h2>
          <div className="mono muted" style={{ fontSize: 12 }}>
            cumulative realized P&amp;L · session seed{' '}
            <span style={{ color: 'var(--ivory)' }} data-testid="line-seed">
              {L.lineSeed ?? '—'}
            </span>
          </div>
        </div>
        <div className="grid-slots" style={{ margin: '12px 0' }}>
          {L.lineSlots.map((v, i) => (
            <SlotSelect key={i} i={i} value={v} onChange={(x) => setSlot('lineSlots', i, x)} prefix="lslot" />
          ))}
        </div>
        <div className="row" style={{ alignItems: 'center', marginBottom: 12 }}>
          <div className="seg" role="group" aria-label="Chart mode">
            {(['single', 'fan'] as const).map((m) => (
              <button
                key={m}
                aria-pressed={L.lineMode === m}
                onClick={() => {
                  L.set({ lineMode: m });
                  void runLine(false);
                }}
              >
                {m === 'single' ? 'Single session' : 'Fan chart'}
              </button>
            ))}
          </div>
          {L.lineMode === 'fan' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="eyebrow">Sessions</span>
              <input
                className="field mono"
                style={{ width: 80 }}
                type="number"
                min={10}
                max={200}
                step={10}
                value={L.fanN}
                onChange={(e) => L.set({ fanN: Number(e.target.value) })}
                onBlur={() => void runLine(false)}
              />
            </label>
          )}
          <Legend
            items={
              L.lineMode === 'single'
                ? L.line.map((r) => ({
                    color: r.color,
                    name: nameOf(r),
                    value:
                      signed(r.tr.pnl) +
                      (r.tr.exit === 'goal'
                        ? ' · goal exit'
                        : r.tr.exit === 'stop'
                          ? ' · stop exit'
                          : r.tr.busted
                            ? ' · busted'
                            : ''),
                    v: r.tr.pnl,
                  }))
                : L.fan.map((r) => ({
                    color: r.color,
                    name: nameOf(r),
                    value: 'median ' + signed(r.fan.medianFinal),
                    v: r.fan.medianFinal,
                  }))
            }
          />
          <div className="grow" />
          <button className="btn btn-ghost" onClick={() => void runLine(true)} data-testid="line-reroll">
            {L.lineMode === 'fan' ? 'Re-roll sessions' : 'Re-roll session'}
          </button>
          <button className="btn btn-ghost" onClick={() => void exportLinePng()}>
            Export chart PNG
          </button>
        </div>
        {lineDups.length > 0 && (
          <div className="note-gold" style={{ marginBottom: 8 }}>
            Duplicate selection ignored: {lineDups.map((i) => 'Strategy ' + slotLetter(i)).join(', ')} repeats
            an earlier slot.
          </div>
        )}
        <ChartCanvas
          height={340}
          draw={drawLineCb}
          label="Line chart of cumulative realized profit and loss by roll"
          testId="line-chart"
          empty={
            !lineData.series.length && !L.lineBusy ? 'Select at least one strategy to trace.' : undefined
          }
          tooltip={(E, mx, _my, W) => {
            if (!E) return null;
            const roll = lineRollAt(E, mx, W);
            if (roll == null) return null;
            if (lineData.mode === 'single') {
              const ref = E.longest && E.longest[Math.min(roll, E.longest.length - 1)];
              return (
                <>
                  <div className="muted" style={{ marginBottom: 4 }}>
                    Roll {roll}
                    {ref && ref.roll === roll && ref.dice != null ? ' · dice ' + ref.dice : ''}
                    {ref && ref.roll === roll && ref.shooter ? ' · shooter ' + ref.shooter : ''}
                  </div>
                  {L.line.map((r) => {
                    const pts = r.tr.points;
                    const p = pts[Math.min(roll, pts.length - 1)];
                    const ended = roll > pts[pts.length - 1].roll;
                    const tag = ended
                      ? r.tr.exit === 'goal'
                        ? ' (goal exit)'
                        : r.tr.exit === 'stop'
                          ? ' (stop exit)'
                          : r.tr.busted
                            ? ' (busted)'
                            : ' (done)'
                      : '';
                    return (
                      <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="dot" style={{ background: r.color }} />
                        <span className={p.pnl >= 0 ? 'pnl-pos' : 'pnl-neg'}>{signed(p.pnl)}</span>
                        <span className="faint">
                          {nameOf(r)}
                          {tag}
                        </span>
                      </div>
                    );
                  })}
                </>
              );
            }
            return (
              <>
                <div className="muted" style={{ marginBottom: 4 }}>
                  Roll {roll} · median [10th…90th]
                </div>
                {L.fan.map((r) => {
                  const q = r.fan.q,
                    i = Math.min(roll, q.roll.length - 1);
                  return (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="dot" style={{ background: r.color }} />
                      <span className={q.p50[i] >= 0 ? 'pnl-pos' : 'pnl-neg'}>{signed(q.p50[i])}</span>
                      <span className="faint">
                        [{fmtK(q.p10[i])} … {fmtK(q.p90[i])}] {nameOf(r)}
                      </span>
                    </div>
                  );
                })}
              </>
            );
          }}
        />
      </section>

      <section className="card">
        <h2 className="display" style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>
          Summary statistics
        </h2>
        <StatsTable
          runs={L.hist}
          n={L.ran?.nSessions ?? L.nSessions}
          stopLoss={ex.stopLoss}
          winGoal={ex.winGoal}
        />
      </section>

      <section className="card">
        <h2 className="display" style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>
          Strategy assumptions in this run
        </h2>
        <div className="muted" style={{ fontSize: 14 }} data-testid="notes">
          {!L.hist.length && <div className="faint">Select at least one strategy.</div>}
          {L.hist.map((r) => {
            const s = strategyRegistry.require(r.id);
            const sn = scalingNote(rules);
            return (
              <div key={r.id} style={{ marginBottom: 12 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--ivory)',
                    fontWeight: 600,
                    marginBottom: 2,
                  }}
                >
                  <span className="dot" style={{ background: r.color }} />
                  {s.name}
                  <span className="mono faint" style={{ fontSize: 12, fontWeight: 400 }}>
                    min to open a shooter: {fmt$(scaledMinStart(s, rules))}
                  </span>
                </div>
                <p style={{ margin: 0, lineHeight: 1.6 }}>{s.notes}</p>
                {sn && (
                  <p style={{ margin: '4px 0 0', fontSize: 12 }} className="faint">
                    {sn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <Methodology rules={rules} buyIn={buyIn} />
      <Banner placement="lab" />
      <footer className="faint" style={{ fontSize: 12, paddingBottom: 24 }}>
        Simulation for entertainment and education. Every strategy shown has a negative expected value — the
        house edge is the price of the ride. No real money. Chips have no cash value.{' '}
        <span className="sr-only">{describeRules(rules)}</span>
      </footer>
    </div>
  );
}

const signed = (v: number) => (v >= 0 ? '+' : '') + fmt$(v);

function Legend({ items }: { items: { color: string; name: string; value: string; v: number }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', marginBottom: 12, fontSize: 14 }}>
      {items.map((it) => (
        <div key={it.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="dot" style={{ background: it.color }} />
          <span>{it.name}</span>
          <span className={'mono ' + (it.v >= 0 ? 'pnl-pos' : 'pnl-neg')} style={{ fontSize: 12 }}>
            {it.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function SlotSelect({
  i,
  value,
  onChange,
  prefix,
}: {
  i: number;
  value: string;
  onChange: (v: string) => void;
  prefix: string;
}) {
  return (
    <label>
      <span className="eyebrow label">
        <span className="dot" style={{ background: SLOT_COLORS[i] }} />
        Strategy {slotLetter(i)}
      </span>
      <select
        className="field"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={`${prefix}-${i}`}
      >
        <option value={NA}>— N/A —</option>
        {STRATEGIES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
