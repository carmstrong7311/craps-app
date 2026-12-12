/** Odds limits. '345x' is 3x on 4/10, 4x on 5/9, 5x on 6/8. */
export type OddsMax = '1x' | '2x' | '345x' | '5x' | '10x' | '100x';

export const ODDS_OPTIONS: readonly OddsMax[] = ['1x', '2x', '345x', '5x', '10x', '100x'];
export const TABLE_MIN_OPTIONS: readonly number[] = [5, 10, 15, 25, 50, 100];

export interface TableRules {
  /** Minimum for line, come, field, place, buy and lay bets. */
  tableMin: number;
  /**
   * Maximum per bet (odds are limited by `oddsMax` instead). `null` means
   * 1000x the table minimum ($5,000 at a $5 table, $25,000 at $25).
   */
  tableMax: number | null;
  oddsMax: OddsMax;
  /** Field pays this many to 1 on a 2. */
  fieldPays2: number;
  /** Field pays this many to 1 on a 12. */
  fieldPays12: number;
  /** Commission on buy wins (charged on the wager), floored, $1 minimum. */
  buyVig: number;
  /** Commission on lay wins (charged on the win), floored, $1 minimum. */
  layVig: number;
  /** Hardways work on the come-out unless the player turns them off. */
  hardwayWorkingOnComeout: boolean;
  /** Minimum for hardways and one-roll proposition bets. */
  propMin: number;
}

export const DEFAULT_RULES: Readonly<TableRules> = Object.freeze({
  tableMin: 25,
  tableMax: null,
  oddsMax: '345x',
  fieldPays2: 2,
  fieldPays12: 3,
  buyVig: 0.05,
  layVig: 0.05,
  hardwayWorkingOnComeout: false,
  propMin: 1,
});

export const TABLE_MAX_MULTIPLE = 1000;

/** Effective per-bet maximum. */
export const tableMaxOf = (r: Pick<TableRules, 'tableMin' | 'tableMax'>): number =>
  r.tableMax ?? r.tableMin * TABLE_MAX_MULTIPLE;

/**
 * The prototype's implicit rules: the defaults with no table maximum (one
 * strategy presses a bet past $25,000 on a hot shooter). Golden tests run
 * under these rules.
 */
export const PROTOTYPE_RULES: Readonly<TableRules> = Object.freeze({ ...DEFAULT_RULES, tableMax: Infinity });

export function withDefaults(rules?: Partial<TableRules> | null): TableRules {
  return { ...DEFAULT_RULES, ...(rules ?? {}) };
}

/** Maximum take-odds wager as a multiple of the flat bet, for point `num`. */
export function oddsMultiple(oddsMax: OddsMax, num: number): number {
  switch (oddsMax) {
    case '1x':
      return 1;
    case '2x':
      return 2;
    case '5x':
      return 5;
    case '10x':
      return 10;
    case '100x':
      return 100;
    case '345x':
      return num === 4 || num === 10 ? 3 : num === 5 || num === 9 ? 4 : 5;
  }
}

export function oddsLabel(o: OddsMax): string {
  return o === '345x' ? '3-4-5x' : o;
}

/** Commission: rate × x, floored, $1 minimum (5% reproduces the prototype's `vig`). */
export const commission = (rate: number, x: number): number => Math.max(1, Math.floor(rate * x));

export function describeRules(r: TableRules): string {
  return (
    `$${r.tableMin} minimum, $${tableMaxOf(r).toLocaleString('en-US')} maximum per bet, ${oddsLabel(r.oddsMax)} odds. ` +
    `Field pays ${r.fieldPays2}x on 2 and ${r.fieldPays12}x on 12. ` +
    `Buy commission ${Math.round(r.buyVig * 1000) / 10}% of the wager, lay commission ${Math.round(r.layVig * 1000) / 10}% of the win, on wins only (floored, $1 minimum). ` +
    `Hardways ${r.hardwayWorkingOnComeout ? 'work' : 'are off'} on the come-out by default.`
  );
}
