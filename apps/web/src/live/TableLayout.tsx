import { BONUS_NUMBERS, BOX, type Bet, type Seat, type Table } from '@craps/engine';
import { useRef, type ReactNode } from 'react';
import { fmtMoney } from '../lib/format';
import { useSettings } from '../state/settings';
import { ChipFace, chipStack } from './ChipFace';
import { PIPS } from './Dice';
import {
  betTag,
  BONUS_ROW,
  BOX_CENTER,
  DC_RECT,
  MESSAGE,
  SPOTS,
  spotOfBet,
  spotPays,
  VIEW,
  type SpotDef,
  type SpotId,
} from './spots';

/** How far each chip sits above the one below: short stacks spread out, tall ones stay compact. */
const layerOf = (chips: number) => (chips > 1 ? Math.min(8, 19 / (chips - 1)) : 0);

interface Props {
  table: Table;
  highlight: Set<SpotId>;
  onTap(spot: SpotId): void;
  onMenu(spot: SpotId): void;
  disabled?: boolean;
  /** Headline printed on the bare felt (roll result). */
  message: ReactNode;
}

const LONG_PRESS_MS = 450;

export function TableLayout({ table, highlight, onTap, onMenu, disabled, message }: Props) {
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
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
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
      <BonusTracker hits={table.hits} />
      <Message table={table}>{message}</Message>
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
              : b.type === 'small' || b.type === 'tall' || b.type === 'all'
                ? `${b.type} bonus`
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
  const outline = def.path ?? `M${x},${y} h${w} v${h} h${-w} Z`;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longFired = useRef(false);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return (
    <g
      role="button"
      tabIndex={props.disabled ? -1 : 0}
      aria-disabled={props.disabled || undefined}
      aria-label={`${def.label.replace('SIX', '6').replace('NINE', '9')}. ${describeBets(bets)}. ${props.pays}`}
      data-spot={def.id}
      className={`spot spot-${def.kind}` + (lit ? ' lit' : '')}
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
      <path d={outline} className="area" />
      {lit && <path d={outline} className="hit" filter="url(#glow)" />}
      <Lettering def={def} isPoint={def.id === `place-${props.point}`} rules={props.fieldRules} />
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
        const n = bets.length;
        const at = def.chip ?? { x: x + w / 2, y: y + h / 2 };
        const cx = at.x + (i - (n - 1) / 2) * Math.min(42, (w - 24) / Math.max(1, n));
        const tag =
          betTag(b.type) +
          ((b.type === 'place' || b.type === 'buy' || b.type === 'hard' || b.type === 'comeodds') &&
          b.working === false
            ? ' OFF'
            : b.working
              ? ' ON'
              : '') +
          (b.type === 'hop' ? ` ${b.hop![0]}·${b.hop![1]}` : '');
        const stack = chipStack(b.amount);
        const layer = layerOf(stack.length);
        const lift = (stack.length - 1) * layer;
        return (
          <g
            key={i}
            transform={`translate(${cx} ${at.y + Math.min(6, lift / 2)})`}
            data-chips={stack.join(' ')}
            aria-hidden
            pointerEvents="none"
          >
            <g className="chip">
              <circle cy={4} r={20} fill="rgba(0,0,0,0.4)" />
              {stack.map((value, k) => (
                <g key={k} transform={`translate(0 ${-k * layer})`}>
                  {/* The top chip carries the bet's total. */}
                  <ChipFace
                    amount={value}
                    label={k === stack.length - 1 ? fmtMoney(b.amount).slice(1) : ''}
                  />
                </g>
              ))}
              {tag && (
                <g transform={`translate(0 ${-21 - lift})`}>
                  <rect x={-tag.length * 3.8 - 4} y={-8} width={tag.length * 7.6 + 8} height={14} rx={7} />
                  <text y={3.5} textAnchor="middle" className="chip-tag">
                    {tag.trim()}
                  </text>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** Dice printed on the felt. */
function FeltDice({
  dice,
  x,
  y,
  size,
}: {
  dice: readonly [number, number];
  x: number;
  y: number;
  size: number;
}) {
  return (
    <g className="felt-dice">
      {dice.map((v, k) => (
        <g key={k} transform={`translate(${x + (k ? 3 : -size - 3)} ${y}) scale(${size / 100})`}>
          <rect width={100} height={100} rx={12} />
          {PIPS[v].map(([px, py], j) => (
            <circle key={j} cx={px} cy={py} r={9.5} />
          ))}
        </g>
      ))}
    </g>
  );
}

function T({
  x,
  y,
  size,
  cls = '',
  children,
}: {
  x: number;
  y: number;
  size: number;
  cls?: string;
  children: ReactNode;
}) {
  return (
    <text x={x} y={y} fontSize={size} textAnchor="middle" className={'ink ' + cls}>
      {children}
    </text>
  );
}

/** The words and numbers printed on one betting area. */
function Lettering({
  def,
  isPoint,
  rules,
}: {
  def: SpotDef;
  isPoint: boolean;
  rules: { fieldPays2: number; fieldPays12: number };
}) {
  const { x, y, w, h } = def.rect;
  const cx = x + w / 2,
    cy = y + h / 2;
  switch (def.kind) {
    case 'box':
      return (
        <T
          x={cx}
          y={y + 41}
          size={def.label.length > 3 ? 32 : def.label.length > 2 ? 38 : 50}
          cls={'spot-label' + (isPoint ? ' gold' : '')}
        >
          {def.label}
        </T>
      );
    case 'strip':
    case 'odds':
      return (
        <T x={cx} y={cy + 4} size={11} cls="spot-label small">
          {def.sub}
        </T>
      );
    case 'field': {
      const pays = (m: number) => (m === 3 ? 'PAYS TRIPLE' : 'PAYS DOUBLE');
      return (
        <>
          <T x={x + 288} y={y + 40} size={29} cls="gold">
            3 · 4 · 9 · 10 · 11
          </T>
          <T x={x + 288} y={y + 80} size={36} cls="gold spot-label wide">
            FIELD
          </T>
          {(
            [
              [2, rules.fieldPays2, x + 74],
              [12, rules.fieldPays12, x + 476],
            ] as const
          ).map(([n, m, px]) => (
            <g key={n}>
              <circle cx={px} cy={y + 39} r={25} className="ring" />
              <T x={px} y={y + 49} size={28} cls="gold">
                {n}
              </T>
              <T x={px} y={y + 84} size={12} cls="gold small">
                {pays(m)}
              </T>
            </g>
          ))}
        </>
      );
    }
    case 'line':
      if (def.id === 'dontcome')
        return (
          <g className="dark">
            {["Don't", 'Come', 'Bar'].map((t, i) => (
              <T key={t} x={cx} y={y + 34 + i * 25} size={24} cls="spot-label">
                {t}
              </T>
            ))}
            <FeltDice dice={def.dice!} x={cx} y={y + 92} size={26} />
          </g>
        );
      if (def.id === 'dontpass')
        return (
          <g className="dark">
            <T x={cx - 70} y={cy + 10} size={29} cls="spot-label">
              {def.label}
            </T>
            <FeltDice dice={def.dice!} x={cx + 84} y={cy - 14} size={28} />
          </g>
        );
      if (def.id === 'pass')
        return (
          <>
            <T x={cx - 40} y={cy + 13} size={36} cls="spot-label wide">
              {def.label}
            </T>
            <g transform="translate(1161 190) rotate(-90)">
              <T x={0} y={12} size={34} cls="wide">
                {def.label}
              </T>
            </g>
          </>
        );
      return (
        <T x={cx - 40} y={cy + 25} size={72} cls="spot-label wide">
          {def.label}
        </T>
      );
    default: // props and bonus bets
      if (def.dice)
        return (
          <>
            <FeltDice dice={def.dice} x={cx} y={y + 9} size={27} />
            <T x={cx} y={y + 55} size={15} cls="spot-label">
              {def.sub}
            </T>
          </>
        );
      if (w > 200)
        return (
          <>
            <T x={cx} y={cy + 9} size={26} cls="gold spot-label">
              {def.label}
            </T>
            {[x + 52, x + w - 52].map((px) => (
              <T key={px} x={px} y={cy + 6} size={17}>
                {def.sub}
              </T>
            ))}
          </>
        );
      return (
        <>
          <T x={cx - 13} y={y + 25} size={22} cls="gold spot-label">
            {def.label}
          </T>
          <T x={cx - 13} y={y + 43} size={13}>
            {def.sub}
          </T>
        </>
      );
  }
}

/** Numbers rolled since the last 7, for the Small, Tall and All bonus bets. */
function BonusTracker({ hits }: { hits: ReadonlySet<number> }) {
  const rolled = BONUS_NUMBERS.all.filter((n) => hits.has(n));
  return (
    <g
      role="img"
      aria-label={`Bonus numbers rolled: ${rolled.join(', ') || 'none yet'}`}
      data-testid="bonus-tracker"
      data-hits={rolled.join(' ')}
    >
      {BONUS_NUMBERS.all.map((n) => (
        <g key={n} className={hits.has(n) ? 'bonus-n on' : 'bonus-n'}>
          <circle cx={BONUS_ROW.x(n)} cy={BONUS_ROW.y} r={15.5} />
          <text x={BONUS_ROW.x(n)} y={BONUS_ROW.y + 5.5} textAnchor="middle" fontSize={15}>
            {n}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Roll result and the last few totals, on the bare felt by the stickman. */
function Message({ table, children }: { table: Table; children: ReactNode }) {
  const recent = table.log.slice(-10);
  return (
    <g>
      <foreignObject x={MESSAGE.x} y={MESSAGE.y} width={MESSAGE.w} height={84}>
        {children}
      </foreignObject>
      <g
        data-testid="roll-history"
        role="img"
        aria-label={`Last rolls: ${recent.map((r) => r.sum).join(', ') || 'none'}`}
      >
        {recent.map((r, i) => (
          <g
            key={r.n}
            className={
              'roll-dot' + (r.sevenOut ? ' out' : r.madePoint ? ' made' : r.established ? ' point' : '')
            }
            transform={`translate(${MESSAGE.x + 22 + i * 37.3} ${MESSAGE.y + MESSAGE.h - 18})`}
          >
            <circle r={14} />
            <text y={5} textAnchor="middle" fontSize={14}>
              {r.sum}
            </text>
          </g>
        ))}
      </g>
    </g>
  );
}

function Puck({ point }: { point: number | null }) {
  const on = point != null && (BOX as readonly number[]).includes(point);
  // ON sits at the top of the point's box; OFF waits in the Don't Come corner.
  const [cx, cy] = on
    ? [BOX_CENTER(point) + 30, 31]
    : [DC_RECT.x + DC_RECT.w - 17, DC_RECT.y + DC_RECT.h - 18];
  return (
    <g
      aria-label={on ? `Puck ON, point is ${point}` : 'Puck OFF, come-out roll'}
      role="img"
      data-testid="puck"
      data-point={point ?? ''}
      className={'puck ' + (on ? 'on' : 'off')}
      style={{ transform: `translate(${cx}px, ${cy}px)` }}
      pointerEvents="none"
    >
      <circle r={on ? 19 : 15} />
      <text y={on ? 5 : 4} textAnchor="middle" fontSize={on ? 14 : 11}>
        {on ? 'ON' : 'OFF'}
      </text>
    </g>
  );
}
