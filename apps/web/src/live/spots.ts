import { BET_INFO, BOX, type Bet, type BetType } from '@craps/engine';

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
  | 'hop';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpotDef {
  id: SpotId;
  rect: Rect;
  label: string;
  /** Secondary text drawn on the felt. */
  sub?: string;
  /** Spoken description of what the spot pays. */
  pays: string;
  /** Box number, hardway number, etc. */
  num?: number;
  /** Rendering style. */
  kind: 'line' | 'box' | 'strip' | 'field' | 'prop' | 'odds';
}

/** Layout viewBox (landscape-first). */
export const VIEW = { w: 1000, h: 500 } as const;

const BOX_X0 = 110,
  BOX_W = 98;
const PROP_X = 712,
  PROP_W = 278;

const numberWord: Record<number, string> = { 4: '4', 5: '5', 6: 'SIX', 8: '8', 9: 'NINE', 10: '10' };

function build(): SpotDef[] {
  const s: SpotDef[] = [];
  BOX.forEach((n, i) => {
    const x = BOX_X0 + i * BOX_W;
    s.push({
      id: `lay-${n}`,
      rect: { x, y: 14, w: BOX_W, h: 28 },
      label: `Lay ${n}`,
      sub: 'LAY',
      pays: BET_INFO.lay.pays,
      num: n,
      kind: 'strip',
    });
    s.push({
      id: `place-${n}`,
      rect: { x, y: 42, w: BOX_W, h: 96 },
      label: numberWord[n],
      pays: `Place ${n} pays ${n === 4 || n === 10 ? '9 to 5' : n === 5 || n === 9 ? '7 to 5' : '7 to 6'}; buy pays true odds less 5% commission`,
      num: n,
      kind: 'box',
    });
    s.push({
      id: `odds-${n}`,
      rect: { x, y: 138, w: BOX_W, h: 28 },
      label: `Come odds ${n}`,
      sub: 'ODDS',
      pays: 'Odds on your Come or Don’t Come bet on this number, at true odds',
      num: n,
      kind: 'strip',
    });
  });
  s.push({
    id: 'dontcome',
    rect: { x: 14, y: 14, w: 92, h: 152 },
    label: "DON'T COME",
    sub: 'BAR 12',
    pays: BET_INFO.dontcome.pays,
    kind: 'line',
  });
  s.push({
    id: 'come',
    rect: { x: BOX_X0, y: 174, w: BOX_W * 6, h: 80 },
    label: 'COME',
    pays: BET_INFO.come.pays,
    kind: 'line',
  });
  s.push({
    id: 'field',
    rect: { x: BOX_X0, y: 260, w: BOX_W * 6, h: 74 },
    label: 'FIELD',
    sub: '2 · 3 · 4 · 9 · 10 · 11 · 12',
    pays: '',
    kind: 'field',
  });
  s.push({
    id: 'dontpass',
    rect: { x: BOX_X0, y: 340, w: 440, h: 40 },
    label: "DON'T PASS BAR",
    sub: 'BAR 12',
    pays: BET_INFO.dontpass.pays,
    kind: 'line',
  });
  s.push({
    id: 'dpodds',
    rect: { x: BOX_X0 + 440, y: 340, w: BOX_W * 6 - 440, h: 40 },
    label: "DON'T ODDS",
    pays: BET_INFO.dpodds.pays,
    kind: 'odds',
  });
  s.push({
    id: 'pass',
    rect: { x: 14, y: 386, w: BOX_W * 6 + 96, h: 54 },
    label: 'PASS LINE',
    pays: BET_INFO.pass.pays,
    kind: 'line',
  });
  s.push({
    id: 'passodds',
    rect: { x: BOX_X0, y: 444, w: BOX_W * 6, h: 42 },
    label: 'PASS ODDS',
    sub: 'behind the line',
    pays: BET_INFO.passodds.pays,
    kind: 'odds',
  });

  // Proposition panel
  const hw = PROP_W / 2;
  (
    [
      [4, 0, 0, '2·2', '7 to 1'],
      [10, 1, 0, '5·5', '7 to 1'],
      [6, 0, 1, '3·3', '9 to 1'],
      [8, 1, 1, '4·4', '9 to 1'],
    ] as const
  ).forEach(([n, cx, cy, faces, pays]) =>
    s.push({
      id: `hard-${n}`,
      rect: { x: PROP_X + cx * hw, y: 14 + cy * 50, w: hw, h: 50 },
      label: `HARD ${n}`,
      sub: `${faces} · ${pays}`,
      pays: `Hard ${n} pays ${pays}`,
      num: n,
      kind: 'prop',
    }),
  );
  s.push({
    id: 'any7',
    rect: { x: PROP_X, y: 120, w: PROP_W, h: 40 },
    label: 'ANY SEVEN',
    sub: '4 to 1',
    pays: BET_INFO.any7.pays,
    kind: 'prop',
  });
  const q = PROP_W / 4;
  (
    [
      ['aces', 'ACES', '1·1 · 30:1'],
      ['three', 'ACE-DEUCE', '1·2 · 15:1'],
      ['yo', 'YO 11', '5·6 · 15:1'],
      ['boxcars', 'TWELVE', '6·6 · 30:1'],
    ] as const
  ).forEach(([id, label, sub], i) =>
    s.push({
      id,
      rect: { x: PROP_X + i * q, y: 166, w: q, h: 60 },
      label,
      sub,
      pays: BET_INFO[id].pays,
      kind: 'prop',
    }),
  );
  s.push({
    id: 'anycraps',
    rect: { x: PROP_X, y: 232, w: PROP_W, h: 40 },
    label: 'ANY CRAPS',
    sub: '7 to 1',
    pays: BET_INFO.anycraps.pays,
    kind: 'prop',
  });
  s.push({
    id: 'horn',
    rect: { x: PROP_X, y: 278, w: hw, h: 50 },
    label: 'HORN',
    sub: '2·3·11·12',
    pays: BET_INFO.horn.pays,
    kind: 'prop',
  });
  s.push({
    id: 'ce',
    rect: { x: PROP_X + hw, y: 278, w: hw, h: 50 },
    label: 'C & E',
    sub: '3:1 · 7:1',
    pays: BET_INFO.ce.pays,
    kind: 'prop',
  });
  s.push({
    id: 'hop',
    rect: { x: PROP_X, y: 334, w: PROP_W, h: 46 },
    label: 'HOP BETS',
    sub: 'easy 15:1 · hard 30:1',
    pays: BET_INFO.hop.pays,
    kind: 'prop',
  });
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
