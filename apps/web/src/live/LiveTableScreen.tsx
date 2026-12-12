import { ManualDice } from '@craps/engine';
import { useEffect, useState } from 'react';
import { fmt$, fmtMoney, pnlClass, pnlIcon } from '../lib/format';
import { scaledBuyIn, useSettings } from '../state/settings';
import { BetMenu } from './BetMenu';
import { ChipRack } from './ChipRack';
import { DicePair, Die } from './Dice';
import { HopPicker } from './HopPicker';
import { SPEEDS, useLive } from './liveStore';
import { RollHistory } from './RollHistory';
import { TableLayout } from './TableLayout';
import type { SpotId } from './spots';
import { SidePanel } from './SidePanel';
import { SessionSummary } from './SessionSummary';
import { describeRoll } from './describe';
import { Refill } from '../settings/Refill';
import { StartPanel } from './StartPanel';

export function LiveTableScreen() {
  const s = useLive();
  const table = s.table;
  if (s.ended) return <SessionSummary />;
  if (!table) return <StartPanel />;
  return <ActiveTable />;
}

function ActiveTable() {
  const s = useLive();
  const table = s.table!;
  const human = table.human!;
  const [menu, setMenu] = useState<SpotId | null>(null);
  const [hop, setHop] = useState(false);
  const [dice, setDice] = useState<[number, number]>([3, 4]);
  const [zoom, setZoom] = useState(1);
  const manual = table.dice instanceof ManualDice;
  const last = s.last;
  const myRoll = last ? (last.seats[human.id]?.roll ?? 0) : 0;
  const shown: [number, number] = last ? [last.d1, last.d2] : [3, 4];

  // Keyboard: R to roll, U to undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,select,textarea,[role=dialog]')) return;
      if (e.key === 'r' && !manual) void s.roll();
      if (e.key === 'u') s.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, manual]);

  return (
    <div className="live" data-testid="live-table">
      <div className="status-bar" role="status">
        <Stat label="Bankroll" value={fmtMoney(human.bankroll)} testId="bankroll" />
        <Stat label="At risk" value={fmtMoney(human.atRisk)} testId="at-risk" />
        <Stat
          label="This roll"
          value={
            <span className={pnlClass(myRoll)}>
              {last ? `${pnlIcon(myRoll)} ${myRoll > 0 ? '+' : ''}${fmt$(myRoll, myRoll % 1 ? 2 : 0)}` : '—'}
            </span>
          }
          testId="this-roll"
        />
        <Stat
          label="Session P/L"
          value={
            <span className={pnlClass(human.pnl)}>
              {pnlIcon(human.pnl)} {human.pnl > 0 ? '+' : ''}
              {fmt$(human.pnl, human.pnl % 1 ? 2 : 0)}
            </span>
          }
          testId="session-pnl"
        />
        <Stat
          label="Shooter"
          value={`#${table.shooter} · ${table.point ? `point ${table.point}` : 'come-out'}`}
        />
        <Stat
          label={manual ? 'Dice' : 'Seed'}
          value={<span data-testid="session-seed">{manual ? 'manual' : s.meta?.seed}</span>}
        />
        <div className="grow" />
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => s.addChips(scaledBuyIn(table.rules, 1000))}
          title="Move chips from your wallet to the table"
        >
          + Chips
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => s.endSession()} data-testid="end-session">
          End session
        </button>
      </div>

      <div className="live-body">
        <div className="table-wrap">
          <div className="table-scroll" style={{ ['--zoom' as string]: zoom }}>
            <TableLayout
              table={table}
              highlight={s.highlight}
              disabled={s.rolling}
              onTap={(id) => (id === 'hop' ? setHop(true) : s.tap(id))}
              onMenu={setMenu}
            />
          </div>
          <div className="zoom-ctl">
            <button
              className="btn btn-ghost btn-sm"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
            >
              −
            </button>
            <button
              className="btn btn-ghost btn-sm"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(2, z + 0.25))}
            >
              +
            </button>
          </div>
          <div className="result-banner" aria-live="polite" data-testid="roll-result">
            {last ? (
              <>
                <DicePair d1={shown[0]} d2={shown[1]} rolling={s.rolling} size={34} />
                <span className="display" style={{ fontWeight: 700 }}>
                  {s.rolling ? 'Rolling…' : describeRoll(last)}
                </span>
              </>
            ) : (
              <span className="muted">{table.point ? '' : 'Come-out roll: place your bets'}</span>
            )}
          </div>
          {human.bankroll < table.rules.tableMin && human.atRisk === 0 && (
            <div className="note-gold" data-testid="busted-note">
              <strong>Out of chips at the table.</strong>{' '}
              {s.wallet >= table.rules.tableMin ? (
                <button
                  className="btn btn-sm"
                  onClick={() => s.addChips(Math.min(s.wallet, s.meta?.humanBuyIn ?? s.wallet))}
                >
                  + Chips from wallet ({fmt$(s.wallet)})
                </button>
              ) : (
                <Refill compact />
              )}
            </div>
          )}
          <RollHistory log={table.log} />
        </div>
        <SidePanel />
      </div>

      <div className="controls">
        <ChipRack value={s.chip} onChange={s.setChip} />
        <div className="ctl-group">
          <button
            className="btn btn-ghost btn-sm"
            onClick={s.undo}
            disabled={!s.undoStack.length}
            data-testid="undo"
          >
            Undo
          </button>
          <button className="btn btn-ghost btn-sm" onClick={s.clear} data-testid="clear">
            Clear
          </button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={s.doRebet}
            disabled={!s.rebet.length}
            data-testid="rebet"
          >
            Rebet
          </button>
        </div>
        {manual ? (
          <div className="ctl-group manual-dice" data-testid="manual-dice">
            {[0, 1].map((k) => (
              <div key={k} className="die-picker" role="radiogroup" aria-label={`Die ${k + 1}`}>
                {[1, 2, 3, 4, 5, 6].map((v) => (
                  <button
                    key={v}
                    role="radio"
                    aria-checked={dice[k] === v}
                    aria-label={`Die ${k + 1}: ${v}`}
                    className={'die-pick' + (dice[k] === v ? ' sel' : '')}
                    onClick={() => setDice((d) => (k === 0 ? [v, d[1]] : [d[0], v]))}
                    data-testid={`die${k + 1}-${v}`}
                  >
                    <Die value={v} size={24} />
                  </button>
                ))}
              </div>
            ))}
            <button
              className="btn btn-primary roll-btn"
              onClick={() => void s.roll({ d1: dice[0], d2: dice[1] })}
              disabled={s.rolling}
              data-testid="roll"
            >
              Roll {dice[0]}+{dice[1]}
            </button>
          </div>
        ) : (
          <div className="ctl-group">
            <button
              className="btn btn-primary roll-btn"
              onClick={() => void s.roll()}
              disabled={s.rolling || s.auto}
              data-testid="roll"
            >
              🎲 Roll
            </button>
            <button
              className="btn btn-ghost btn-sm"
              aria-pressed={s.auto}
              onClick={() => s.setAuto(!s.auto)}
              data-testid="auto-roll"
            >
              {s.auto ? '❚❚ Stop auto' : '▶ Auto'}
            </button>
            <label className="speed">
              <span className="sr-only">Auto-roll speed</span>
              <select
                className="field"
                value={s.speed}
                onChange={(e) => s.setSpeed(Number(e.target.value))}
                aria-label="Auto-roll speed"
              >
                {SPEEDS.map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn btn-ghost btn-sm"
              onClick={s.skipShooter}
              disabled={s.rolling}
              title="Roll instantly until this shooter sevens out"
              data-testid="skip-shooter"
            >
              ⏭ End of shooter
            </button>
          </div>
        )}
      </div>

      {menu && <BetMenu spot={menu} onClose={() => setMenu(null)} />}
      {hop && (
        <HopPicker
          chip={s.chip}
          onClose={() => setHop(false)}
          onPick={(h) => {
            s.tap('hop', h);
            setHop(false);
          }}
        />
      )}
      <Disclaimer />
    </div>
  );
}

function Stat({ label, value, testId }: { label: string; value: React.ReactNode; testId?: string }) {
  return (
    <div className="stat">
      <div className="eyebrow">{label}</div>
      <div className="mono stat-v" data-testid={testId}>
        {value}
      </div>
    </div>
  );
}

export function Disclaimer() {
  const rules = useSettings((s) => s.rules);
  return (
    <p className="faint disclaimer">
      For entertainment and education only. No real money. Chips have no cash value. ${rules.tableMin} table.
    </p>
  );
}
