import { BET_INFO } from '@craps/engine';
import type { ReactNode } from 'react';
import { fmt$, fmtMoney, fmtSigned, pnlClass, pnlIcon } from '../lib/format';
import { useNav } from '../state/nav';
import { useLive } from './liveStore';
import { RollHistory } from './RollHistory';
import { SidePanel } from './SidePanel';
import { summarizeSeat } from './seatStats';

const Signed = ({ v }: { v: number }) => (
  <span className={pnlClass(v)}>
    <span aria-hidden>{pnlIcon(v)} </span>
    {fmtSigned(v)}
  </span>
);

/** Full-screen stats for the session in progress. */
export function Analytics({ onBack }: { onBack(): void }) {
  const table = useLive((s) => s.table)!;
  useLive((s) => s.v);
  const go = useNav((n) => n.go);
  const you = table.human!;
  const sum = summarizeSeat(you, table);
  const bets = [...you.byBet].sort(([, a], [, b]) => b.net - a.net);
  const sevens = table.log.filter((r) => r.sum === 7).length;
  const points = table.log.filter((r) => r.madePoint).length;

  return (
    <div className="analytics" data-testid="analytics">
      <header className="analytics-head">
        <button className="btn btn-primary" onClick={onBack} data-testid="back-to-table">
          ← Back to table
        </button>
        <h1 className="display">Session analytics</h1>
        <button className="btn btn-ghost" onClick={() => go('lab')}>
          Strategy Lab
        </button>
      </header>
      <div className="tiles">
        <Tile label="Session P/L" value={<Signed v={you.pnl} />} />
        <Tile label="Bankroll" value={fmtMoney(you.bankroll)} />
        <Tile label="On the felt" value={fmtMoney(you.atRisk)} />
        <Tile label="Total wagered" value={fmt$(sum.handle)} />
        <Tile label="Session high" value={<Signed v={sum.peak} />} />
        <Tile label="Max drawdown" value={fmt$(sum.maxDrawdown)} />
        <Tile label="Rolls" value={table.rolls} />
        <Tile label="Shooter" value={table.shooter} />
        <Tile label="Points made" value={points} />
        <Tile label="Sevens" value={sevens} />
      </div>
      <SidePanel />
      <section className="card side-card">
        <div className="side-head">
          <h2 className="display">Your results by bet</h2>
        </div>
        {bets.length ? (
          <div className="lb-scroll">
            <table className="stats lb" data-testid="by-bet">
              <thead>
                <tr>
                  <th>Bet</th>
                  <th>Won</th>
                  <th>Lost</th>
                  <th>Wagered</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {bets.map(([type, t]) => (
                  <tr key={type}>
                    <td>{BET_INFO[type].label}</td>
                    <td className="mono">{t.wins}</td>
                    <td className="mono">{t.losses}</td>
                    <td className="mono">{fmtMoney(t.wagered)}</td>
                    <td className="mono">
                      <Signed v={t.net} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="faint">Results appear here once a bet wins or loses.</p>
        )}
      </section>
      <section className="card side-card">
        <div className="side-head">
          <h2 className="display">Rolls, newest first</h2>
        </div>
        <RollHistory log={table.log} />
      </section>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="tile">
      <div className="eyebrow">{label}</div>
      <div className="mono tile-v">{value}</div>
    </div>
  );
}
