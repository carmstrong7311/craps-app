/** Chip colours by denomination: value, body, edge spots, lettering. */
export const CHIP_COLORS: [number, string, string, string][] = [
  [1000, '#E27A2C', '#FFF3DC', '#2A1204'],
  [500, '#6E3FB0', '#F1E6FF', '#FFFFFF'],
  [100, '#1C1C20', '#E9E4D6', '#FFFFFF'],
  [25, '#2C8C46', '#F2F7DF', '#FFFFFF'],
  [5, '#BE2630', '#FBEDE4', '#FFFFFF'],
  [1, '#2F62AE', '#EAF1FF', '#FFFFFF'],
];
export const chipStyle = (amount: number) =>
  CHIP_COLORS.find(([v]) => amount >= v) ?? CHIP_COLORS[CHIP_COLORS.length - 1];

export const MAX_STACK = 5;

/**
 * The chips that make up a bet, largest first (bottom of the stack), using the
 * fewest possible: $30 is [25, 5]. Tall stacks are trimmed to MAX_STACK, taking
 * from the most repeated chip so that every colour stays visible if it can.
 */
export function chipStack(amount: number): number[] {
  let rest = Math.floor(amount + 1e-9);
  const groups = CHIP_COLORS.map(([value]) => {
    const n = Math.floor(rest / value);
    rest -= n * value;
    return { value, n };
  }).filter((g) => g.n > 0);
  if (!groups.length) return [1];
  for (let total = groups.reduce((a, g) => a + g.n, 0); total > MAX_STACK; total--) {
    const most = groups.reduce((a, g) => (g.n > a.n ? g : a));
    if (most.n === 1) break;
    most.n--;
  }
  return groups.flatMap((g) => Array<number>(g.n).fill(g.value)).slice(0, MAX_STACK);
}

/** A clay chip drawn as SVG (radius 20 around the origin). */
export function ChipFace({ amount, label }: { amount: number; label: string }) {
  const [, body, spots, ink] = chipStyle(amount);
  const size = [14, 14, 14, 11.5, 10, 9][label.length] ?? 7.5;
  return (
    <>
      <circle r={20} fill={body} stroke="rgba(0,0,0,0.45)" strokeWidth={1} />
      {/* Eight edge spots: circumference at r=17 is 106.8. */}
      <circle
        r={17}
        fill="none"
        stroke={spots}
        strokeWidth={5}
        strokeDasharray="5.35 8"
        strokeDashoffset={2.7}
      />
      <circle r={13} fill={body} stroke={spots} strokeOpacity={0.65} strokeWidth={1} />
      <circle r={12} fill="rgba(255,255,255,0.08)" />
      <text
        y={size * 0.34}
        textAnchor="middle"
        fontSize={size}
        fontWeight={800}
        fill={ink}
        className="chip-ink"
      >
        {label}
      </text>
    </>
  );
}
