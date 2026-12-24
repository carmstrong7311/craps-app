import { BONUS_PAY } from './tables';
import type { BetType } from './types';

export type BetFamily = 'line' | 'come' | 'odds' | 'box' | 'hard' | 'field' | 'prop' | 'bonus';

export interface BetInfo {
  type: BetType;
  label: string;
  family: BetFamily;
  /** One-roll bets resolve on the very next throw. */
  oneRoll: boolean;
  /** Short payout description for the UI. */
  pays: string;
}

/** "15 to 1 (16 for 1)". `to` is the net profit per $1 wagered. */
export function toAndFor(to: number): string {
  const f = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/0+$/, ''));
  return `${f(to)} to 1 (${f(to + 1)} for 1)`;
}

/** Payout "to 1" for the fixed-odds one-roll propositions. */
export const PROP_PAY = {
  any7: 4,
  anycraps: 7,
  three: 15,
  aces: 30,
  yo: 15,
  boxcars: 30,
  hopEasy: 15,
  hopHard: 30,
  /** Horn: per quarter of the bet. */
  hornTwelveOrTwo: 30,
  hornThreeOrEleven: 15,
  /** C&E: on the whole bet. */
  ceCraps: 3,
  ceEleven: 7,
} as const;

export const BET_INFO: Readonly<Record<BetType, BetInfo>> = {
  pass: { type: 'pass', label: 'Pass Line', family: 'line', oneRoll: false, pays: '1 to 1' },
  dontpass: { type: 'dontpass', label: "Don't Pass", family: 'line', oneRoll: false, pays: '1 to 1, bar 12' },
  passodds: {
    type: 'passodds',
    label: 'Pass Odds',
    family: 'odds',
    oneRoll: false,
    pays: 'True odds: 2:1 on 4/10, 3:2 on 5/9, 6:5 on 6/8',
  },
  dpodds: {
    type: 'dpodds',
    label: "Don't Pass Odds",
    family: 'odds',
    oneRoll: false,
    pays: 'True odds: 1:2 vs 4/10, 2:3 vs 5/9, 5:6 vs 6/8',
  },
  come: { type: 'come', label: 'Come', family: 'come', oneRoll: false, pays: '1 to 1' },
  dontcome: { type: 'dontcome', label: "Don't Come", family: 'come', oneRoll: false, pays: '1 to 1, bar 12' },
  comeodds: { type: 'comeodds', label: 'Come Odds', family: 'odds', oneRoll: false, pays: 'True odds' },
  dcodds: { type: 'dcodds', label: "Don't Come Odds", family: 'odds', oneRoll: false, pays: 'True odds' },
  place: {
    type: 'place',
    label: 'Place',
    family: 'box',
    oneRoll: false,
    pays: '9:5 on 4/10, 7:5 on 5/9, 7:6 on 6/8',
  },
  buy: { type: 'buy', label: 'Buy', family: 'box', oneRoll: false, pays: 'True odds less commission' },
  lay: { type: 'lay', label: 'Lay', family: 'box', oneRoll: false, pays: 'True odds less commission' },
  hard: {
    type: 'hard',
    label: 'Hardway',
    family: 'hard',
    oneRoll: false,
    pays: '7 to 1 on hard 4/10, 9 to 1 on hard 6/8',
  },
  field: { type: 'field', label: 'Field', family: 'field', oneRoll: true, pays: '1 to 1; 2 and 12 pay more' },
  yo: { type: 'yo', label: 'Yo (11)', family: 'prop', oneRoll: true, pays: toAndFor(PROP_PAY.yo) },
  boxcars: {
    type: 'boxcars',
    label: 'Twelve',
    family: 'prop',
    oneRoll: true,
    pays: toAndFor(PROP_PAY.boxcars),
  },
  any7: { type: 'any7', label: 'Any Seven', family: 'prop', oneRoll: true, pays: toAndFor(PROP_PAY.any7) },
  anycraps: {
    type: 'anycraps',
    label: 'Any Craps',
    family: 'prop',
    oneRoll: true,
    pays: toAndFor(PROP_PAY.anycraps),
  },
  three: {
    type: 'three',
    label: 'Ace-Deuce (3)',
    family: 'prop',
    oneRoll: true,
    pays: toAndFor(PROP_PAY.three),
  },
  aces: { type: 'aces', label: 'Aces (2)', family: 'prop', oneRoll: true, pays: toAndFor(PROP_PAY.aces) },
  horn: {
    type: 'horn',
    label: 'Horn',
    family: 'prop',
    oneRoll: true,
    pays: 'Split 4 ways on 2, 3, 11, 12: 2/12 pay 30 to 1, 3/11 pay 15 to 1 on their quarter; the other quarters lose',
  },
  ce: {
    type: 'ce',
    label: 'C & E',
    family: 'prop',
    oneRoll: true,
    pays: 'Craps pays 3 to 1, 11 pays 7 to 1 (on the whole bet)',
  },
  hop: {
    type: 'hop',
    label: 'Hop',
    family: 'prop',
    oneRoll: true,
    pays: `Easy hop ${toAndFor(PROP_PAY.hopEasy)}; hard hop ${toAndFor(PROP_PAY.hopHard)}`,
  },
  small: {
    type: 'small',
    label: 'All Small',
    family: 'bonus',
    oneRoll: false,
    pays: `2, 3, 4, 5 and 6 all roll before a 7: ${toAndFor(BONUS_PAY.small)}`,
  },
  tall: {
    type: 'tall',
    label: 'All Tall',
    family: 'bonus',
    oneRoll: false,
    pays: `8, 9, 10, 11 and 12 all roll before a 7: ${toAndFor(BONUS_PAY.tall)}`,
  },
  all: {
    type: 'all',
    label: 'Make Them All',
    family: 'bonus',
    oneRoll: false,
    pays: `Every number except 7 rolls before a 7: ${toAndFor(BONUS_PAY.all)}`,
  },
};

export const ONE_ROLL_TYPES: readonly BetType[] = (Object.keys(BET_INFO) as BetType[]).filter(
  (t) => BET_INFO[t].oneRoll,
);

/** Types limited by `propMin` rather than `tableMin`. */
export const PROP_MIN_TYPES: readonly BetType[] = [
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
];

/** Types limited by `tableMin`. Odds have no minimum. */
export const TABLE_MIN_TYPES: readonly BetType[] = [
  'pass',
  'dontpass',
  'come',
  'dontcome',
  'field',
  'place',
  'buy',
  'lay',
];

export const ODDS_TYPES: readonly BetType[] = ['passodds', 'dpodds', 'comeodds', 'dcodds'];
