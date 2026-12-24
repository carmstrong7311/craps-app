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

/** A clay chip drawn as SVG (radius 20 around the origin). */
export function ChipFace({ amount, label }: { amount: number; label: string }) {
  const [, body, spots, ink] = chipStyle(amount);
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
        y={label.length > 3 ? 3.6 : 4.6}
        textAnchor="middle"
        fontSize={label.length > 3 ? 10 : label.length > 2 ? 11.5 : 14}
        fontWeight={800}
        fill={ink}
        className="chip-ink"
      >
        {label}
      </text>
    </>
  );
}
