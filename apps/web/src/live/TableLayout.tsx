import type { Bet, Seat, Table } from '@craps/engine';
import { useRef } from 'react';
import { fmtMoney } from '../lib/format';
import { useSettings } from '../state/settings';
import { betTag, SPOTS, spotOfBet, spotPays, VIEW, type SpotDef, type SpotId } from './spots';

export const CHIP_COLORS: [number, string, string][] = [
  [1000, '#E8A13A', '#1b1b1b'],
  [500, '#8C5BD6', '#fff'],
  [100, '#1E1E1E', '#fff'],
  [25, '#2E9A57', '#fff'],
  [5, '#C9332B', '#fff'],
  [1, '#F2EFE6', '#1b1b1b'],
];
export const chipStyle = (amount: number) =>
  CHIP_COLORS.find(([v]) => amount >= v) ?? CHIP_COLORS[CHIP_COLORS.length - 1];
export const shortAmt = (a: number) =>
  a >= 10_000
    ? Math.round(a / 1000) + 'k'
    : a >= 1000
      ? (a / 1000).toFixed(a % 1000 ? 1 : 0) + 'k'
      : fmtMoney(a).slice(1);

interface Props {
  table: Table;
  highlight: Set<SpotId>;
  onTap(spot: SpotId): void;
  onMenu(spot: SpotId): void;
  disabled?: boolean;
}

const LONG_PRESS_MS = 450;

export function TableLayout({ table, highlight, onTap, onMenu, disabled }: Props) {
  const showAi = useSettings((s) => s.showAiChips);
  const rules = table.rules;
  const human = table.human;
  const humanBets = groupBets(human ? human.hand.live() : []);
  const aiBets = new Map<SpotId, { seat: Seat; bet: Bet }[]>();
  if (showAi)
    for (const seat of table.aiSeats)
      for (const bet of seat.hand.live()) {
        const s = spotOfBet(bet);
        const arr = aiBets.get(s) ?? [];
        arr.push({ seat, bet });
        aiBets.set(s, arr);
      }

  return (
    <svg
      viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
      className="table-svg"
      role="group"
      aria-label="Craps table layout. Tap an area to bet the selected chip; long-press or right-click for more options."
      data-testid="table-layout"
    >
      <defs>
        <radialGradient id="felt" cx="40%" cy="40%" r="80%">
          <stop offset="0%" stopColor="#1A6E45" />
          <stop offset="100%" stopColor="#0E4A2D" />
        </radialGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect
        x={2}
        y={2}
        width={VIEW.w - 4}
        height={VIEW.h - 4}
        rx={22}
        fill="url(#felt)"
        stroke="#6b4a26"
        strokeWidth={4}
      />
      {SPOTS.map((s) => (
        <Spot
          key={s.id}
          def={s}
          lit={highlight.has(s.id)}
          disabled={disabled}
          onTap={onTap}
          onMenu={onMenu}
          bets={humanBets.get(s.id) ?? []}
          ai={aiBets.get(s.id) ?? []}
          pays={spotPays(s, rules)}
          fieldRules={rules}
          point={table.point}
        />
      ))}
      <Puck point={table.point} />
    </svg>
  );
}

function groupBets(bets: Bet[]): Map<SpotId, Bet[]> {
  const m = new Map<SpotId, Bet[]>();
  for (const b of bets) {
    const s = spotOfBet(b);
    m.set(s, [...(m.get(s) ?? []), b]);
  }
  return m;
}

function describeBets(bets: Bet[]): string {
  if (!bets.length) return 'no bet';
  return bets
    .map((b) => {
      const t =
        b.type === 'come'
          ? 'come bet'
          : b.type === 'dontcome'
            ? "don't come bet"
            : b.type.includes('odds')
              ? 'odds'
              : b.type;
      const off =
        (b.type === 'place' || b.type === 'buy' || b.type === 'hard') && b.working === false ? ', off' : '';
      return `your ${t} ${fmtMoney(b.amount)}${off}`;
    })
    .join('; ');
}

function Spot(props: {
  def: SpotDef;
  lit: boolean;
  disabled?: boolean;
  onTap(s: SpotId): void;
  onMenu(s: SpotId): void;
  bets: Bet[];
  ai: { seat: Seat; bet: Bet }[];
  pays: string;
  fieldRules: { fieldPays2: number; fieldPays12: number };
  point: number | null;
}) {
  const { def, lit, bets, ai } = props;
  const { x, y, w, h } = def.rect;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longFired = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const fill =
    def.kind === 'strip' || def.kind === 'odds'
      ? 'rgba(0,0,0,0.14)'
      : def.kind === 'prop'
        ? 'rgba(0,0,0,0.12)'
        : 'transparent';
  const isPointBox = def.id === `place-${props.point}`;
  const textColor = def.kind === 'prop' ? '#F6E7B8' : '#F5F1E6';

  return (
    <g
      role="button"
      tabIndex={props.disabled ? -1 : 0}
      aria-disabled={props.disabled || undefined}
      aria-label={`${def.label.replace('SIX', '6').replace('NINE', '9')}. ${describeBets(bets)}. ${props.pays}`}
      data-spot={def.id}
      className={'spot' + (lit ? ' lit' : '')}
      onPointerDown={(e) => {
        if (props.disabled || e.button === 2) return;
        longFired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = setTimeout(() => {
          longFired.current = true;
          props.onMenu(def.id);
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(e) => {
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) {
          cancel();
          start.current = null;
        }
      }}
      onPointerUp={() => {
        const wasTap = timer.current && !longFired.current && start.current;
        cancel();
        start.current = null;
        if (wasTap) props.onTap(def.id);
      }}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => {
        e.preventDefault();
        cancel();
        if (!props.disabled) props.onMenu(def.id);
      }}
      onKeyDown={(e) => {
        if (props.disabled) return;
        if (e.key === 'Enter' && e.shiftKey) {
          e.preventDefault();
          props.onMenu(def.id);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          props.onTap(def.id);
        } else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
          e.preventDefault();
          props.onMenu(def.id);
        }
      }}
    >
      <rect
        x={x + 1}
        y={y + 1}
        width={w - 2}
        height={h - 2}
        rx={def.kind === 'line' ? 10 : 6}
        fill={fill}
        stroke="#F5F1E6"
        strokeOpacity={0.55}
        strokeWidth={1.5}
      />
      {lit && (
        <rect
          x={x + 3}
          y={y + 3}
          width={w - 6}
          height={h - 6}
          rx={6}
          fill="rgba(255,214,102,0.22)"
          stroke="#FFD666"
          strokeWidth={3}
          filter="url(#glow)"
          className="hit"
        />
      )}
      {def.kind === 'box' ? (
        <text
          x={x + w / 2}
          y={y + h / 2 + 4}
          textAnchor="middle"
          fontSize={def.label.length > 2 ? 26 : 38}
          fontWeight={800}
          fill={isPointBox ? '#FFD666' : textColor}
          className="spot-label"
        >
          {def.label}
        </text>
      ) : def.kind === 'field' ? (
        <>
          <text
            x={x + 70}
            y={y + 44}
            textAnchor="middle"
            fontSize={26}
            fontWeight={800}
            fill={textColor}
            className="spot-label"
          >
            FIELD
          </text>
          <text
            x={x + w / 2 + 40}
            y={y + 30}
            textAnchor="middle"
            fontSize={20}
            fontWeight={700}
            fill="#F6E7B8"
          >
            <tspan fill="#FFD666">2</tspan> · 3 · 4 · 9 · 10 · 11 · <tspan fill="#FFD666">12</tspan>
          </text>
          <text x={x + w / 2 + 40} y={y + 56} textAnchor="middle" fontSize={12} fill="#F5F1E6" opacity={0.8}>
            2 pays {props.fieldRules.fieldPays2}x · 12 pays {props.fieldRules.fieldPays12}x · others even
          </text>
        </>
      ) : (
        <>
          <text
            x={x + w / 2}
            y={y + (def.sub && h > 36 ? h / 2 - 2 : h / 2 + 5)}
            textAnchor="middle"
            fontSize={fitFont(
              def.kind === 'strip' ? (def.sub ?? '') : def.label,
              def.kind === 'strip' ? 11 : def.kind === 'prop' ? 13 : 22,
              w,
              def.kind === 'line' ? 2 : 0.5,
              def.id === 'dontcome',
            )}
            fontWeight={800}
            fill={textColor}
            opacity={def.kind === 'strip' ? 0.7 : 1}
            className="spot-label"
            letterSpacing={def.kind === 'line' ? 2 : 0.5}
          >
            {def.kind === 'strip' ? (
              def.sub
            ) : def.id === 'dontcome' ? (
              <>
                <tspan x={x + w / 2} dy={-18}>
                  DON&apos;T
                </tspan>
                <tspan x={x + w / 2} dy={22}>
                  COME
                </tspan>
              </>
            ) : (
              def.label
            )}
          </text>
          {def.sub && h > 36 && def.kind !== 'strip' && (
            <text
              x={x + w / 2}
              y={y + h / 2 + (def.id === 'dontcome' ? 22 : 14)}
              textAnchor="middle"
              fontSize={def.kind === 'prop' ? 10.5 : 12}
              fill="#F5F1E6"
              opacity={0.75}
            >
              {def.sub}
            </text>
          )}
        </>
      )}
      {/* AI chips: small markers in each seat's colour along the bottom edge */}
      {ai.map(({ seat, bet }, i) => (
        <circle
          key={seat.id + i}
          cx={x + 10 + ((i * 13) % Math.max(13, w - 20))}
          cy={y + h - 9 - Math.floor((i * 13) / Math.max(13, w - 20)) * 12}
          r={5.5}
          fill={seat.color}
          stroke="#0b0b0b"
          strokeWidth={1}
          aria-hidden
        >
          <title>
            {seat.name}: {fmtMoney(bet.amount)}
          </title>
        </circle>
      ))}
      {/* Human chips: full-size stacks on top */}
      {bets.map((b, i) => {
        const [, bg, fg] = chipStyle(b.amount);
        const n = bets.length;
        const cx =
          x +
          w / 2 +
          (i - (n - 1) / 2) * Math.min(36, (w - 20) / Math.max(1, n)) +
          (def.kind === 'line' ? w / 4 : 0);
        const cy = y + h / 2 + (def.kind === 'box' ? 26 : 0);
        const tag =
          betTag(b.type) +
          ((b.type === 'place' || b.type === 'buy' || b.type === 'hard' || b.type === 'comeodds') &&
          b.working === false
            ? ' OFF'
            : '') +
          (b.type === 'hop' ? ` ${b.hop![0]}·${b.hop![1]}` : '');
        return (
          <g key={i} className="chip" aria-hidden pointerEvents="none">
            <circle cx={cx} cy={cy + 2} r={16} fill="rgba(0,0,0,0.45)" />
            <circle cx={cx} cy={cy} r={16} fill={bg} stroke="#fff" strokeWidth={2} strokeDasharray="5 4" />
            <circle cx={cx} cy={cy} r={11} fill="none" stroke={fg} strokeOpacity={0.35} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill={fg}>
              {shortAmt(b.amount)}
            </text>
            {tag && (
              <text x={cx} y={cy - 19} textAnchor="middle" fontSize={9} fontWeight={800} fill="#FFD666">
                {tag}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function Puck({ point }: { point: number | null }) {
  const idx = point ? [4, 5, 6, 8, 9, 10].indexOf(point) : -1;
  const cx = idx >= 0 ? 110 + idx * 98 + 78 : 60;
  const cy = idx >= 0 ? 60 : 140;
  const on = idx >= 0;
  return (
    <g
      aria-label={on ? `Puck ON, point is ${point}` : 'Puck OFF, come-out roll'}
      role="img"
      data-testid="puck"
      data-point={point ?? ''}
      className="puck"
    >
      <circle
        cx={cx}
        cy={cy}
        r={17}
        fill={on ? '#F5F1E6' : '#151515'}
        stroke={on ? '#151515' : '#F5F1E6'}
        strokeWidth={2.5}
      />
      <text
        x={cx}
        y={cy + 4.5}
        textAnchor="middle"
        fontSize={12}
        fontWeight={900}
        fill={on ? '#151515' : '#F5F1E6'}
      >
        {on ? 'ON' : 'OFF'}
      </text>
    </g>
  );
}

/** Largest font size (≤ base) at which a bold label fits the box width. */
function fitFont(label: string, base: number, w: number, spacing: number, twoLines = false): number {
  const longest = twoLines ? Math.max(...label.split(' ').map((p) => p.length)) : label.length;
  const fit = (w - 12 - longest * spacing) / (longest * 0.72);
  return Math.max(9, Math.min(base, Math.floor(fit)));
}
