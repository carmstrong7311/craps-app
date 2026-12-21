import { Sheet } from '../components/Sheet';
import { Die } from './Dice';

const COMBOS: [number, number][] = [];
for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) COMBOS.push([a, b]);

/** Pick a dice combination to hop. Easy hops pay 15 to 1, hard hops 30 to 1. */
export function HopPicker({
  onPick,
  onClose,
  chip,
}: {
  onPick(h: [number, number]): void;
  onClose(): void;
  chip: number;
}) {
  return (
    <Sheet title={`Hop bet · $${chip} chip`} onClose={onClose} testId="hop-picker">
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>
        One roll. Easy hop pays 15 to 1 (16 for 1); hard hop (a pair) pays 30 to 1 (31 for 1).
      </p>
      <div className="hop-grid">
        {COMBOS.map(([a, b]) => (
          <button
            key={`${a}${b}`}
            className="hop-btn"
            onClick={() => onPick([a, b])}
            aria-label={`Hop ${a} and ${b}, total ${a + b}, pays ${a === b ? 30 : 15} to 1`}
            data-testid={`hop-${a}-${b}`}
          >
            <Die value={a} size={26} />
            <Die value={b} size={26} />
            <span className="mono faint" style={{ fontSize: 11 }}>
              {a + b} · {a === b ? '30:1' : '15:1'}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
