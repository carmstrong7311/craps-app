export const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 26],
    [72, 26],
    [28, 50],
    [72, 50],
    [28, 74],
    [72, 74],
  ],
};

export function Die({
  value,
  rolling,
  size = 44,
  i = 0,
}: {
  value: number;
  rolling?: boolean;
  size?: number;
  i?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={'die' + (rolling ? ' rolling' : '')}
      style={{ animationDelay: `${i * 60}ms` }}
      role="img"
      aria-label={rolling ? 'rolling' : String(value)}
    >
      <rect x={4} y={4} width={92} height={92} rx={18} fill="#C8202C" stroke="#7d0e16" strokeWidth={3} />
      <rect x={10} y={8} width={80} height={30} rx={14} fill="rgba(255,255,255,0.12)" />
      {(PIPS[value] ?? []).map(([cx, cy], k) => (
        <circle key={k} cx={cx} cy={cy} r={9} fill="#fff" />
      ))}
    </svg>
  );
}

export function DicePair({
  d1,
  d2,
  rolling,
  size,
}: {
  d1: number;
  d2: number;
  rolling?: boolean;
  size?: number;
}) {
  return (
    <div
      style={{ display: 'inline-flex', gap: 6 }}
      data-testid="dice"
      aria-live="polite"
      aria-label={rolling ? 'Rolling' : `Dice show ${d1} and ${d2}, total ${d1 + d2}`}
    >
      <Die value={d1} rolling={rolling} size={size} />
      <Die value={d2} rolling={rolling} size={size} i={1} />
    </div>
  );
}
