/**
 * When an interstitial may show. Interstitials only ever appear between
 * sessions (after you end one), never during play or mid-shooter, at most
 * once every ten minutes, and not after very short sessions.
 */
export const INTERSTITIAL_MIN_INTERVAL_MS = 10 * 60 * 1000;
export const INTERSTITIAL_MIN_ROLLS = 20;

export interface InterstitialContext {
  now: number;
  /** When the last interstitial showed (ms), or null if never. */
  lastShownAt: number | null;
  /** Rolls in the session that just ended. */
  sessionRolls: number;
  /** When the app was opened this time (ms). */
  appStartedAt: number;
}

export function mayShowInterstitial(c: InterstitialContext): boolean {
  if (c.sessionRolls < INTERSTITIAL_MIN_ROLLS) return false;
  // Give a fresh launch the same grace period as a just-shown ad.
  if (c.now - c.appStartedAt < INTERSTITIAL_MIN_INTERVAL_MS && c.lastShownAt == null) return false;
  if (c.lastShownAt != null && c.now - c.lastShownAt < INTERSTITIAL_MIN_INTERVAL_MS) return false;
  return true;
}
