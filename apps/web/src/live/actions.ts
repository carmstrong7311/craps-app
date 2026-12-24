import {
  BOX,
  betUnit,
  isBonus,
  r2,
  scaleUnit,
  type Bet,
  type BetError,
  type BetOpts,
  type BetType,
  type Hand,
} from '@craps/engine';
import { spotOfBet, type SpotId } from './spots';

export type UndoEntry = { kind: 'new'; bet: Bet } | { kind: 'press'; bet: Bet; amount: number };

export interface Outcome {
  ok: boolean;
  /** Error to show inline / as a toast. */
  error?: string;
  /** Informational note (e.g. auto-rounded). */
  note?: string;
  undo?: UndoEntry;
  /** Several chip moves made by one button. */
  undos?: UndoEntry[];
}

const money = (n: number) => '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
const fail = (error: string): Outcome => ({ ok: false, error });

/** The bet type a tap on this spot creates. */
function spotTarget(
  hand: Hand,
  spot: SpotId,
  hop?: readonly [number, number],
): { type: BetType; opts: BetOpts; existing: Bet | null } | { error: string } {
  const live = (p: (b: Bet) => boolean) => hand.live(p)[0] ?? null;
  const [kind, numS] = spot.split('-');
  const num = numS ? Number(numS) : undefined;
  switch (kind) {
    case 'pass':
    case 'dontpass': {
      const b = live((x) => x.type === kind);
      if (b && b.point != null)
        return {
          error:
            kind === 'pass'
              ? "You can't add to a Pass Line bet once the point is set. Add odds behind the line instead."
              : "Don't Pass bets can't be increased once the point is set.",
        };
      return { type: kind, opts: {}, existing: b };
    }
    case 'passodds':
    case 'dpodds':
      if (hand.phase !== 'point') return { error: 'Odds go behind the line once a point is set.' };
      return {
        type: kind,
        opts: { point: hand.point },
        existing: live((x) => x.type === kind && x.point === hand.point),
      };
    case 'come':
    case 'dontcome':
      return { type: kind, opts: {}, existing: live((x) => x.type === kind && x.num == null) };
    case 'place':
      return {
        type: 'place',
        opts: { num },
        existing: live((x) => (x.type === 'place' || x.type === 'buy') && x.num === num),
      };
    case 'lay':
      return { type: 'lay', opts: { num }, existing: live((x) => x.type === 'lay' && x.num === num) };
    case 'hard':
      return { type: 'hard', opts: { num }, existing: live((x) => x.type === 'hard' && x.num === num) };
    case 'odds': {
      if (hand.live((x) => x.type === 'come' && x.num === num).length)
        return {
          type: 'comeodds',
          opts: { num, working: false },
          existing: live((x) => x.type === 'comeodds' && x.num === num),
        };
      if (hand.live((x) => x.type === 'dontcome' && x.num === num).length)
        return { type: 'dcodds', opts: { num }, existing: live((x) => x.type === 'dcodds' && x.num === num) };
      return { error: "Odds go on a Come or Don't Come bet that has moved to this number." };
    }
    case 'hop':
      if (!hop) return { error: 'Pick a dice combination to hop.' };
      return {
        type: 'hop',
        opts: { hop },
        existing: live((x) => x.type === 'hop' && x.hop![0] === hop[0] && x.hop![1] === hop[1]),
      };
    default:
      return { type: kind as BetType, opts: {}, existing: live((x) => x.type === kind) };
  }
}

/** Nearest legal amounts to try, closest first. */
function candidates(
  hand: Hand,
  type: BetType,
  amount: number,
  num: number | null | undefined,
  err: BetError,
): number[] {
  if ((err.code === 'odds-exceeded' || err.code === 'above-max') && err.suggested) {
    const u =
      type === 'comeodds' || type === 'passodds' || type === 'dpodds' || type === 'dcodds'
        ? scaleUnit(type, num)
        : betUnit(type, num);
    return [Math.floor(err.suggested / u) * u, Math.floor(err.suggested)].filter((x) => x > 0);
  }
  if (err.code !== 'bad-unit' && err.code !== 'below-min') return [];
  const u = betUnit(type, num);
  const down = Math.floor(amount / u) * u,
    up = Math.ceil(amount / u) * u;
  const min = hand.rules.tableMin;
  const minUp = Math.ceil(min / u) * u;
  return [...new Set([down, up, minUp])]
    .filter((x) => x > 0)
    .sort((a, b) => Math.abs(a - amount) - Math.abs(b - amount) || b - a);
}

/** Tap a spot with the selected chip: make a new bet or add to the existing one. */
export function tapSpot(
  hand: Hand,
  spot: SpotId,
  chip: number,
  autoRound: boolean,
  hop?: readonly [number, number],
): Outcome {
  const t = spotTarget(hand, spot, hop);
  if ('error' in t) return fail(t.error);
  if (t.existing) return addTo(hand, t.existing, chip, autoRound);
  const num = t.opts.num ?? t.opts.point;
  const first = hand.placeBet(t.type, chip, t.opts);
  if (first.ok) return { ok: true, undo: { kind: 'new', bet: first.bet } };
  if (autoRound)
    for (const c of candidates(hand, t.type, chip, num, first.error)) {
      const a = hand.placeBet(t.type, c, t.opts);
      if (a.ok)
        return {
          ok: true,
          note: `Rounded to ${money(c)}: ${first.error.message}`,
          undo: { kind: 'new', bet: a.bet },
        };
    }
  return fail(first.error.message);
}

/** Add `add` to a live bet, auto-rounding the new total if allowed. */
export function addTo(hand: Hand, bet: Bet, add: number, autoRound: boolean): Outcome {
  const r = hand.tryPress(bet, add);
  if (r.ok) return { ok: true, undo: { kind: 'press', bet, amount: r2(add) } };
  if (autoRound) {
    const num = bet.type === 'passodds' || bet.type === 'dpodds' ? bet.point : bet.num;
    const totals = candidates(hand, bet.type, bet.amount + add, num, {
      ...r.error,
      suggested: r.error.suggested !== undefined ? bet.amount + r.error.suggested : undefined,
    });
    for (const total of totals) {
      const a = r2(total - bet.amount);
      if (a <= 0) continue;
      if (hand.tryPress(bet, a).ok)
        return {
          ok: true,
          note: `Added ${money(a)}: ${r.error.message}`,
          undo: { kind: 'press', bet, amount: a },
        };
    }
  }
  return fail(r.error.message);
}

/** Reverse one chip action (same roll only). */
export function undo(hand: Hand, u: UndoEntry): boolean {
  if (!u.bet.live || !hand.bets.includes(u.bet)) return false;
  if (u.kind === 'new') {
    hand.takeDown(u.bet);
    return true;
  }
  u.bet.amount = r2(u.bet.amount - u.amount);
  hand.bankroll = r2(hand.bankroll + u.amount);
  return true;
}

/** Take down every removable bet. Returns how many came down. */
export function clearAll(hand: Hand): number {
  let n = 0;
  for (const b of hand.live()) if (!hand.checkRemove(b) && hand.remove(b).ok) n++;
  return n;
}

/** One betting unit for presses: the smallest legal bet of that kind at this table. */
export function pressUnit(hand: Hand, b: Bet): number {
  const u = betUnit(b.type, b.num);
  if (['passodds', 'dpodds', 'comeodds', 'dcodds'].includes(b.type)) {
    const flat = hand.live((x) =>
      b.type === 'passodds'
        ? x.type === 'pass'
        : b.type === 'dpodds'
          ? x.type === 'dontpass'
          : b.type === 'comeodds'
            ? x.type === 'come' && x.num === b.num
            : x.type === 'dontcome' && x.num === b.num,
    )[0];
    return flat ? flat.amount : hand.rules.tableMin;
  }
  if (
    [
      'hard',
      'yo',
      'boxcars',
      'any7',
      'anycraps',
      'three',
      'aces',
      'horn',
      'ce',
      'hop',
      'small',
      'tall',
      'all',
    ].includes(b.type)
  )
    return Math.max(u, Math.ceil(hand.rules.propMin / u) * u);
  return Math.ceil(hand.rules.tableMin / u) * u;
}

export const pressOne = (hand: Hand, b: Bet, autoRound: boolean) =>
  addTo(hand, b, pressUnit(hand, b), autoRound);
/** Full press: double the bet (rounded to a legal amount). */
export const fullPress = (hand: Hand, b: Bet, autoRound: boolean) => addTo(hand, b, b.amount, autoRound);

/** Fill the odds behind the line / on a come number up to the table limit. */
export function maxOdds(hand: Hand, spot: 'passodds' | 'dpodds' | `odds-${number}`): Outcome {
  const t = spotTarget(hand, spot);
  if ('error' in t) return fail(t.error);
  const key = (t.type === 'passodds' || t.type === 'dpodds' ? t.opts.point : t.opts.num)!;
  const room = hand.oddsRoom(t.type, key);
  const u = scaleUnit(t.type, key);
  const amt = Math.min(
    Math.floor(room / u) * u || Math.floor(room),
    Math.floor(hand.bankroll / u) * u || Math.floor(hand.bankroll),
  );
  if (amt <= 0) return fail(room <= 0 ? 'Odds are already at the table limit.' : 'Not enough chips.');
  if (t.existing) return addTo(hand, t.existing, amt, false);
  const a = hand.placeBet(t.type, amt, t.opts);
  return a.ok ? { ok: true, undo: { kind: 'new', bet: a.bet } } : fail(a.error.message);
}

// ---- Table buttons -------------------------------------------------------------

/** What a tap on the layout does. */
export type TapMode = 'bet' | 'buy' | 'press' | 'down';

/** Buy a number, or switch an existing place bet on it to a buy bet. */
export function buyNumber(hand: Hand, num: number, chip: number, autoRound: boolean): Outcome {
  const b = hand.live((x) => (x.type === 'place' || x.type === 'buy') && x.num === num)[0];
  if (b?.type === 'buy') return addTo(hand, b, chip, autoRound);
  if (b) {
    const r = hand.convert(b, 'buy');
    return r.ok ? { ok: true, note: `Your ${num} is now a buy bet.` } : fail(r.error.message);
  }
  let a = hand.placeBet('buy', chip, { num });
  let note: string | undefined;
  if (!a.ok && a.error.code === 'below-min' && autoRound) {
    note = `Rounded to ${money(hand.rules.tableMin)}: ${a.error.message}`;
    a = hand.placeBet('buy', hand.rules.tableMin, { num });
  }
  return a.ok ? { ok: true, note, undo: { kind: 'new', bet: a.bet } } : fail(a.error.message);
}

/** Double every bet on a spot. */
export function pressSpot(hand: Hand, spot: SpotId, autoRound: boolean): Outcome {
  const bets = hand.live((b) => spotOfBet(b) === spot);
  if (!bets.length) return fail('Press: tap one of your bets to double it.');
  const undos: UndoEntry[] = [];
  let error: string | undefined, note: string | undefined;
  for (const b of bets) {
    if ((b.type === 'pass' || b.type === 'dontpass') && b.point != null)
      error ??= "Line bets can't be increased once the point is set.";
    else if ((b.type === 'come' || b.type === 'dontcome') && b.num != null)
      error ??= "Come bets can't be increased once they have moved to a number.";
    else {
      const r = fullPress(hand, b, autoRound);
      if (r.undo) undos.push(r.undo);
      note ??= r.note;
      error ??= r.error;
    }
  }
  return undos.length ? { ok: true, note, undos } : fail(error!);
}

/** Take down every removable bet on a spot. */
export function takeDownSpot(hand: Hand, spot: SpotId): Outcome {
  const bets = hand.live((b) => spotOfBet(b) === spot);
  if (!bets.length) return fail('Take down: tap one of your bets to pick it up.');
  const results = bets.map((b) => hand.remove(b));
  const bad = results.find((r) => !r.ok);
  return results.some((r) => r.ok) ? { ok: true } : fail(bad && !bad.ok ? bad.error.message : '');
}

/** Take (or lay) maximum odds behind every line and come bet that can have them. */
export function oddsOnEverything(hand: Hand): Outcome {
  const has = (type: BetType, key: 'num' | 'point') => (n: number) =>
    hand.live((b) => b.type === type && b[key] === n).length > 0;
  const spots: ('passodds' | 'dpodds' | `odds-${number}`)[] = [];
  for (const n of BOX) {
    if (has('pass', 'point')(n)) spots.push('passodds');
    if (has('dontpass', 'point')(n)) spots.push('dpodds');
    if (has('come', 'num')(n) || has('dontcome', 'num')(n)) spots.push(`odds-${n}`);
  }
  if (!spots.length) return fail("Odds need a line bet with a point on, or a Come bet that's on a number.");
  const undos: UndoEntry[] = [];
  let error: string | undefined;
  for (const spot of spots) {
    const r = maxOdds(hand, spot);
    if (r.undo) undos.push(r.undo);
    error ??= r.error;
  }
  return undos.length ? { ok: true, undos } : fail(error!);
}

/** Place the chip on every number that isn't covered yet (the point is skipped if you're on the line). */
export function placeAcross(hand: Hand, chip: number): Outcome {
  const covered = (n: number) =>
    hand.live((b) => (b.type === 'place' || b.type === 'buy') && b.num === n).length > 0 ||
    (n === hand.point && hand.live((b) => b.type === 'pass').length > 0);
  const open = BOX.filter((n) => !covered(n));
  if (!open.length) return fail('Every number is already covered.');
  const undos: UndoEntry[] = [];
  let error: string | undefined;
  for (const n of open) {
    const r = tapSpot(hand, `place-${n}`, chip, true);
    if (r.undo) undos.push(r.undo);
    else error ??= r.error;
  }
  if (!undos.length) return fail(error!);
  const total = r2(undos.reduce((a, u) => a + u.bet.amount, 0));
  const partial = undos.length < open.length ? ` (${undos.length} of ${open.length} numbers: ${error})` : '';
  return { ok: true, note: `${money(total)} across${partial}`, undos };
}

/** Turn place, buy, hardway and come-odds bets on or off for the come-out, together. */
export function toggleWorking(hand: Hand): Outcome {
  const bets = hand.live((b) => ['place', 'buy', 'hard', 'comeodds'].includes(b.type));
  if (!bets.length) return fail('On/Off is for place, buy, hardway and come-odds bets.');
  const isOn = (b: Bet) =>
    b.type === 'hard' ? (b.working ?? hand.rules.hardwayWorkingOnComeout) : !!b.working;
  const on = !bets.some(isOn);
  for (const b of bets) hand.setWorking(b, on);
  return { ok: true, note: `Your number bets are ${on ? 'ON' : 'OFF'} for come-out rolls.` };
}

/** Bets grouped by the spot they sit on. */
export function betsBySpot(hand: Hand): Map<SpotId, Bet[]> {
  const m = new Map<SpotId, Bet[]>();
  for (const b of hand.live()) {
    const s = spotOfBet(b);
    const arr = m.get(s);
    if (arr) arr.push(b);
    else m.set(s, [b]);
  }
  return m;
}

// ---- Rebet -------------------------------------------------------------------

export interface RebetItem {
  type: BetType;
  amount: number;
  num?: number | null;
  hop?: readonly [number, number];
  working?: boolean;
}

const REBET_TYPES: BetType[] = [
  'pass',
  'dontpass',
  'field',
  'place',
  'buy',
  'lay',
  'hard',
  'any7',
  'anycraps',
  'three',
  'aces',
  'yo',
  'boxcars',
  'horn',
  'ce',
  'hop',
  'small',
  'tall',
  'all',
];

/** The bets a player had down for a come-out roll (repeatable ones only). */
export function rebetSnapshot(hand: Hand): RebetItem[] {
  return hand
    .live(
      (b) =>
        REBET_TYPES.includes(b.type) &&
        !(b.type === 'pass' && b.point != null) &&
        !(b.type === 'dontpass' && b.point != null),
    )
    .map((b) => ({ type: b.type, amount: b.amount, num: b.num, hop: b.hop, working: b.working }));
}

/** Re-place the snapshot's bets that aren't already down. */
export function applyRebet(
  hand: Hand,
  items: readonly RebetItem[],
): { placed: UndoEntry[]; failed: string[] } {
  const placed: UndoEntry[] = [],
    failed: string[] = [];
  for (const it of items) {
    const exists = hand.live(
      (b) =>
        b.type === it.type &&
        (b.num ?? null) === (it.num ?? null) &&
        (it.type !== 'hop' || (b.hop![0] === it.hop![0] && b.hop![1] === it.hop![1])),
    ).length;
    if (exists) continue;
    if (isBonus(it.type) && hand.hits.size) continue; // waits for the next 7
    const opts: BetOpts = {};
    if (it.num != null) opts.num = it.num;
    if (it.hop) opts.hop = it.hop;
    if (it.working !== undefined) opts.working = it.working;
    const a = hand.placeBet(it.type, it.amount, opts);
    if (a.ok) placed.push({ kind: 'new', bet: a.bet });
    else failed.push(a.error.message);
  }
  return { placed, failed };
}
