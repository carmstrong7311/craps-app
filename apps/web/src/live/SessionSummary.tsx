import { describeRules, type TableRules } from '@craps/engine';
import { useCallback, useMemo } from 'react';
import { ChartCanvas } from '../components/ChartCanvas';
import { drawLine, type LineData } from '../charts/draw';
import { applyLabHandoff } from '../lab/labStore';
import { fmt$, fmtSigned, pnlClass, pnlIcon } from '../lib/format';
import { useNav } from '../state/nav';
import { useSettings } from '../state/settings';
import { useLive } from './liveStore';
import { bestSeats, seatSeries, summarizeSeat, type SeatSummary } from './seatStats';

function Signed({ v }: { v: number }) {
  return (
    <span className={pnlClass(v)}>
      <span aria-hidden>{pnlIcon(v)} </span>
      {fmtSigned(v)}
    </span>
  );
}

const pct = (x: number | null) => (x == null ? '—' : (x * 100).toFixed(2) + '%');

/** Send a session's rules, seed and AI strategies to the Strategy Lab. */
export function runInLab(rules: TableRules, seed: number | null, strategyIds: string[]): boolean {
  if (seed == null) return false;
  useSettings.getState().setRules(rules);
  applyLabHandoff({ seed, strategyIds });
  useNav.getState().go('lab');
  return true;
}

/** Per-seat results table for a finished (or replayed) session. */
export function SummaryTable({ rows }: { rows: SeatSummary[] }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="stats" data-testid="summary-table">
        <thead>
          <tr>
            <th>Player</th>
            <th>Final P/L</th>
            <th>Peak</th>
            <th>Max drawdown</th>
            <th>Rolls</th>
            <th>Shooters</th>
            <th>Handle</th>
            <th title="−P/L ÷ handle on these dice">House edge</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.human ? 'lb-human' : ''}>
              <td>
                <span className="seat-dot" style={{ background: r.color }} aria-hidden />
                <span className="lb-name">
                  {r.human ? 'You' : r.name}
                  {r.strategy && r.strategy !== r.name && <span className="lb-strat">{r.strategy}</span>}
                </span>
                {r.status === 'busted' && <span className="badge badge-bust">✕ busted</span>}
                {r.status === 'exited' && (
                  <span className="badge">{r.exit === 'goal' ? '★ hit goal' : '■ stopped'}</span>
                )}
              </td>
              <td className="mono">
                <Signed v={r.pnl} />
              </td>
              <td className="mono">{fmtSigned(r.peak)}</td>
              <td className="mono">{r.maxDrawdown ? '−' + fmt$(r.maxDrawdown) : fmt$(0)}</td>
              <td className="mono">{r.rolls}</td>
              <td className="mono">{r.shooters}</td>
              <td className="mono">{fmt$(r.handle)}</td>
              <td className="mono">{pct(r.edge)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** End-of-session summary. */
export function SessionSummary() {
  const ended = useLive((s) => s.ended);
  const dismiss = useLive((s) => s.dismissSummary);
  const start = useLive((s) => s.start);
  const table = ended?.table;
  const meta = ended?.meta;
  const rows = useMemo(
    () => (table ? table.seats.map((s) => summarizeSeat(s, table)).sort((a, b) => b.pnl - a.pnl) : []),
    [table],
  );
  const lineData: LineData = useMemo(
    () => ({ mode: 'single', series: table ? seatSeries(table) : [] }),
    [table],
  );
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawLine(ctx, W, H, lineData),
    [lineData],
  );
  if (!table || !meta) return null;
  const best = bestSeats(rows);
  const label = (r: SeatSummary) =>
    r.human ? 'You' : r.strategy && r.strategy !== r.name ? `${r.name} (${r.strategy})` : r.name;
  const you = rows.find((r) => r.human);

  return (
    <div className="page" data-testid="session-summary">
      <header style={{ marginBottom: 16 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Session over · {table.rolls} rolls · {table.log[table.log.length - 1]?.shooter ?? 1} shooters ·{' '}
          {meta.seed != null ? `seed ${meta.seed}` : 'manual dice'}
        </div>
        <h1 className="display" style={{ fontSize: 30, fontWeight: 800, margin: 0 }}>
          {you ? (
            <>
              You finished <Signed v={you.pnl} />
            </>
          ) : (
            'Session summary'
          )}
        </h1>
        <p className="faint" style={{ fontSize: 13 }}>
          {describeRules(meta.rules)}
        </p>
      </header>

      {best.length > 0 && rows.length > 1 && (
        <div className="best-callout" data-testid="best-callout">
          <span style={{ fontSize: 24 }} aria-hidden>
            ★
          </span>
          <div>
            <div className="eyebrow">Best on these dice</div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>
              {best.map(label).join(' and ')}
              {best.length > 1 ? ' (tie)' : ''} · <Signed v={best[0].pnl} />
            </div>
          </div>
        </div>
      )}

      <section className="card" style={{ marginBottom: 12 }}>
        <SummaryTable rows={rows} />
      </section>

      <section className="card" style={{ marginBottom: 12 }}>
        <ChartCanvas height={260} draw={draw} label="Cumulative P/L by roll for every player." />
      </section>

      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-primary" onClick={dismiss} data-testid="summary-back">
          Back to the table
        </button>
        <button
          className="btn"
          onClick={() => start({ mode: meta.mode })}
          data-testid="summary-new"
          title="Same AI players, new dice"
        >
          New session, same players
        </button>
        <button
          className="btn"
          disabled={meta.seed == null || !table.aiSeats.length}
          onClick={() =>
            runInLab(
              meta.rules,
              meta.seed,
              table.aiSeats.map((s) => s.strategy!.id),
            )
          }
          data-testid="run-in-lab"
          title={
            meta.seed == null
              ? 'Manual dice have no seed to rerun'
              : !table.aiSeats.length
                ? 'Add AI players to compare strategies in the Lab'
                : 'Rerun these strategies on these dice, then over many sessions'
          }
        >
          Run this in the Lab
        </button>
      </div>
      <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>
        The Lab replays this seed as its single session (same dice) and uses it as the base seed for the
        distribution, so you can see whether tonight&apos;s result was typical or lucky.
      </p>
    </div>
  );
}
