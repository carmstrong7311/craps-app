import { BET_INFO, BONUS_PAY, BOX, HARD_PAY, type Bet, type BetType } from '@craps/engine';

/** A tappable area on the layout. */
export type SpotId =
  | 'pass'
  | 'dontpass'
  | 'passodds'
  | 'dpodds'
  | 'come'
  | 'dontcome'
  | 'field'
  | `place-${number}`
  | `lay-${number}`
  | `odds-${number}`
  | `hard-${number}`
  | 'any7'
  | 'anycraps'
  | 'three'
  | 'aces'
  | 'yo'
  | 'boxcars'
  | 'horn'
  | 'ce'
  | 'hop'
  | 'small'
  | 'tall'
  | 'all';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpotDef {
  id: SpotId;
  /** Main rectangle: holds the lettering and the chips. */
  rect: Rect;
  /** Full tappable outline, when the area isn't a plain rectangle. */
  path?: string;
  /** Where the player's chips sit (default: centre of `rect`). */
  chip?: { x: number; y: number };
  /** Dice faces printed on the felt. */
  dice?: readonly [number, number];
  label: string;
  /** Secondary text drawn on the felt. */
  sub?: string;
  /** Spoken description of what the spot pays. */
  pays: string;
  /** Box number, hardway number, etc. */
  num?: number;
  /** Rendering style. */
  kind: 'line' | 'box' | 'strip' | 'field' | 'prop' | 'odds' | 'bonus';
}

/**
 * Layout viewBox (landscape). The felt is the right-hand end of a full-size
 * Las Vegas layout: propositions by the stickman on the left, the numbers
 * running out to Don't Come, and the line bets wrapping the corner.
 */
export const VIEW = { w: 1200, h: 520 } as const;

const X0 = 412,
  BOX_W = 96,
  X_DC = X0 + BOX_W * 6, // Don't Come
  X_DP = X_DC + 98, // Don't Pass, vertical run
  X_PASS = X_DP + 50, // Pass Line, vertical run
  X_END = X_PASS + 50,
  TOP = 14,
  Y_COME = 176,
  Y_FIELD = 276,
  Y_DP = 374,
  Y_PASS = 424,
  Y_END = 474,
  /** Centre of the corner the line bets wrap around. */
  CX = X_DP - 50;
const PROP_X = 14,
  PROP_W = 380;

export const BOX_CENTER = (n: number) => X0 + (BOX as readonly number[]).indexOf(n) * BOX_W + BOX_W / 2;
export const DC_RECT: Rect = { x: X_DC, y: TOP, w: 98, h: Y_COME - TOP };
/** Bonus tracker circles: total → centre x. */
export const BONUS_ROW = {
  y: 304,
  x: (n: number) => PROP_X + 22 + (n < 7 ? n - 2 : n - 3) * 37.3,
} as const;
/** Bare felt under the propositions, used for the roll result and history. */
export const MESSAGE: Rect = { x: PROP_X, y: 384, w: PROP_W, h: 122 };

const numberWord: Record<number, string> = { 4: '4', 5: '5', 6: 'SIX', 8: '8', 9: 'NINE', 10: '10' };

function build(): SpotDef[] {
  const s: SpotDef[] = [];
  BOX.forEach((n, i) => {
    const x = X0 + i * BOX_W;
    s.push({
      id: `lay-${n}`,
      rect: { x, y: TOP, w: BOX_W, h: 34 },
      label: `Lay ${n}`,
      sub: 'LAY',
      pays: BET_INFO.lay.pays,
      num: n,
      kind: 'strip',
    });
    s.push({
      id: `place-${n}`,
      rect: { x, y: 48, w: BOX_W, h: 92 },
      chip: { x: x + BOX_W / 2, y: 120 },
      label: numberWord[n],
      pays: `Place ${n} pays ${n === 4 || n === 10 ? '9 to 5' : n === 5 || n === 9 ? '7 to 5' : '7 to 6'}; buy pays true odds less 5% commission`,
      num: n,
      kind: 'box',
    });
    s.push({
      id: `odds-${n}`,
      rect: { x, y: 140, w: BOX_W, h: 36 },
      label: `Come odds ${n}`,
      sub: 'ODDS',
      pays: 'Odds on your Come or Don’t Come bet on this number, at true odds',
      num: n,
      kind: 'strip',
    });
  });
  s.push({
    id: 'dontcome',
    rect: DC_RECT,
    chip: { x: X_DC + 49, y: 152 },
    label: "Don't Come Bar",
    dice: [6, 6],
    pays: BET_INFO.dontcome.pays,
    kind: 'line',
  });
  s.push({
    id: 'come',
    rect: { x: X0, y: Y_COME, w: X_DP - X0, h: Y_FIELD - Y_COME },
    // Come wraps round the rounded end of the field, down to the Don't Pass bar.
    path: `M${X0},${Y_COME} H${X_DP} V${Y_DP - 50} A50,50 0 0 1 ${CX},${Y_DP} H911 A49,49 0 0 0 911,${Y_FIELD} H${X0} Z`,
    chip: { x: 960, y: Y_COME + 50 },
    label: 'COME',
    pays: BET_INFO.come.pays,
    kind: 'line',
  });
  s.push({
    id: 'field',
    rect: { x: X0, y: Y_FIELD, w: 548, h: Y_DP - Y_FIELD },
    path: `M${X0},${Y_FIELD} H911 A49,49 0 0 1 911,${Y_DP} H${X0} Z`,
    chip: { x: X0 + 274, y: Y_FIELD + 50 },
    label: 'FIELD',
    pays: '',
    kind: 'field',
  });
  s.push({
    id: 'dpodds',
    rect: { x: X0, y: Y_DP, w: 104, h: 50 },
    label: "Don't Pass odds",
    sub: 'LAY ODDS',
    pays: BET_INFO.dpodds.pays,
    kind: 'odds',
  });
  s.push({
    id: 'dontpass',
    rect: { x: X0 + 104, y: Y_DP, w: CX - X0 - 104, h: 50 },
    path: `M${X0 + 104},${Y_DP} H${CX} A50,50 0 0 0 ${X_DP},${Y_DP - 50} V${TOP} H${X_PASS} V${Y_DP - 50} A100,100 0 0 1 ${CX},${Y_PASS} H${X0 + 104} Z`,
    chip: { x: 960, y: Y_DP + 25 },
    label: "Don't Pass Bar",
    dice: [6, 6],
    pays: BET_INFO.dontpass.pays,
    kind: 'line',
  });
  s.push({
    id: 'pass',
    rect: { x: X0, y: Y_PASS, w: CX - X0, h: 50 },
    path: `M${X0},${Y_PASS} H${CX} A100,100 0 0 0 ${X_PASS},${Y_DP - 50} V${TOP} H${X_END} V${Y_DP - 50} A150,150 0 0 1 ${CX},${Y_END} H${X0} Z`,
    chip: { x: 960, y: Y_PASS + 25 },
    label: 'PASS LINE',
    pays: BET_INFO.pass.pays,
    kind: 'line',
  });
  s.push({
    id: 'passodds',
    rect: { x: X0, y: Y_END, w: CX - X0, h: 38 },
    chip: { x: 960, y: Y_END + 21 },
    label: 'Pass Line odds',
    sub: 'ODDS BEHIND THE LINE',
    pays: BET_INFO.passodds.pays,
    kind: 'odds',
  });

  // Propositions
  const prop = (
    id: SpotId,
    label: string,
    sub: string,
    [x, y, w, h]: readonly [number, number, number, number],
    more: Partial<SpotDef> = {},
  ) => {
    const type = id.split('-')[0] as BetType;
    s.push({
      id,
      label,
      sub,
      rect: { x: PROP_X + x, y, w, h },
      // Off to the side, so the odds stay readable under a bet.
      chip: { x: PROP_X + x + (w > 200 ? w - 110 : w - 21), y: y + h / 2 },
      pays: BET_INFO[type].pays,
      kind: 'prop',
      ...more,
    });
  };
  const q = PROP_W / 4,
    t = PROP_W / 3;
  prop('any7', 'Any Seven', '4 to 1', [0, TOP, PROP_W, 40]);
  ([4, 6, 8, 10] as const).forEach((n, i) =>
    prop(`hard-${n}`, `Hard ${n}`, `${HARD_PAY[n]} to 1`, [i * q, 54, q, 66], {
      num: n,
      dice: [n / 2, n / 2],
      pays: `Hard ${n} pays ${HARD_PAY[n]} to 1`,
    }),
  );
  prop('aces', 'Aces', '30 to 1', [0, 120, q, 66], { dice: [1, 1] });
  prop('three', 'Ace-Deuce', '15 to 1', [q, 120, q, 66], { dice: [1, 2] });
  prop('yo', 'Yo 11', '15 to 1', [q * 2, 120, q, 66], { dice: [5, 6] });
  prop('boxcars', 'Twelve', '30 to 1', [q * 3, 120, q, 66], { dice: [6, 6] });
  prop('anycraps', 'Any Craps', '7 to 1', [0, 186, PROP_W, 40]);
  prop('horn', 'Horn', '2 · 3 · 11 · 12', [0, 226, t, 52]);
  prop('ce', 'C & E', '3:1 · 7:1', [t, 226, t, 52]);
  prop('hop', 'Hop', '15:1 · 30:1', [t * 2, 226, t, 52]);
  const bonus = { kind: 'bonus' } as const;
  prop('small', 'Small', `${BONUS_PAY.small} to 1`, [0, 324, t, 50], bonus);
  prop('all', 'All', `${BONUS_PAY.all} to 1`, [t, 324, t, 50], bonus);
  prop('tall', 'Tall', `${BONUS_PAY.tall} to 1`, [t * 2, 324, t, 50], bonus);
  return s;
}

export const SPOTS: readonly SpotDef[] = build();
export const SPOT_BY_ID = new Map(SPOTS.map((s) => [s.id, s]));
export const spotDef = (id: SpotId): SpotDef => SPOT_BY_ID.get(id)!;

const FIELD_PAYS = (r: { fieldPays2: number; fieldPays12: number }) =>
  `Field: one roll. 3, 4, 9, 10 and 11 pay even money; 2 pays ${r.fieldPays2} to 1; 12 pays ${r.fieldPays12} to 1.`;
export const spotPays = (s: SpotDef, rules: { fieldPays2: number; fieldPays12: number }) =>
  s.id === 'field' ? FIELD_PAYS(rules) : s.pays;

/** Which spot a bet's chips sit on. Traveled come bets sit in the box; DC bets on the lay strip. */
export function spotOfBet(b: Bet): SpotId {
  switch (b.type) {
    case 'pass':
    case 'dontpass':
    case 'passodds':
    case 'dpodds':
    case 'field':
    case 'any7':
    case 'anycraps':
    case 'three':
    case 'aces':
    case 'yo':
    case 'boxcars':
    case 'horn':
    case 'ce':
    case 'hop':
    case 'small':
    case 'tall':
    case 'all':
      return b.type;
    case 'come':
      return b.num == null ? 'come' : `place-${b.num!}`;
    case 'dontcome':
      return b.num == null ? 'dontcome' : `lay-${b.num!}`;
    case 'comeodds':
    case 'dcodds':
      return `odds-${b.num!}`;
    case 'place':
    case 'buy':
      return `place-${b.num!}`;
    case 'lay':
      return `lay-${b.num!}`;
    case 'hard':
      return `hard-${b.num!}`;
  }
}

/** Short chip-stack caption for a bet type when several share a spot. */
export const betTag = (t: BetType): string =>
  ({ come: 'C', dontcome: 'DC', comeodds: 'odds', dcodds: 'odds', buy: 'BUY', place: '', lay: 'LAY' })[
    t as string
  ] ?? '';

/** Spots that win (or are hit) on this throw, for highlighting. */
export function hitSpots(
  d1: number,
  d2: number,
  phaseBefore: 'comeout' | 'point',
  pointBefore: number | null,
): Set<SpotId> {
  const s = d1 + d2;
  const out = new Set<SpotId>();
  if ((BOX as readonly number[]).includes(s)) {
    out.add(`place-${s}`);
    out.add(`odds-${s}`);
  }
  if ([2, 3, 4, 9, 10, 11, 12].includes(s)) out.add('field');
  if (s === 7) out.add('any7');
  if ([2, 3, 12].includes(s)) {
    out.add('anycraps');
    out.add('ce');
  }
  if (s === 11) out.add('ce');
  if ([2, 3, 11, 12].includes(s)) out.add('horn');
  if (s === 2) out.add('aces');
  if (s === 3) out.add('three');
  if (s === 11) out.add('yo');
  if (s === 12) out.add('boxcars');
  if (d1 === d2 && [4, 6, 8, 10].includes(s)) out.add(`hard-${s}`);
  if (phaseBefore === 'comeout') {
    if (s === 7 || s === 11) out.add('pass');
    if (s === 2 || s === 3) out.add('dontpass');
  } else {
    if (s === pointBefore) out.add('pass');
    if (s === 7) {
      out.add('dontpass');
      out.add('dontcome');
    }
  }
  if (phaseBefore === 'point') {
    if (s === 7 || s === 11) out.add('come');
    if (s === 2 || s === 3) out.add('dontcome');
  }
  return out;
}
