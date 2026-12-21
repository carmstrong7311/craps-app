import { onSessionEnd } from '../../live/liveStore';
import { storage } from '../storage';
import { mayShowInterstitial } from './adPolicy';
import { ads, setAdsService } from './AdsService';
import { WEB_ADS } from './config';

const LAST_INTERSTITIAL = 'lastInterstitialAt';
const appStartedAt = Date.now();

/**
 * Choose and start the ad service: AdMob in the iOS app, AdSense on the web
 * only when the build flag is on, otherwise none. Then hook interstitials to
 * the end of a session (the only place they may appear).
 */
export async function installAds(native: boolean): Promise<void> {
  if (native) {
    const { createAdMobAds } = await import('./admob');
    setAdsService(createAdMobAds());
  } else if (WEB_ADS.mode === 'adsense') {
    const { createAdSenseAds } = await import('./adsense');
    setAdsService(createAdSenseAds());
  } else return;

  // Consent and tracking prompts run after first render, never blocking play.
  void ads().init();

  let lastShownAt = (await storage().getItem<number>(LAST_INTERSTITIAL)) ?? null;
  onSessionEnd((_meta, table) => {
    const now = Date.now();
    if (!ads().enabled || !mayShowInterstitial({ now, lastShownAt, sessionRolls: table.rolls, appStartedAt }))
      return;
    lastShownAt = now;
    void storage().setItem(LAST_INTERSTITIAL, now);
    // Let the summary render first, so the ad closes onto it.
    setTimeout(() => void ads().showInterstitial(), 400);
  });
}
