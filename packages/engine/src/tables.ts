/** Box numbers. */
export const BOX = [4, 5, 6, 8, 9, 10] as const;
export type BoxNumber = (typeof BOX)[number];
export type HardNumber = 4 | 6 | 8 | 10;

/** Place bets pay 9:5 on 4/10, 7:5 on 5/9, 7:6 on 6/8. */
export const PLACE_PAY: Readonly<Record<number, number>> = {
  4: 9 / 5,
  5: 7 / 5,
  6: 7 / 6,
  8: 7 / 6,
  9: 7 / 5,
  10: 9 / 5,
};
/** True odds for taking odds (and for buy bets). */
export const ODDS_PAY: Readonly<Record<number, number>> = {
  4: 2,
  5: 3 / 2,
  6: 6 / 5,
  8: 6 / 5,
  9: 3 / 2,
  10: 2,
};
/** True odds for laying odds (and for lay bets). */
export const LAY_PAY: Readonly<Record<number, number>> = {
  4: 1 / 2,
  5: 2 / 3,
  6: 5 / 6,
  8: 5 / 6,
  9: 2 / 3,
  10: 1 / 2,
};
/** Hardway payouts (to 1). */
export const HARD_PAY: Readonly<Record<number, number>> = { 4: 7, 6: 9, 8: 9, 10: 7 };
/** Bonus bets: the totals that must all roll before a 7. */
export const BONUS_NUMBERS = {
  small: [2, 3, 4, 5, 6],
  tall: [8, 9, 10, 11, 12],
  all: [2, 3, 4, 5, 6, 8, 9, 10, 11, 12],
} as const;
export type BonusType = keyof typeof BONUS_NUMBERS;
/** Bonus payouts (to 1): 35 for 1 on Small and Tall, 176 for 1 on All. */
export const BONUS_PAY: Readonly<Record<BonusType, number>> = { small: 34, tall: 34, all: 175 };
export const isBonus = (t: string): t is BonusType => t === 'small' || t === 'tall' || t === 'all';
/** Legal place-bet units. */
export const UNIT: Readonly<Record<number, number>> = { 4: 5, 5: 5, 6: 6, 8: 6, 9: 5, 10: 5 };
/** Sister numbers. */
export const SISTER: Readonly<Record<number, number>> = { 4: 10, 10: 4, 5: 9, 9: 5, 6: 8, 8: 6 };

/** 5% commission on buy/lay wins, floored, $1 minimum. */
export const vig = (x: number): number => Math.max(1, Math.floor(0.05 * x));
/** Round to cents. */
export const r2 = (x: number): number => Math.round(x * 100) / 100;

export const isBox = (n: unknown): n is BoxNumber =>
  n === 4 || n === 5 || n === 6 || n === 8 || n === 9 || n === 10;
