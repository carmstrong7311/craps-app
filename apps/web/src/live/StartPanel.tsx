import { describeRules } from '@craps/engine';
import { useState } from 'react';
import { RulesEditor } from '../components/RulesEditor';
import { fmt$ } from '../lib/format';
import { scaledBuyIn, useSettings } from '../state/settings';
import { strategyRegistry } from '@craps/engine';
import { AddPlayerSheet } from './AddPlayerSheet';
import { Refill } from '../settings/Refill';
import { useLive, type DiceMode } from './liveStore';

/** Choose dice mode, seed and buy-in, then sit down. */
export function StartPanel({ preset }: { preset?: { seed?: number } }) {
  const rules = useSettings((s) => s.rules);
  const wallet = useLive((s) => s.wallet);
  const lineup = useLive((s) => s.aiLineup);
  const start = useLive((s) => s.start);
  const setLineup = useLive((s) => s.setLineup);
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<DiceMode>('seeded');
  const [seed, setSeed] = useState(preset?.seed != null ? String(preset.seed) : '');
  const def = Math.min(wallet, scaledBuyIn(rules));
  const [buyIn, setBuyIn] = useState(String(def));
  const amt = Math.max(0, Math.min(wallet, Number(buyIn) || 0));
  const canStart = amt >= rules.tableMin;

  return (
    <div className="page" data-testid="start-panel">
      <header style={{ marginBottom: 20 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Play money · ${rules.tableMin} table
        </div>
        <h1 className="display" style={{ fontSize: 34, fontWeight: 800 }}>
          Live Table
        </h1>
        <p className="muted" style={{ maxWidth: 640 }}>
          Bet any way you like, roll the dice, and compare your play with up to seven AI players running
          classic strategies on the exact same rolls.
        </p>
      </header>
      <section className="card">
        <div className="row">
          <div>
            <div className="eyebrow label">Dice</div>
            <div className="seg" role="group" aria-label="Dice mode">
              <button
                aria-pressed={mode === 'seeded'}
                onClick={() => setMode('seeded')}
                data-testid="mode-seeded"
              >
                Random / seeded
              </button>
              <button
                aria-pressed={mode === 'manual'}
                onClick={() => setMode('manual')}
                data-testid="mode-manual"
              >
                Manual (enter real rolls)
              </button>
            </div>
          </div>
          {mode === 'seeded' && (
            <label>
              <span className="eyebrow label">
                Seed <span style={{ textTransform: 'none', letterSpacing: 0 }}>(blank = random)</span>
              </span>
              <input
                className="field mono"
                style={{ width: 160 }}
                inputMode="numeric"
                placeholder="random"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                data-testid="start-seed"
              />
            </label>
          )}
          <label>
            <span className="eyebrow label">Buy-in</span>
            <input
              className="field mono"
              style={{ width: 130 }}
              type="number"
              min={rules.tableMin}
              step={rules.tableMin}
              value={buyIn}
              onChange={(e) => setBuyIn(e.target.value)}
              data-testid="start-buyin"
            />
          </label>
          <div className="mono muted" style={{ fontSize: 13, paddingBottom: 10 }} data-testid="wallet">
            Wallet: {fmt$(wallet)}
          </div>
          <div className="grow" />
          <button
            className="btn btn-primary"
            disabled={!canStart}
            data-testid="start-session"
            onClick={() =>
              start({
                mode,
                seed: mode === 'seeded' && seed.trim() !== '' ? parseInt(seed, 10) >>> 0 : null,
                buyIn: amt,
              })
            }
          >
            Sit down{lineup.length ? ` with ${lineup.length} AI` : ''}
          </button>
        </div>
        <div style={{ marginTop: 14 }}>
          <div className="eyebrow label">AI players ({lineup.length}/7)</div>
          <div className="lineup" data-testid="lineup">
            {lineup.map((a, i) => (
              <span key={i} className="lineup-chip">
                <span className="seat-dot" style={{ background: a.color }} aria-hidden />
                {a.name}
                <span className="faint" style={{ fontSize: 11 }}>
                  {strategyRegistry.get(a.strategyId)?.name} · {fmt$(a.buyIn)}
                </span>
                <button
                  className="btn btn-ghost btn-xs"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => setLineup(lineup.filter((_, j) => j !== i))}
                >
                  ✕
                </button>
              </span>
            ))}
            <button
              className="btn btn-sm"
              disabled={lineup.length >= 7}
              onClick={() => setAdding(true)}
              data-testid="lineup-add"
            >
              + Add AI player
            </button>
          </div>
        </div>
        {adding && (
          <AddPlayerSheet
            rules={rules}
            taken={{ colors: lineup.map((a) => a.color), names: ['You', ...lineup.map((a) => a.name)] }}
            onClose={() => setAdding(false)}
            onAdd={(cfg) => {
              setLineup([...lineup, cfg]);
              setAdding(false);
            }}
          />
        )}
        {!canStart && (
          <div className="note-gold">
            You need at least {fmt$(rules.tableMin)} in your wallet.
            <div style={{ marginTop: 8 }}>
              <Refill compact />
            </div>
          </div>
        )}
        <details style={{ marginTop: 16 }}>
          <summary className="eyebrow">
            <span className="chev">›</span> Table rules
          </summary>
          <div style={{ marginTop: 12 }}>
            <RulesEditor />
            <p className="faint" style={{ fontSize: 12 }}>
              {describeRules(rules)}
            </p>
          </div>
        </details>
      </section>
      <p className="faint disclaimer">
        For entertainment and education only. No real money. Chips have no cash value.
      </p>
    </div>
  );
}
