import { Table, type Seat } from '@craps/engine';
import { useCallback, useMemo, useState } from 'react';
import { ChartCanvas } from '../components/ChartCanvas';
import { drawLine, lineRollAt, type LineData, type LineExtents } from '../charts/draw';
import { toast } from '../components/Toasts';
import { fmt$, fmtMoney, fmtSigned, pnlClass, pnlIcon } from '../lib/format';
import { scaledBuyIn, useSettings } from '../state/settings';
import { AddPlayerSheet } from './AddPlayerSheet';
import { useLive } from './liveStore';
import { seatSeries, sortSeats, type SortKey } from './seatStats';

const COLS: { key: SortKey; label: string; title: string }[] = [
  { key: 'name', label: 'Player', title: 'Player' },
  { key: 'bankroll', label: 'Stack', title: 'Chips in the rack plus chips on the felt' },
  { key: 'pnl', label: 'Session', title: 'Session P/L (realized)' },
  { key: 'roll', label: 'Roll', title: 'P/L on the last roll' },
  { key: 'atRisk', label: 'At risk', title: 'Chips on the felt' },
  { key: 'handle', label: 'Handle', title: 'Total wagered on resolved bets' },
];

function Signed({ v }: { v: number }) {
  return (
    <span className={pnlClass(v)}>
      <span aria-hidden>{pnlIcon(v)} </span>
      {fmtSigned(v)}
    </span>
  );
}

function StatusBadge({ seat }: { seat: Seat }) {
  if (seat.status === 'busted')
    return (
      <span className="badge badge-bust" title="Can't fund its strategy: P/L frozen">
        ✕ busted
      </span>
    );
  if (seat.status === 'exited')
    return (
      <span className="badge" title="Left at its stop-loss / win goal">
        {seat.exit === 'goal' ? '★ hit goal' : '■ stopped'}
      </span>
    );
  return null;
}

/** Leaderboard, live P/L chart and AI player management. */
export function SidePanel() {
  const table = useLive((s) => s.table);
  const v = useLive((s) => s.v);
  const addAI = useLive((s) => s.addAI);
  const removeSeat = useLive((s) => s.removeSeat);
  const rebuy = useLive((s) => s.rebuy);
  const showAiChips = useSettings((s) => s.showAiChips);
  const setSettings = useSettings((s) => s.set);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'pnl', desc: true });
  const [adding, setAdding] = useState(false);

  const series = useMemo(() => (table ? seatSeries(table) : []), [table, v]);
  const lineData: LineData = useMemo(() => ({ mode: 'single', series, minRolls: 20 }), [series]);
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawLine(ctx, W, H, lineData),
    [lineData],
  );
  if (!table) return null;

  const seats = sortSeats(table.seats, sort.key, sort.desc);
  const full = table.aiSeats.length >= Table.MAX_AI_SEATS;
  const flash = table.rolls; // re-key roll cells so the flash animation replays

  const tooltip = (E: LineExtents | null, mx: number, _my: number, W: number) => {
    if (!E) return null;
    const r = lineRollAt(E, mx, W);
    if (r == null) return null;
    const rec = table.log[r - 1];
    return (
      <div>
        <div className="faint">
          Roll {r}
          {rec ? ` · ${rec.d1}+${rec.d2}=${rec.sum}${rec.sevenOut ? ' · seven-out' : ''}` : ''}
        </div>
        {series.map((s) => {
          const p = [...s.points].reverse().find((x) => x.roll <= r);
          return p ? (
            <div key={s.name} style={{ color: s.color }}>
              {s.name}: {fmtSigned(p.pnl)}
            </div>
          ) : null;
        })}
      </div>
    );
  };

  return (
    <aside className="side-panel" aria-label="Players and live results">
      <section className="card side-card">
        <div className="side-head">
          <h2 className="display">Players</h2>
          <label className="check" title="Show AI players' chips on the layout">
            <input
              type="checkbox"
              checked={showAiChips}
              onChange={(e) => setSettings({ showAiChips: e.target.checked })}
              data-testid="toggle-ai-chips"
            />{' '}
            AI chips
          </label>
          <button
            className="btn btn-sm"
            disabled={full}
            onClick={() => setAdding(true)}
            data-testid="add-player-btn"
            title={full ? `At most ${Table.MAX_AI_SEATS} AI players` : 'Add an AI player'}
          >
            + Add player
          </button>
        </div>
        <div className="lb-scroll">
          <table className="stats lb" data-testid="leaderboard">
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th
                    key={c.key}
                    title={c.title}
                    aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <button
                      className="th-btn"
                      onClick={() =>
                        setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : c.key !== 'name' }))
                      }
                    >
                      {c.label}
                      {sort.key === c.key ? (sort.desc ? ' ↓' : ' ↑') : ''}
                    </button>
                  </th>
                ))}
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {seats.map((s) => (
                <tr
                  key={s.id}
                  className={s.isHuman ? 'lb-human' : s.playing ? '' : 'lb-out'}
                  data-testid={`seat-row-${s.isHuman ? 'you' : s.name}`}
                >
                  <td>
                    <span className="seat-dot" style={{ background: s.color }} aria-hidden />
                    <span className="lb-name">
                      {s.isHuman ? 'You' : s.name}
                      {!s.isHuman && s.strategy?.name !== s.name && (
                        <span className="lb-strat">{s.strategy?.name}</span>
                      )}
                    </span>
                    <StatusBadge seat={s} />
                  </td>
                  <td className="mono">{fmtMoney(s.bankroll + s.atRisk)}</td>
                  <td className="mono" data-testid="seat-pnl">
                    <Signed v={s.pnl} />
                  </td>
                  <td className="mono">
                    <span key={flash} className={s.rollPnl ? 'roll-flash' : ''}>
                      {s.rollPnl ? <Signed v={s.rollPnl} /> : <span className="faint">—</span>}
                    </span>
                  </td>
                  <td className="mono">{fmt$(s.atRisk)}</td>
                  <td className="mono">{fmt$(s.handle)}</td>
                  <td className="lb-actions">
                    {!s.isHuman && s.status === 'busted' && (
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          const amt = Math.max(scaledBuyIn(table.rules), s.minStart);
                          rebuy(s.id, amt);
                          toast(`${s.name} rebought for ${fmt$(amt)}.`);
                        }}
                        aria-label={`Rebuy ${s.name}`}
                      >
                        Rebuy
                      </button>
                    )}
                    {!s.isHuman && (
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() => removeSeat(s.id)}
                        aria-label={`Remove ${s.name}`}
                        title="Remove player"
                      >
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!table.aiSeats.length && (
          <p className="faint" style={{ fontSize: 13, margin: '8px 0 0' }}>
            Add AI players to see how classic strategies do on the same dice.
          </p>
        )}
      </section>

      <section className="card side-card">
        <div className="side-head">
          <h2 className="display">Session P/L by roll</h2>
        </div>
        <ChartCanvas
          height={190}
          draw={draw}
          tooltip={tooltip}
          label="Cumulative P/L by roll for every player. Dashed lines mark seven-outs."
          testId="live-chart"
          empty={table.rolls === 0 ? 'Roll to start the chart' : undefined}
        />
      </section>

      {adding && (
        <AddPlayerSheet
          rules={table.rules}
          taken={{ colors: table.aiSeats.map((s) => s.color), names: table.seats.map((s) => s.name) }}
          onClose={() => setAdding(false)}
          onAdd={(cfg) => {
            if (addAI(cfg)) {
              toast(`${cfg.name} joined the table.`);
              setAdding(false);
            }
          }}
        />
      )}
    </aside>
  );
}
