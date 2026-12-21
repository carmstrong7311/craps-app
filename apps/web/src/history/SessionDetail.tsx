import { describeRules, type RollRecord } from '@craps/engine';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChartCanvas } from '../components/ChartCanvas';
import { drawLine, type LineData } from '../charts/draw';
import { fmt$, fmtDate, fmtSigned, pnlClass, pnlIcon } from '../lib/format';
import { DicePair } from '../live/Dice';
import { describeRoll } from '../live/describe';
import { bestSeats } from '../live/seatStats';
import { runInLab, SummaryTable } from '../live/SessionSummary';
import { saveFile } from '../platform/files';
import { useHistory } from '../state/persist';
import { savedSeries, sessionCsv, sessionFileName, type SavedSession } from './record';

/** Puck after roll `r` (null = OFF). */
export function pointAfter(r: RollRecord | undefined): number | null {
  if (!r) return null;
  if (r.sevenOut || r.madePoint) return null;
  if (r.established) return r.sum;
  return r.pointBefore;
}

function Signed({ v }: { v: number }) {
  return (
    <span className={pnlClass(v)}>
      <span aria-hidden>{pnlIcon(v)} </span>
      {fmtSigned(v)}
    </span>
  );
}

/** A saved session: summary, roll-by-roll replay, CSV export and Lab rerun. */
export function SessionDetail({ rec, onBack }: { rec: SavedSession; onBack(): void }) {
  const remove = useHistory((s) => s.remove);
  const [k, setK] = useState(rec.rolls);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (k >= rec.rolls) return setPlaying(false);
    const t = setTimeout(() => setK((x) => Math.min(rec.rolls, x + 1)), 450);
    return () => clearTimeout(t);
  }, [playing, k, rec.rolls]);

  const lineData: LineData = useMemo(
    () => ({ mode: 'single', series: savedSeries(rec, k), minRolls: rec.rolls }),
    [rec, k],
  );
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawLine(ctx, W, H, lineData),
    [lineData],
  );

  const rows = useMemo(() => rec.seats.map((s) => s.summary).sort((a, b) => b.pnl - a.pnl), [rec]);
  const best = bestSeats(rows);
  const cur = k > 0 ? rec.log[k - 1] : undefined;
  const point = pointAfter(cur);
  const aiIds = rec.seats.filter((s) => !s.human && s.strategyId).map((s) => s.strategyId!);

  const atK = rec.seats
    .map((s) => {
      const x = cur?.seats[s.id];
      return { s, pnl: x?.pnl ?? 0, roll: x?.roll ?? 0, status: x?.status };
    })
    .sort((a, b) => b.pnl - a.pnl);

  return (
    <div className="page" data-testid="session-detail">
      <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginBottom: 12 }}>
        ← History
      </button>
      <header style={{ marginBottom: 12 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          {fmtDate(rec.startedAt)} · {rec.rolls} rolls · {rec.shooters} shooters ·{' '}
          {rec.seed != null ? `seed ${rec.seed}` : 'manual dice'}
        </div>
        <p className="faint" style={{ fontSize: 13, margin: 0 }}>
          {describeRules(rec.rules)}
        </p>
      </header>

      {best.length > 0 && rows.length > 1 && (
        <div className="best-callout">
          <span style={{ fontSize: 24 }} aria-hidden>
            ★
          </span>
          <div>
            <div className="eyebrow">Best on these dice</div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>
              {best.map((r) => (r.human ? 'You' : r.name)).join(' and ')}
              {best.length > 1 ? ' (tie)' : ''} · <Signed v={best[0].pnl} />
            </div>
          </div>
        </div>
      )}

      <section className="card" style={{ marginBottom: 12 }}>
        <SummaryTable rows={rows} />
      </section>

      <section className="card replay" style={{ marginBottom: 12 }} aria-label="Replay">
        <div className="side-head">
          <h2 className="display">Replay</h2>
          <span className="mono faint" data-testid="replay-pos">
            Roll {k} / {rec.rolls}
          </span>
        </div>
        <div className="replay-now">
          {cur ? (
            <>
              <DicePair d1={cur.d1} d2={cur.d2} rolling={false} size={30} />
              <span className="display" style={{ fontWeight: 700 }}>
                {describeRoll(cur)}
              </span>
            </>
          ) : (
            <span className="muted">Before the first roll</span>
          )}
          <span className="badge" style={{ marginLeft: 'auto' }}>
            {point ? `ON · ${point}` : 'OFF'}
          </span>
          {cur && <span className="mono faint">shooter #{cur.shooter}</span>}
        </div>
        <div className="replay-ctl">
          <button className="btn btn-ghost btn-sm" aria-label="First roll" onClick={() => setK(0)}>
            ⏮
          </button>
          <button
            className="btn btn-ghost btn-sm"
            aria-label="Previous roll"
            onClick={() => setK((x) => Math.max(0, x - 1))}
            data-testid="replay-prev"
          >
            ◀
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              if (k >= rec.rolls) setK(0);
              setPlaying((p) => !p);
            }}
            data-testid="replay-play"
          >
            {playing ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button
            className="btn btn-ghost btn-sm"
            aria-label="Next roll"
            onClick={() => setK((x) => Math.min(rec.rolls, x + 1))}
            data-testid="replay-next"
          >
            ▶
          </button>
          <button className="btn btn-ghost btn-sm" aria-label="Last roll" onClick={() => setK(rec.rolls)}>
            ⏭
          </button>
          <input
            type="range"
            min={0}
            max={rec.rolls}
            value={k}
            onChange={(e) => {
              setPlaying(false);
              setK(Number(e.target.value));
            }}
            aria-label="Replay position"
            style={{ flex: 1 }}
          />
        </div>
        <ChartCanvas height={240} draw={draw} label={`P/L by roll up to roll ${k}`} />
        <div className="lb-scroll">
          <table className="stats lb" data-testid="replay-board">
            <thead>
              <tr>
                <th>Player</th>
                <th>Session</th>
                <th>This roll</th>
              </tr>
            </thead>
            <tbody>
              {atK.map(({ s, pnl, roll, status }) => (
                <tr
                  key={s.id}
                  className={s.human ? 'lb-human' : status && status !== 'active' ? 'lb-out' : ''}
                >
                  <td>
                    <span className="seat-dot" style={{ background: s.color }} aria-hidden />
                    {s.human ? 'You' : s.name}
                    {status === 'busted' && <span className="badge badge-bust">✕ busted</span>}
                    {status === 'exited' && <span className="badge">■ out</span>}
                  </td>
                  <td className="mono">
                    <Signed v={pnl} />
                  </td>
                  <td className="mono">{roll ? <Signed v={roll} /> : <span className="faint">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="row" style={{ gap: 8 }}>
        <button
          className="btn btn-primary"
          onClick={() =>
            void saveFile(sessionFileName(rec), new Blob([sessionCsv(rec)], { type: 'text/csv' }))
          }
          data-testid="session-csv"
        >
          Export CSV
        </button>
        <button
          className="btn"
          disabled={rec.seed == null || !aiIds.length}
          onClick={() => runInLab(rec.rules, rec.seed, aiIds)}
          title={rec.seed == null ? 'Manual dice have no seed to rerun' : 'Rerun these strategies in the Lab'}
        >
          Run this in the Lab
        </button>
        <div className="grow" />
        <button
          className="btn btn-ghost"
          onClick={async () => {
            if (!confirm('Delete this session from this device?')) return;
            await remove(rec.id);
            onBack();
          }}
          data-testid="session-delete"
        >
          Delete
        </button>
      </div>
      <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>
        Play money: P/L figures are for comparison only. Your buy-in was{' '}
        {fmt$(rec.seats.find((s) => s.human)?.buyIn ?? 0)}.
      </p>
    </div>
  );
}
