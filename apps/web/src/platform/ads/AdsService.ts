import type { ReactNode } from 'react';

/** Where a banner may appear. Never on the table layout or dice during play. */
export type BannerPlacement = 'lab' | 'history' | 'settings';

export interface RewardResult {
  rewarded: boolean;
}

/**
 * All ad code sits behind this interface. The web/dev/test build uses the
 * no-op implementation; the iOS build installs AdMob (admob.ts) and the web
 * build can opt into AdSense banners with a build flag (adsense.tsx).
 */
export interface AdsService {
  /** Ads can be requested (consent obtained or not required). */
  readonly enabled: boolean;
  /** A rewarded ad can be offered. */
  readonly rewardedAvailable: boolean;
  /** Users in regions that require it can reopen their consent choices. */
  readonly privacyOptionsAvailable: boolean;
  init(): Promise<void>;
  showBanner(placement: BannerPlacement): Promise<void>;
  hideBanner(): Promise<void>;
  /** In-page banner element (web ads); native banners overlay the web view instead. */
  bannerElement?(placement: BannerPlacement): ReactNode;
  /** Only between sessions; the caller applies the frequency cap (adPolicy.ts). */
  showInterstitial(): Promise<void>;
  /** Optional rewarded ad (refill play-money chips). Resolves when it closes. */
  showRewarded(): Promise<RewardResult>;
  showPrivacyOptions(): Promise<void>;
}

export const noopAds: AdsService = {
  enabled: false,
  rewardedAvailable: false,
  privacyOptionsAvailable: false,
  async init() {},
  async showBanner() {},
  async hideBanner() {},
  async showInterstitial() {},
  async showRewarded() {
    return { rewarded: false };
  },
  async showPrivacyOptions() {},
};

let current: AdsService = noopAds;
const listeners = new Set<() => void>();
export const ads = (): AdsService => current;
export const setAdsService = (s: AdsService) => {
  current = s;
  for (const l of listeners) l();
};
/** Re-render hook for components whose output depends on ad availability. */
export const onAdsChange = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const notifyAdsChange = () => {
  for (const l of listeners) l();
};
