/** "$1,234" / "−$1,234" (true minus sign). */
export const fmt$ = (v: number, dec = 0): string => {
  const sign = v < 0 ? '−' : '';
  return (
    sign +
    '$' +
    Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  );
};

/** Signed money with an explicit + for gains: "+$25", "−$25", "$0". */
export const fmtSigned = (v: number, dec = 0): string => (v > 0 ? '+' : '') + fmt$(v, dec);

/** Money with cents only when needed. */
export const fmtMoney = (v: number): string => fmt$(v, Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2);

/** Compact axis labels: "$1.5k". */
export const fmtK = (v: number): string => {
  const a = Math.abs(v);
  if (a >= 1000)
    return (v < 0 ? '−' : '') + '$' + (a / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k';
  return (v < 0 ? '−' : '') + '$' + a.toLocaleString('en-US', { maximumFractionDigits: 0 });
};

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

export function niceNum(x: number): number {
  if (!(x > 0)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  const nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  return nf * e;
}

/** Up/down/flat marker so colour is never the only signal. */
export const pnlIcon = (v: number): string => (v > 0 ? '▲' : v < 0 ? '▼' : '•');
export const pnlClass = (v: number): string => (v > 0 ? 'pnl-pos' : v < 0 ? 'pnl-neg' : '');

export const randomSeed = (): number => Math.floor(Math.random() * 4294967296) >>> 0;

/** Short local date and time, e.g. "Dec 12, 2026, 9:41 PM". */
export const fmtDate = (t: number) =>
  new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
