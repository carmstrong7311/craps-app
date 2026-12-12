import { CHIPS } from './liveStore';
import { chipStyle } from './TableLayout';

export function ChipRack({ value, onChange }: { value: number; onChange(c: number): void }) {
  return (
    <div className="chip-rack" role="radiogroup" aria-label="Chip value">
      {CHIPS.map((c) => {
        const [, bg, fg] = chipStyle(c);
        const label = c >= 1000 ? '1K' : String(c);
        return (
          <button
            key={c}
            role="radio"
            aria-checked={value === c}
            aria-label={`$${c.toLocaleString('en-US')} chip`}
            className={'rack-chip' + (value === c ? ' sel' : '')}
            style={{ background: bg, color: fg }}
            onClick={() => onChange(c)}
            data-testid={`chip-${c}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
