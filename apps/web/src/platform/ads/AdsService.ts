/** Where an ad may appear. Never on the table layout or dice during play. */
export type BannerPlacement = 'lab' | 'history' | 'settings';

export interface RewardResult {
  rewarded: boolean;
}

/**
 * All ad code sits behind this interface. The web/dev/test build uses the
 * no-op implementation; the iOS build installs AdMob (see admob.ts).
 */
export interface AdsService {
  readonly enabled: boolean;
  init(): Promise<void>;
  showBanner(placement: BannerPlacement): Promise<void>;
  hideBanner(): Promise<void>;
  /** Shown only between sessions and frequency-capped by the caller (see adPolicy.ts). */
  showInterstitial(): Promise<void>;
  /** Optional rewarded ad (refill play-money bankroll). */
  showRewarded(): Promise<RewardResult>;
}

export const noopAds: AdsService = {
  enabled: false,
  async init() {},
  async showBanner() {},
  async hideBanner() {},
  async showInterstitial() {},
  async showRewarded() {
    return { rewarded: false };
  },
};

let current: AdsService = noopAds;
export const ads = (): AdsService => current;
export const setAdsService = (s: AdsService) => {
  current = s;
};
