import { ChipFace } from './ChipFace';
import { CHIPS } from './liveStore';

export function ChipRack({ value, onChange }: { value: number; onChange(c: number): void }) {
  return (
    <div className="chip-rack" role="radiogroup" aria-label="Chip value">
      {CHIPS.map((c) => (
        <button
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={`$${c.toLocaleString('en-US')} chip`}
          className={'rack-chip' + (value === c ? ' sel' : '')}
          onClick={() => onChange(c)}
          data-testid={`chip-${c}`}
        >
          <svg viewBox="-21 -21 42 42" aria-hidden>
            <ChipFace amount={c} label={c >= 1000 ? '1K' : String(c)} />
          </svg>
        </button>
      ))}
    </div>
  );
}
