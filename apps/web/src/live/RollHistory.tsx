import type { RollRecord } from '@craps/engine';

/** The last ~30 rolls, newest first, with sevens, points and seven-outs marked. */
export function RollHistory({ log }: { log: readonly RollRecord[] }) {
  const recent = log.slice(-30).reverse();
  return (
    <div className="roll-strip" aria-label="Roll history, newest first" data-testid="roll-history">
      {!recent.length && (
        <span className="faint" style={{ fontSize: 12 }}>
          No rolls yet
        </span>
      )}
      {recent.map((r) => {
        const cls = r.sevenOut
          ? 'sevenout'
          : r.sum === 7
            ? 'seven'
            : r.madePoint
              ? 'made'
              : r.established
                ? 'point'
                : '';
        const what = r.sevenOut
          ? 'seven out'
          : r.madePoint
            ? 'point made'
            : r.established
              ? `point ${r.sum} set`
              : r.sum === 7
                ? 'seven'
                : '';
        return (
          <span
            key={r.n}
            className={'roll-pill ' + cls}
            title={`Roll ${r.n}: ${r.d1}+${r.d2}${what ? ' · ' + what : ''}`}
            aria-label={`Roll ${r.n}: ${r.sum}${what ? ', ' + what : ''}`}
          >
            {r.sum}
            {r.sevenOut ? '✕' : r.madePoint ? '✓' : r.established ? '●' : ''}
          </span>
        );
      })}
    </div>
  );
}
