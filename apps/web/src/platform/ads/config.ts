/**
 * AdMob identifiers. Set the real ones at build time:
 *   VITE_ADMOB_BANNER_IOS, VITE_ADMOB_INTERSTITIAL_IOS, VITE_ADMOB_REWARDED_IOS
 * (and GADApplicationIdentifier in ios/App/App/Info.plist). Without them the
 * app uses Google's public test units, which always serve test ads.
 */
const TEST = {
  banner: 'ca-app-pub-3940256099942544/2934735716',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
};

const env = import.meta.env;
export const AD_UNITS = {
  banner: (env.VITE_ADMOB_BANNER_IOS as string | undefined) || TEST.banner,
  interstitial: (env.VITE_ADMOB_INTERSTITIAL_IOS as string | undefined) || TEST.interstitial,
  rewarded: (env.VITE_ADMOB_REWARDED_IOS as string | undefined) || TEST.rewarded,
};

/** Test mode whenever real unit ids are missing, and always in development builds. */
export const ADS_TESTING =
  env.DEV || Object.entries(AD_UNITS).some(([k, v]) => TEST[k as keyof typeof TEST] === v);

/** Web ads are off unless the build sets VITE_WEB_ADS=adsense (plus client and slot ids). */
export const WEB_ADS = {
  mode: (env.VITE_WEB_ADS as string | undefined) === 'adsense' ? ('adsense' as const) : ('none' as const),
  client: (env.VITE_ADSENSE_CLIENT as string | undefined) ?? '',
  slot: (env.VITE_ADSENSE_SLOT as string | undefined) ?? '',
};
