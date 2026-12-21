import { useCallback, useMemo, useState } from 'react';
import { ChartCanvas } from '../components/ChartCanvas';
import { drawMini } from '../charts/draw';
import { fmtDate, fmtSigned, pnlClass, pnlIcon } from '../lib/format';
import { Banner } from '../platform/ads/Banner';
import { useNav } from '../state/nav';
import { useHistory } from '../state/persist';
import { humanSeat, savedSeries, type SavedSession } from './record';
import { SessionDetail } from './SessionDetail';

function Mini({ rec }: { rec: SavedSession }) {
  const series = useMemo(() => savedSeries(rec), [rec]);
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, W: number, H: number) => drawMini(ctx, W, H, series),
    [series],
  );
  return <ChartCanvas height={44} draw={draw} label="P/L by roll for each player" />;
}

function Row({ rec, onOpen }: { rec: SavedSession; onOpen(): void }) {
  const you = humanSeat(rec);
  const ai = rec.seats.filter((s) => !s.human);
  const pnl = you?.summary.pnl ?? 0;
  return (
    <button className="hist-row card" onClick={onOpen} data-testid="history-row">
      <div className="hist-main">
        <div className="hist-date">{fmtDate(rec.startedAt)}</div>
        <div className="faint hist-meta">
          ${rec.rules.tableMin} table · {rec.seed != null ? `seed ${rec.seed}` : 'manual dice'} · {rec.rolls}{' '}
          rolls · {rec.shooters} shooters{ai.length ? ` · ${ai.length} AI` : ''}
        </div>
      </div>
      <div className="hist-mini">
        <Mini rec={rec} />
      </div>
      <div className={`hist-pnl mono ${pnlClass(pnl)}`}>
        <span aria-hidden>{pnlIcon(pnl)} </span>
        {fmtSigned(pnl)}
      </div>
    </button>
  );
}

/** Saved sessions on this device. */
export function HistoryScreen() {
  const { sessions, loaded } = useHistory();
  const go = useNav((s) => s.go);
  const [open, setOpen] = useState<string | null>(null);
  const rec = open ? sessions.find((s) => s.id === open) : undefined;
  if (rec) return <SessionDetail rec={rec} onBack={() => setOpen(null)} />;

  return (
    <div className="page" data-testid="history-screen">
      <header style={{ marginBottom: 16 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Saved on this device
        </div>
        <h1 className="display" style={{ fontSize: 34, fontWeight: 800, margin: 0 }}>
          History
        </h1>
      </header>
      {loaded && !sessions.length && (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>
            No sessions yet. Every Live Table session is saved here automatically when it ends, with its dice,
            players and results.
          </p>
          <button className="btn btn-primary" onClick={() => go('table')}>
            Go to the table
          </button>
        </div>
      )}
      <div className="hist-list">
        {sessions.map((s) => (
          <Row key={s.id} rec={s} onOpen={() => setOpen(s.id)} />
        ))}
      </div>
      {sessions.length > 0 && (
        <p className="faint" style={{ fontSize: 12 }}>
          {sessions.length} session{sessions.length > 1 ? 's' : ''}. Clear history in Settings.
        </p>
      )}
      <Banner placement="history" />
    </div>
  );
}
