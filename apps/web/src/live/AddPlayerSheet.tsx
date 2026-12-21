import { scaledMinStart, scalingNote, strategyRegistry, type TableRules } from '@craps/engine';
import { useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { fmt$ } from '../lib/format';
import { scaledBuyIn } from '../state/settings';
import { AI_COLORS, type AiConfig } from './liveStore';

/** Pick a name, colour, strategy and buy-in for an AI player. */
export function AddPlayerSheet({
  rules,
  taken,
  onAdd,
  onClose,
}: {
  rules: TableRules;
  /** Colours and names already at the table. */
  taken: { colors: string[]; names: string[] };
  onAdd(cfg: AiConfig): void;
  onClose(): void;
}) {
  const all = strategyRegistry.list();
  const freeColor = AI_COLORS.find((c) => !taken.colors.includes(c)) ?? AI_COLORS[0];
  const [query, setQuery] = useState('');
  const [strategyId, setStrategyId] = useState(all[0]?.id ?? '');
  const [color, setColor] = useState(freeColor);
  const [name, setName] = useState('');
  const [buyIn, setBuyIn] = useState(String(scaledBuyIn(rules)));
  const [stopLoss, setStopLoss] = useState('');
  const [winGoal, setWinGoal] = useState('');
  const results = useMemo(() => strategyRegistry.search(query), [query]);
  const chosen = strategyRegistry.get(strategyId);
  const minStart = chosen ? scaledMinStart(chosen, rules) : 0;
  const amount = Number(buyIn) || 0;
  const note = scalingNote(rules);

  const defaultName = () => {
    const base = chosen?.name ?? 'Player';
    let n = base,
      i = 2;
    while (taken.names.includes(n)) n = `${base} ${i++}`;
    return n;
  };

  const submit = () => {
    if (!chosen || amount < minStart) return;
    const sl = parseInt(stopLoss, 10),
      wg = parseInt(winGoal, 10);
    onAdd({
      name: name.trim() || defaultName(),
      color,
      strategyId: chosen.id,
      buyIn: amount,
      stopLoss: sl > 0 ? sl : undefined,
      winGoal: wg > 0 ? wg : undefined,
    });
  };

  return (
    <Sheet title="Add AI player" onClose={onClose} testId="add-player">
      <div className="add-player">
        <label>
          <span className="eyebrow label">Strategy</span>
          <input
            className="field"
            type="search"
            placeholder="Search strategies"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="strategy-search"
            aria-label="Search strategies"
          />
        </label>
        <div className="strategy-list" role="listbox" aria-label="Strategies">
          {results.map((s) => (
            <button
              key={s.id}
              role="option"
              aria-selected={s.id === strategyId}
              className="strategy-opt"
              onClick={() => setStrategyId(s.id)}
              data-testid={`strategy-${s.id}`}
            >
              <span className="strategy-name">
                {s.name}
                <span className="mono faint"> · min {fmt$(scaledMinStart(s, rules))}</span>
              </span>
              <span className="strategy-notes">{s.notes}</span>
            </button>
          ))}
          {!results.length && <p className="faint">No strategies match “{query}”.</p>}
        </div>
        {note && (
          <p className="faint" style={{ fontSize: 12, margin: '6px 0 0' }}>
            {note}
          </p>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <label>
            <span className="eyebrow label">Name</span>
            <input
              className="field"
              style={{ width: 180 }}
              placeholder={defaultName()}
              value={name}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              data-testid="player-name"
            />
          </label>
          <label>
            <span className="eyebrow label">Buy-in</span>
            <input
              className="field mono"
              style={{ width: 120 }}
              type="number"
              min={minStart}
              value={buyIn}
              onChange={(e) => setBuyIn(e.target.value)}
              data-testid="player-buyin"
            />
          </label>
          <label>
            <span className="eyebrow label">Stop-loss</span>
            <input
              className="field mono"
              style={{ width: 100 }}
              type="number"
              placeholder="none"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
            />
          </label>
          <label>
            <span className="eyebrow label">Win goal</span>
            <input
              className="field mono"
              style={{ width: 100 }}
              type="number"
              placeholder="none"
              value={winGoal}
              onChange={(e) => setWinGoal(e.target.value)}
            />
          </label>
        </div>

        <div style={{ marginTop: 12 }}>
          <span className="eyebrow label">Colour</span>
          <div className="swatches" role="radiogroup" aria-label="Player colour">
            {AI_COLORS.map((c, i) => (
              <button
                key={c}
                role="radio"
                aria-checked={c === color}
                aria-label={`Colour ${i + 1}${taken.colors.includes(c) ? ' (in use)' : ''}`}
                className="swatch"
                style={{ background: c }}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
        </div>

        {amount < minStart && (
          <p className="pnl-neg" style={{ fontSize: 13 }}>
            ▼ {chosen?.name} needs at least {fmt$(minStart)} to start a shooter.
          </p>
        )}
        <button
          className="btn btn-primary"
          style={{ marginTop: 12 }}
          disabled={!chosen || amount < minStart}
          onClick={submit}
          data-testid="add-player-confirm"
        >
          Add {name.trim() || defaultName()}
        </button>
      </div>
    </Sheet>
  );
}
