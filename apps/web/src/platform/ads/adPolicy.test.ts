import { describe, expect, it } from 'vitest';
import { INTERSTITIAL_MIN_INTERVAL_MS as TEN_MIN, mayShowInterstitial } from './adPolicy';

const base = { now: 100 * TEN_MIN, lastShownAt: null, sessionRolls: 50, appStartedAt: 0 };

describe('interstitial policy', () => {
  it('allows one after a real session when none has shown recently', () => {
    expect(mayShowInterstitial(base)).toBe(true);
  });
  it('never more than once every ten minutes', () => {
    expect(mayShowInterstitial({ ...base, lastShownAt: base.now - TEN_MIN + 1 })).toBe(false);
    expect(mayShowInterstitial({ ...base, lastShownAt: base.now - TEN_MIN })).toBe(true);
  });
  it('not after very short sessions', () => {
    expect(mayShowInterstitial({ ...base, sessionRolls: 5 })).toBe(false);
  });
  it('not in the first ten minutes after launch', () => {
    expect(mayShowInterstitial({ ...base, appStartedAt: base.now - 60_000 })).toBe(false);
  });
});
