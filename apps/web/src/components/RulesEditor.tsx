import { ODDS_OPTIONS, oddsLabel, TABLE_MIN_OPTIONS, tableMaxOf, type OddsMax } from '@craps/engine';
import { useSettings } from '../state/settings';

/** Table rules, shared by the Strategy Lab and the Live Table. */
export function RulesEditor({ disabled = false }: { disabled?: boolean }) {
  const rules = useSettings((s) => s.rules);
  const setRules = useSettings((s) => s.setRules);
  return (
    <div className="row" data-testid="rules-editor">
      <label>
        <span className="eyebrow label">Table min</span>
        <select
          className="field"
          disabled={disabled}
          value={rules.tableMin}
          onChange={(e) => setRules({ tableMin: Number(e.target.value), tableMax: null })}
          aria-label="Table minimum"
        >
          {TABLE_MIN_OPTIONS.map((m) => (
            <option key={m} value={m}>
              ${m}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="eyebrow label">Odds</span>
        <select
          className="field"
          disabled={disabled}
          value={rules.oddsMax}
          onChange={(e) => setRules({ oddsMax: e.target.value as OddsMax })}
          aria-label="Maximum odds"
        >
          {ODDS_OPTIONS.map((o) => (
            <option key={o} value={o}>
              {oddsLabel(o)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="eyebrow label">Field 12 pays</span>
        <select
          className="field"
          disabled={disabled}
          value={rules.fieldPays12}
          onChange={(e) => setRules({ fieldPays12: Number(e.target.value) })}
          aria-label="Field pays on 12"
        >
          <option value={3}>3x</option>
          <option value={2}>2x</option>
        </select>
      </label>
      <label>
        <span className="eyebrow label">Field 2 pays</span>
        <select
          className="field"
          disabled={disabled}
          value={rules.fieldPays2}
          onChange={(e) => setRules({ fieldPays2: Number(e.target.value) })}
          aria-label="Field pays on 2"
        >
          <option value={2}>2x</option>
          <option value={3}>3x</option>
        </select>
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 38 }}>
        <input
          type="checkbox"
          disabled={disabled}
          checked={rules.hardwayWorkingOnComeout}
          onChange={(e) => setRules({ hardwayWorkingOnComeout: e.target.checked })}
        />
        <span className="muted" style={{ fontSize: 14 }}>
          Hardways work on come-out
        </span>
      </label>
      <div className="mono muted" style={{ fontSize: 12, alignSelf: 'center' }}>
        max ${tableMaxOf(rules).toLocaleString('en-US')} / bet · 5% vig on buy/lay wins
      </div>
    </div>
  );
}
